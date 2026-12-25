import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus, rundenLevel } from '../../src/logic/stunde/ablauf';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';

// A message goes with its cause (R99-T1 and its siblings; rounds 94 and 98 fixed others): „Der Ton ließ sich nicht
// starten …“ stayed while the sound ran, the reason of the last code beside „Verbinde wieder …“ of the next one,
// „Kopiert.“ under another code, „… hat nicht geantwortet“ on a card just given back. No jsdom here: the hooks are
// stubbed the way React runs them (as in scannen-nach-ende.test.ts).
const h = vi.hoisted(() => ({ werte: [] as unknown[], deps: [] as (readonly unknown[] | undefined)[], platz: 0, gesetzt: false, effekte: [] as (() => void)[], kontext: new Map<unknown, unknown>() }));
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  const effekt = (tun: () => unknown, deps?: readonly unknown[]) => {
    const i = h.platz++;
    h.effekte.push(() => {
      const alt = h.deps[i];
      if (alt && deps && deps.every((d, n) => Object.is(d, alt[n]))) return;
      h.deps[i] = deps;
      tun();
    });
  };
  return {
    ...echt,
    useState: (start: unknown) => {
      const i = h.platz++;
      if (!(i in h.werte)) h.werte[i] = typeof start === 'function' ? (start as () => unknown)() : start;
      const setzen = (neu: unknown) => {
        const wert = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(h.werte[i]) : neu;
        if (Object.is(wert, h.werte[i])) return;
        h.werte[i] = wert;
        h.gesetzt = true;
      };
      return [h.werte[i], setzen];
    },
    useRef: (start?: unknown) => {
      const i = h.platz++;
      if (!(i in h.werte)) h.werte[i] = { current: start };
      return h.werte[i];
    },
    useEffect: effekt,
    useLayoutEffect: effekt,
    useContext: (k: unknown) => h.kontext.get(k),
  };
});
const anbieten = vi.hoisted(() => vi.fn());
vi.mock('../../src/io/netz', async (original) => ({
  ...(await original<typeof import('../../src/io/netz')>()),
  beschreibungPacken: async () => Uint8Array.of(7),
  anbieten,
}));
const einladungsSender = vi.hoisted(() => vi.fn());
vi.mock('../../src/io/ton', async (original) => ({ ...(await original<typeof import('../../src/io/ton')>()), einladungsSender }));
vi.mock('../../src/logic/netz/identitaet', async (original) => ({
  ...(await original<typeof import('../../src/logic/netz/identitaet')>()),
  platzCodeLesen: () => ({}),
}));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}
const text = (k: unknown): string =>
  Array.isArray(k) ? k.map(text).join('') : typeof k === 'string' || typeof k === 'number' ? String(k) : k && typeof k === 'object' && 'props' in k ? text((k as Knoten).props.children) : '';
type Passt = (k: Knoten) => boolean;
const heisst = (name: string): Passt => (k) => typeof k.type === 'function' && k.type.name === name;
const knopf = (name: string): Passt => (k) => k.type === 'button' && text(k.props.children).startsWith(name);
function finde(knoten: unknown, passt: Passt): Knoten | undefined {
  if (Array.isArray(knoten)) {
    for (const k of knoten) {
      const t = finde(k, passt);
      if (t) return t;
    }
    return undefined;
  }
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return undefined;
  const k = knoten as Knoten;
  return passt(k) ? k : finde(k.props.children, passt);
}

/** One committed render of a component: passes until none sets state, then the effects of the last pass. */
function rendere(bauen: () => unknown): unknown {
  for (let n = 0; n < 10; n += 1) {
    h.platz = 0;
    h.effekte = [];
    h.gesetzt = false;
    const baum = bauen();
    if (h.gesetzt) continue;
    h.effekte.forEach((e) => e());
    return baum;
  }
  throw new Error('rendert endlos');
}

/** Every red or polite line of the tree, without the no-break space that makes a repeat audible. */
function zeilen(knoten: unknown): string[] {
  if (Array.isArray(knoten)) return knoten.flatMap(zeilen);
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return [];
  const k = knoten as Knoten;
  const hier = heisst('Ansage')(k) ? text(k.props.children).replace(/\u00a0/g, '') : heisst('StatusZeile')(k) ? String(k.props['text']) : '';
  return [...(hier ? [hier] : []), ...zeilen(k.props.children)];
}
const druecke = (k: Knoten | undefined) => {
  expect(k).toBeDefined();
  (k?.props['onClick'] as () => void)();
};
const kurz = () => new Promise((f) => setTimeout(f, 0));

const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

let fristen: (() => void)[] = [];
beforeEach(() => {
  h.werte = [];
  h.deps = [];
  h.kontext.clear();
  fristen = [];
  const horcher = { addEventListener() {}, removeEventListener() {} };
  vi.stubGlobal('document', { visibilityState: 'visible', ...horcher });
  vi.stubGlobal('window', {
    location: { hash: '', href: 'https://x/' },
    history: { state: null, replaceState() {} },
    setTimeout: (f: () => void) => fristen.push(f),
    clearTimeout() {},
    ...horcher,
  });
});
afterEach(() => vi.unstubAllGlobals());

async function netz(stunde: object, wieder: object, name: string, props: object = {}) {
  const { NetzSeite } = await import('../../src/ui/netz/NetzSeite');
  const { Kontext } = await import('../../src/ui/stunde/stunde');
  const { WiederKontext } = await import('../../src/ui/stunde/wiederaufnahme');
  h.kontext.set(Kontext, { sitzung: null, verbunden: [], ausweis: undefined, meldung: undefined, meldungFrisch: false, eroeffnen() {}, naechste: 1, ...stunde });
  h.kontext.set(WiederKontext, { verbindet: false, kannVersuchen: false, hinweis: undefined, codes: new Map(), bereitstellen() {}, ...wieder });
  const teil = finde(rendere(() => NetzSeite({ daten: {} as never, onZurueck() {} })), heisst(name))?.type as (p: object) => unknown;
  h.werte = [];
  h.deps = [];
  return () => rendere(() => teil(props));
}

describe('„Einladung als Ton senden“ on the teacher\'s device (R99-T1)', () => {
  const grob = 'Der Ton ließ sich nicht starten: zu grob';
  async function gastgeber(kameraFehler?: string) {
    anbieten.mockResolvedValue({ sdp: '', verbinden: vi.fn(), abbrechen() {} });
    const zeige = await netz({ sitzung: { rolle: 'gastgeber', ich: 'haupt', stand: ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc')) } }, {}, 'Gastgeber', { daten: {}, onBeendet() {} });
    const kamera = finde(zeige(), heisst('KameraScan'));
    if (kameraFehler) (kamera?.props['onFehler'] as (t: string) => void)(kameraFehler);
    else (kamera?.props['onBereit'] as () => void)();
    await vi.waitFor(() => expect(finde(zeige(), heisst('QrAnzeige'))).toBeDefined());
    return zeige;
  }
  const scheitert = () => einladungsSender.mockImplementationOnce(() => { throw new Error('zu grob'); });
  const klappt = () => einladungsSender.mockReturnValueOnce({ spielen() {}, stop() {} });

  it('the reason it did not start goes when the next tap starts it, and does not come back with „Ton aus“', async () => {
    const zeige = await gastgeber();
    scheitert();
    druecke(finde(zeige(), knopf('🔊 Einladung als Ton')));
    expect(zeilen(zeige())).toEqual([grob]);
    klappt();
    druecke(finde(zeige(), knopf('🔊 Einladung als Ton')));
    expect(zeilen(zeige())).toEqual([expect.stringMatching(/^Der Ton läuft in Schleife/)]);
    druecke(finde(zeige(), knopf('🔇 Ton aus')));
    expect(zeilen(zeige())).toEqual([]);
  });

  it('… and stays when the next tap fails too', async () => {
    const zeige = await gastgeber();
    scheitert();
    druecke(finde(zeige(), knopf('🔊 Einladung als Ton')));
    scheitert();
    druecke(finde(zeige(), knopf('🔊 Einladung als Ton')));
    expect(zeilen(zeige())).toEqual([grob]);
  });

  it('a started sound leaves the reason of the refused camera', async () => {
    const zeige = await gastgeber('Die Kamera ist hier nicht erlaubt.');
    klappt();
    druecke(finde(zeige(), knopf('🔊 Einladung als Ton')));
    expect(zeilen(zeige())).toContainEqual(expect.stringMatching(/^Die Kamera ist hier nicht erlaubt\./));
  });
});

describe('a rejoin code read after a wrong one', () => {
  it('the reason of the wrong one goes at once, not beside „Verbinde wieder …“', async () => {
    const mitCode = vi.fn().mockRejectedValueOnce(new Error('Dieser Code ist für ein anderes iPad.')).mockReturnValueOnce(new Promise(() => undefined));
    const zeige = await netz({ ausweis: { name: 'iPad 1' } }, { mitCode }, 'Beitreten');
    const scanne = (n: number) => (finde(zeige(), heisst('KameraScan'))?.props['onText'] as (t: string) => void)(`https://x/#s=${btoa(String.fromCharCode(1, 2, 3, n)).replace(/=+$/, '')}`);
    scanne(1);
    await kurz();
    expect(zeilen(zeige())).toEqual(['Dieser Code ist für ein anderes iPad.']);
    scanne(2);
    expect(mitCode).toHaveBeenCalledTimes(2);
    expect(zeilen(zeige())).toEqual(['Verbinde wieder mit dem Lehrergerät …']);
  });
});

describe('„Kopieren“ under a code as text', () => {
  it('„Kopiert.“ goes when another code stands in the field', async () => {
    const { Textfeld } = await import('../../src/ui/netz/NetzSeite');
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => undefined } });
    let wert = 'https://x/#s=alt';
    const zeige = () => rendere(() => Textfeld({ wert, testid: 't', name: 'n' }));
    druecke(finde(zeige(), knopf('Kopieren')));
    await kurz();
    expect(zeilen(zeige()).map((z) => z.trim())).toEqual(['Kopiert.']);
    wert = 'https://x/#s=neu'; // the host was away: its place for this iPad was made anew
    expect(zeilen(zeige())).toEqual([]);
  });
});

describe('„Vorgelesen ✓“ without an answer', () => {
  it('the hint does not come back with the card, once another child had it', async () => {
    const daten = datenLesen(roh);
    let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
    s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
    s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
    const schritte = ablaufAus(daten)('geschichten', 0, 3, []) ?? [];
    s = ok(S.uebungStarten(s, 'geschichten', schritte.length, 3, { level: 0, zuhoeren: true, kinder: ['k1', 'k2'] }));
    const { FussInhalt } = await import('../../src/ui/stunde/Fuss');
    const { Kontext } = await import('../../src/ui/stunde/stunde');
    h.kontext.set(Kontext, { anfragen: () => true, meldung: undefined, meldungNr: 0 });
    const level = rundenLevel(daten, 'geschichten', 0);
    if (!level) throw new Error('kein Level');
    const zeige = () => rendere(() => FussInhalt({ stand: s, u: s.aufgaben[0] as S.LaufendeUebung, level, ich: 'ipad-1', schrittFrei: () => true }));
    druecke(finde(zeige(), (k) => k.props['data-fuss'] === 'vorgelesen'));
    zeige();
    fristen.forEach((f) => f());
    expect(zeilen(zeige())).toEqual([expect.stringMatching(/^Das Lehrergerät hat nicht geantwortet/)]);
    const geben = (kind: string) => { s = ok(S.karteVergeben(s, 0, kind)); };
    geben('k2');
    expect(zeilen(zeige())).toEqual([]);
    geben('k1');
    expect(finde(zeige(), (k) => k.props['data-fuss'] === 'vorgelesen')).toBeDefined();
    expect(zeilen(zeige())).toEqual([]);
  });
});
