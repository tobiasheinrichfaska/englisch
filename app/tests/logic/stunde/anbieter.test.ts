// The provider of a shared round (ui/stunde/StundeKontext.tsx) without a browser: rendered once on the
// server side, then driven through its api — which works on refs, so no re-render is needed.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import type { Kanal } from '../../../src/io/netz';
import { sicherungLaden } from '../../../src/io/stundeSpeicher';
import { BEENDEN_SPERRE_MS } from '../../../src/logic/stunde/anzeige';
import { MAX_GERAETE } from '../../../src/logic/stunde/stunde';
import { verbindungText } from '../../../src/logic/stunde/verbindung';
import { anmeldung } from '../../../src/logic/stunde/wieder';
import { datenLesen } from '../../../src/logic/uebungen/typen';
import { StundeAnbieter } from '../../../src/ui/stunde/StundeKontext';
import { useStunde, type StundeApi } from '../../../src/ui/stunde/stunde';

// The server renderer has no snapshot for the browser-only store; the client's one will do.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_abonnieren: unknown, lesen: () => unknown) => lesen(),
}));

function anbieter(): StundeApi {
  let api: StundeApi | undefined;
  const Greifer = () => {
    api = useStunde();
    return null;
  };
  renderToString(createElement(StundeAnbieter, { daten: datenLesen(roh), children: createElement(Greifer) }));
  if (!api) throw new Error('kein Anbieter');
  return api;
}

/** One iPad scans in: what the host sent to it and whether the host closed it. */
function ipad(api: StundeApi) {
  const gesendet: string[] = [];
  const zu = { geschlossen: false };
  let empfangen: (text: string) => void = () => undefined;
  const kanal: Kanal = {
    weg: 'Test',
    gegenueber: undefined,
    senden: (text) => gesendet.push(text) > 0,
    schliessen: () => void (zu.geschlossen = true),
    beiNachricht: (f) => void (empfangen = f),
    beiEnde: () => undefined,
  };
  api.aufnehmen(kanal);
  empfangen(verbindungText(anmeldung(undefined)));
  return { gesendet, zu };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  const speicher = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
    removeItem: (k: string) => void speicher.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a full lesson (regression)', () => {
  it('the iPad too many gets no greeting and its connection is closed', () => {
    const api = anbieter();
    api.eroeffnen();
    for (let i = 1; i < MAX_GERAETE; i += 1) {
      const drin = ipad(api);
      expect(drin.gesendet[0]).toContain('hallo');
      expect(drin.zu.geschlossen).toBe(false);
    }
    const zuViel = ipad(api);
    expect(zuViel.gesendet).toEqual([]);
    expect(zuViel.zu.geschlossen).toBe(true);
  });
});

describe('„Aufgabe beenden“ tapped twice (regression)', () => {
  it('the second tap does not end the next task; a moment later ending works again', () => {
    const api = anbieter();
    api.eroeffnen();
    ipad(api);
    ipad(api);
    api.anfragen({ typ: 'kindNeu', name: 'Mia', geraet: 'ipad-1' });
    api.anfragen({ typ: 'kindNeu', name: 'Tom', geraet: 'ipad-2' });
    const uebung = 'geschichten';
    expect(api.starten(uebung, 0, false, ['k1'])).toBe(true);
    expect(api.starten(uebung, 0, false, ['k2'])).toBe(true);
    const laufen = () => sicherungLaden(Date.now())?.stand.aufgaben.map((u) => u.aufgabe);
    expect(laufen()).toEqual(['a1', 'a2']);
    api.beenden('a1');
    api.beenden('a2'); // the same button, now showing the next task
    expect(laufen()).toEqual(['a2']);
    vi.advanceTimersByTime(BEENDEN_SPERRE_MS);
    api.beenden('a2');
    expect(laufen()).toEqual([]);
  });
});
