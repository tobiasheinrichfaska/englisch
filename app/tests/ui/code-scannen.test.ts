import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { einmaligesVerbraucht } from '../../src/logic/navigation/zurueckSeite';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { NetzSeite } from '../../src/ui/netz/NetzSeite';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';
import { WiederKontext, type WiederApi } from '../../src/ui/stunde/wiederaufnahme';

const ausweis = { kennung: 'sabc', ich: 'ipad-1', name: 'iPad 1', gastgeber: 'haupt', zeit: 1 };
/** The connection to the teacher's device ended without a reload: its entry stays, marked `getrennt`. */
const getrennt = [{ id: 'gastgeber', name: 'Lehrergerät', weg: 'direkt im WLAN', getrennt: true, log: [] }];

function seite(verbunden: unknown[], scannen?: boolean, verbindet = false): string {
  const api = {
    sitzung: null,
    verbunden,
    meldung: 'Die Verbindung zum Lehrergerät ist beendet.',
    meldungNr: 1,
    ausweis,
    naechste: 1,
    ansicht: undefined,
    beendenGesperrt: false,
    stundeBeenden() {},
  } as unknown as StundeApi;
  const wieder = { codes: new Map(), verbindet, kannVersuchen: true, hinweis: undefined, bereitstellen() {}, versuchen() {}, mitCode: async () => {} } as unknown as WiederApi;
  vi.stubGlobal('window', { location: { hash: '', href: 'https://x/' } });
  return renderToStaticMarkup(
    createElement(
      Kontext.Provider,
      { value: api },
      createElement(WiederKontext.Provider, { value: wieder }, createElement(NetzSeite, { daten: datenLesen(roh), scannen, onZurueck() {} })),
    ),
  );
}

describe('„Code scannen“ on „Wieder in die Stunde?“ (R67-S1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('after the connection ended without a reload: the camera starts, not the „Wieder beitreten“ panel', () => {
    const html = seite(getrennt, true);
    expect(html).toMatch(/<video/);
    expect(html).not.toContain('>Wieder beitreten<');
  });

  it('after a reload (no connection entry): the camera starts as before', () => {
    expect(seite([], true)).toMatch(/<video/);
  });

  it('a plain reopen from the hub keeps the „Wieder beitreten“ panel', () => {
    const html = seite(getrennt);
    expect(html).not.toMatch(/<video/);
    expect(html).toContain('>Wieder beitreten<');
  });

  it('the app passes „Code scannen“ through to the join page', () => {
    const app = readFileSync('src/ui/App.tsx', 'utf8');
    expect(app).toContain('<WiederBeitreten onScannen={() => setNetz({ scannen: true })} />');
    expect(app).toMatch(/scannen=\{netz\.scannen\}/);
  });
});

describe('„Code scannen“ is used once (R68-T1, R68-S1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is dropped once the iPad is in a lesson again, kept while it scans, other fields stay', () => {
    const geoeffnet = { scannen: true } as const;
    expect(einmaligesVerbraucht(geoeffnet, undefined)).toBe(geoeffnet);
    expect(einmaligesVerbraucht(geoeffnet, 'geraet')).toEqual({});
    expect(einmaligesVerbraucht(geoeffnet, 'gastgeber')).toEqual({});
    const offen = {};
    expect(einmaligesVerbraucht(offen, 'geraet')).toBe(offen);
    expect(einmaligesVerbraucht(null, 'geraet')).toBeNull();
    const ausUebung = { ausUebung: true, scannen: true } as const;
    expect(einmaligesVerbraucht(ausUebung, 'gastgeber')).toEqual({ ausUebung: true });
  });

  // Rejoined by „Code scannen“, a task took the screen (the Netz page unmounted, `netz` stayed); then the connection
  // ends again: the page mounts anew with what App kept.
  it.each([
    ['the WLAN drops, the tries are over', false],
    ['the teacher\'s device reloads, the iPad tries by itself', true],
  ])('%s: no camera, the way back of a lost connection', (_, verbindet) => {
    let netz: { readonly scannen?: true } | null = { scannen: true };
    netz = einmaligesVerbraucht(netz, 'geraet'); // rejoined: a session, a task shows
    netz = einmaligesVerbraucht(netz, undefined); // the connection ended: no session
    const html = seite(getrennt, netz?.scannen, verbindet);
    expect(html).not.toMatch(/<video/);
    expect(html).not.toContain('Die Kamera auf den Code des Lehrergeräts halten.');
    // While it tries, „Verbinde wieder …“ arrives in a live region (empty on the server); after it the panel.
    if (!verbindet) expect(html).toContain('>Wieder beitreten<');
    if (!verbindet) expect(html).toContain('>Noch einmal versuchen<');
  });

  it('App drops the flag while rendering, with its session', () => {
    const app = readFileSync('src/ui/App.tsx', 'utf8');
    expect(app).toMatch(/const netzVerbraucht = einmaligesVerbraucht\(netz, sitzung\?\.rolle\);\s*if \(netzVerbraucht !== netz\) setNetz\(netzVerbraucht\);/);
  });
});
