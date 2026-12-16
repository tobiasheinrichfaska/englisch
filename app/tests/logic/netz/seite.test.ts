// The page „Gerät aufnehmen“ (ui/netz/NetzSeite.tsx) rendered once without a browser: what it shows at first.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { sicherungSpeichern } from '../../../src/io/stundeSpeicher';
import { stundeNeu } from '../../../src/logic/stunde/stunde';
import { datenLesen } from '../../../src/logic/uebungen/typen';
import { NetzSeite } from '../../../src/ui/netz/NetzSeite';
import { StundeAnbieter } from '../../../src/ui/stunde/StundeKontext';

// The server renderer has no snapshot for the browser-only store; the client's one will do.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_abonnieren: unknown, lesen: () => unknown) => lesen(),
}));

const daten = datenLesen(roh);

function seite(eingeladen?: Uint8Array): string {
  const netz = createElement(NetzSeite, { daten, eingeladen, onZurueck: () => undefined });
  return renderToString(createElement(StundeAnbieter, { daten, children: netz }));
}

/** This device tapped „Einladen“ before: it has a lesson of its own stored. */
function eigeneStunde() {
  const r = stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's1234');
  if (!r.ok) throw new Error(r.fehler);
  sicherungSpeichern({ stand: r.stand, zaehler: 0, zeit: Date.now(), ipads: new Map() });
}

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  const speicher = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
    removeItem: (k: string) => void speicher.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('an invitation link on a device that leads a lesson itself (regression)', () => {
  const einladung = Uint8Array.of(1, 2, 3);

  it('says so and offers to end the own lesson and join', () => {
    eigeneStunde();
    const html = seite(einladung);
    expect(html).toContain('Dieses Gerät leitet selbst eine Stunde');
    expect(html).toContain('Eigene Stunde beenden und beitreten');
    expect(html).toContain('>Stunde beenden</button>'); // the lesson itself is still there, nothing ended by itself
  });

  it('without a link the host sees no such notice', () => {
    eigeneStunde();
    const html = seite();
    expect(html).toContain('Einladen');
    expect(html).not.toContain('Dieses Gerät leitet selbst eine Stunde');
  });

  it('without a lesson of its own the link leads to „Beitreten ▶“', () => {
    const html = seite(einladung);
    expect(html).toContain('Beitreten ▶');
    expect(html).not.toContain('Dieses Gerät leitet selbst eine Stunde');
  });
});
