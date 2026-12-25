import { afterEach, expect, it, vi } from 'vitest';
import { einladungsLink } from '../../src/logic/netz/einladung';
import { einladungImOffenenTab, fragmentAbraeumen, seiteVon, zurueckAuf } from '../../src/logic/navigation/zurueckSeite';
import { Browser, browserEinsetzen, gemocktesReact } from './safariVerlauf';

// Random walks over Safari's history (safariVerlauf.ts) with the pages of App.tsx and the wheel as a small model: taps,
// tasks that arrive or end, links into the open tab, swipes, forward, reloads — also while a step is under way.
vi.mock('react', async () => (await import('./safariVerlauf')).reactErsatz);
vi.mock('../../src/ui/fokusRettung', () => ({ fokusNachRueckgeste: () => undefined }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const LINK = new URL(einladungsLink('https://app.test/', Uint8Array.from([1, 2, 3, 4]))).hash;

interface Lage {
  rad: string | null;
  netz: boolean;
  meldungen: boolean;
  inRunde: boolean;
  /** Out of its lesson: „Wieder in die Stunde?“ covers the wheel. */
  ausweis: boolean;
}
const seiteJetzt = (l: Lage) => seiteVon({ ...l, wieder: l.ausweis && !l.inRunde && !l.meldungen && !l.netz });
const oben = (l: Lage) => seiteJetzt(l) ?? l.rad;

/** The app loads on the entry `b` stands on; `l` is what it shows, changed by the page itself. */
async function laden(b: Browser, alt: Lage) {
  vi.resetModules();
  vi.useRealTimers();
  browserEinsetzen(b);
  const { bauteil, rendern, useEffect } = await gemocktesReact();
  const { useZurueckGeste } = await import('../../src/ui/navigation/useZurueckGeste');
  const { eineSeiteOffen, einladungAnnehmen } = await import('../../src/io/seitenVerlauf');
  const l: Lage = { ...alt, rad: null, meldungen: false, netz: b.location.hash === LINK };
  const app = bauteil();
  const rad = bauteil();
  const zeige = (neu: Partial<Lage> = {}) => {
    Object.assign(l, neu);
    const seite = seiteJetzt(l);
    if (seite) l.rad = null; // the wheel is not drawn under a full page
    rendern([
      [rad, seite ? null : () => useZurueckGeste(l.rad, () => zeige({ rad: null }))],
      [
        app,
        () => {
          useEffect(() => {
            if (l.netz) return undefined;
            fragmentAbraeumen(b);
            einladungAnnehmen(() => {
              const auf = einladungImOffenenTab({ seite: seiteJetzt(l), radSeiteOffen: eineSeiteOffen() });
              if (auf) queueMicrotask(() => zeige({ netz: true }));
              return auf;
            });
            return () => einladungAnnehmen(null);
          }, [l.netz]);
          useZurueckGeste(seite, () => {
            if (!seite || zurueckAuf(seite) === 'bleiben') return false;
            zeige(seite === 'meldungen' ? { meldungen: false } : { netz: false });
            return true;
          });
        },
      ],
    ]);
  };
  zeige();
  b.mikroLaufen();
  return { l, zeige };
}

/** mulberry32 */
const zufall = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

it.each(Array.from({ length: 60 }, (_, i) => i))('one back per open page, never out of a page once tapped, the history stays short (walk %i)', async (seed) => {
  const w = zufall(seed);
  let b = new Browser();
  b.uhr = 60_000;
  let { l, zeige } = await laden(b, { rad: null, netz: false, meldungen: false, inRunde: false, ausweis: w() < 0.3 });
  const spur: string[] = [];
  let links = 0;
  const neu = async (stelle: number) => {
    b = b.neuGeladen(stelle);
    ({ l, zeige } = await laden(b, l));
  };
  /** Everything under way arrives (a lost step after its time); then page and entry agree. */
  const ruhe = () => {
    b.laufen();
    for (let i = 0; i < 4; i += 1) b.warten(2_100);
    const info = `${spur.join(' · ')} → ${JSON.stringify(l)} ${JSON.stringify(b.eintraege)} @${b.stelle}`;
    const app = (b.state as { app?: string } | null)?.app;
    expect([b.stelle, app], info).toEqual(oben(l) ? [2, 'seite'] : [1, undefined]);
    expect(b.eintraege.length, info).toBeLessThanOrEqual(3 + links); // links in a row may still lie ahead
    links = b.eintraege.length > 3 ? links : 0;
    if (!l.netz) expect(b.location.hash, info).toBe('');
    return info;
  };
  for (let nr = 0; nr < 60; nr += 1) {
    const s = seiteJetzt(l);
    const tipps: Record<string, () => void> = { nichts: () => undefined };
    if (s === null && !l.rad) Object.assign(tipps, { uebung: () => zeige({ rad: 'a' }), qr: () => zeige({ netz: true }) });
    if (s === null && l.rad) Object.assign(tipps, { nachbar: () => zeige({ rad: `${l.rad}b` }), zu: () => zeige({ rad: null }) });
    if (s === 'netz') Object.assign(tipps, { meldungen: () => zeige({ meldungen: true }), zu: () => zeige({ netz: false }), starten: () => zeige({ inRunde: true }) });
    if (s === 'meldungen') tipps.zu = () => zeige({ meldungen: false });
    if (s === 'wieder') Object.assign(tipps, { nicht: () => zeige({ ausweis: false }), scannen: () => zeige({ netz: true }) });
    if (s === 'runde') tipps.ende = () => zeige({ inRunde: false, ausweis: w() < 0.3 });
    const wuerfel = w();
    if (wuerfel < 0.4) {
      const name = Object.keys(tipps)[Math.floor(w() * Object.keys(tipps).length)] ?? '';
      spur.push(`tap ${name}`);
      b.tippen(tipps[name]);
    } else if (wuerfel < 0.5) {
      spur.push('task arrives or ends');
      zeige({ inRunde: !l.inRunde });
      b.mikroLaufen();
    } else if (wuerfel < 0.6) {
      const hash = w() < 0.7 ? LINK : '#anderes';
      spur.push(`link ${hash}`);
      links += 1;
      b.link(hash, w() < 0.5);
    } else if (wuerfel < 0.67) {
      ruhe();
      spur.push('forward');
      b.vorwaerts();
    } else if (wuerfel < 0.74) {
      if (w() < 0.7) ruhe();
      spur.push('reload');
      await neu(b.stelle);
    } else if (wuerfel < 0.8) {
      spur.push('wait');
      b.warten(w() * 20_000);
    } else {
      ruhe();
      const getippt = w() < 0.8;
      if (getippt) {
        b.tippen();
        b.warten(12_000);
      }
      const info = ruhe();
      const vorher = oben(l);
      const erwartet = { ...l };
      if (vorher === 'meldungen') erwartet.meldungen = false;
      else if (vorher === 'netz') erwartet.netz = false;
      else if (!seiteJetzt(l)) erwartet.rad = null;
      spur.push(getippt ? 'tap, swipe' : 'swipe');
      b.wischen();
      if (vorher === null) expect(b.stelle, info).toBe(0);
      else if (getippt) expect(b.stelle, info).toBeGreaterThan(0);
      if (b.stelle === 0) await neu(1);
      else expect(l, info).toEqual(erwartet);
    }
    if (w() < 0.6) ruhe();
  }
});
