import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAGE_MS, Fenster } from '../../src/io/fenster';
import type { Kanal } from '../../src/io/netz';
import { ANDERES_FENSTER, Wiederaufnahme, type Verbund } from '../../src/io/wiederaufnahme';
import type { Rueckweg } from '../../src/logic/stunde/wieder';
import { FENSTER_MS } from '../../src/logic/stunde/wiederzeiten';

vi.mock('../../src/io/stundeSpeicher', () => ({
  rueckwegLaden: () => gespeichert,
  beiFremdemRueckweg: (f: () => void) => {
    fremd.add(f);
    return () => fremd.delete(f);
  },
  rueckwegSpeichern: () => undefined,
  rueckwegVergessen: () => vergessen(),
}));
const vergessen = vi.fn();
/** What lies on the device as the way back, and who hears that another page changed it. */
let gespeichert: Rueckweg | undefined;
const fremd = new Set<() => void>();

/** Every open channel of the device; a message reaches the others at once. */
let kanaele: FakeKanal[] = [];
class FakeKanal {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() {
    kanaele.push(this);
  }
  postMessage(data: unknown) {
    for (const k of [...kanaele]) if (k !== this) k.onmessage?.({ data });
  }
  close() {
    kanaele = kanaele.filter((k) => k !== this);
  }
}

const AUSWEIS = { kennung: 'k1', ich: 'ipad-1', name: 'iPad 1', gastgeber: 'haupt', zeit: 0 };
let sichtbar = true;

beforeEach(() => {
  vi.useFakeTimers();
  vergessen.mockClear();
  gespeichert = undefined;
  fremd.clear();
  kanaele = [];
  sichtbar = true;
  vi.stubGlobal('BroadcastChannel', FakeKanal);
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (id: number) => clearTimeout(id),
  }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), {}));
  Object.defineProperty(document, 'visibilityState', { get: () => (sichtbar ? 'visible' : 'hidden') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const warte = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** One lesson that one window can hold: taking it ends the other window's connection, as the host does. */
let halter: ReturnType<typeof fenster> | undefined;
function fenster(rueckweg: Rueckweg | undefined = { kennung: 'k1', code: 'AAAA', zeit: Date.now() }, sofort = true) {
  const kanal: Kanal = { weg: '', gegenueber: undefined, senden: () => true, schliessen: () => undefined, beiNachricht: () => undefined, beiEnde: () => undefined };
  const w = new Wiederaufnahme(new Map(), rueckweg, () => 0.5, new Fenster());
  const nehmen = vi.fn<(b: Uint8Array) => Promise<Kanal>>().mockResolvedValue(kanal);
  (w as unknown as { nehmen: typeof nehmen }).nehmen = nehmen;
  const ich = {
    w,
    nehmen,
    zu: (): void => undefined,
    drin: () => halter === ich,
    trennen: () => {
      halter = undefined;
      w.zurueck();
    },
  };
  const v: Verbund = {
    kennung: () => undefined,
    ipads: () => [],
    kanal: () => undefined,
    aufnehmen: () => undefined,
    sichern: () => undefined,
    beitreten: () => {
      const vorher = halter;
      halter = ich;
      // The host sends every new connection a place again.
      (w as unknown as { rueckweg: unknown }).rueckweg = { kennung: 'k1', code: 'AAAA', zeit: Date.now() };
      if (vorher && vorher !== ich) vorher.w.zurueck();
    },
    ausweis: () => AUSWEIS,
    verbunden: () => halter === ich,
  };
  w.anbinden(v);
  ich.zu = w.beobachten(sofort);
  return ich;
}
beforeEach(() => {
  halter = undefined;
});

describe('two windows of the app side by side on one iPad (R100-S2)', () => {
  it('the window in the lesson keeps it; the other one says so and does not take it by itself', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    expect(a.drin()).toBe(true);
    const b = fenster();
    await warte(5 * 60 * 1000);
    expect(a.drin()).toBe(true);
    expect(b.nehmen).not.toHaveBeenCalled();
    expect(b.w.lesen()).toMatchObject({ verbindet: false, kannVersuchen: true, hinweis: ANDERES_FENSTER });
  });

  it('a tap takes it over, once: the first window then waits', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    const b = fenster();
    await warte(FRAGE_MS);
    void b.w.versuchen();
    await warte(5 * 60 * 1000);
    expect(b.drin()).toBe(true);
    expect(b.nehmen).toHaveBeenCalledTimes(1);
    expect(a.nehmen).toHaveBeenCalledTimes(1);
    expect(a.w.lesen().hinweis).toBe(ANDERES_FENSTER);
  });

  it('a tap whose first try fails goes on without asking, until it is in', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    const b = fenster();
    await warte(FRAGE_MS);
    b.nehmen.mockRejectedValueOnce(new Error('nein'));
    void b.w.versuchen();
    await warte(5000);
    expect(b.drin()).toBe(true);
    expect(a.drin()).toBe(false);
  });

  it('the waiting window comes back by itself when the other one is closed or crashed', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    const b = fenster();
    await warte(FRAGE_MS);
    a.zu(); // no goodbye: nothing answers any more
    halter = undefined;
    await warte(FENSTER_MS + FRAGE_MS);
    expect(b.drin()).toBe(true);
  });

  it('a waiting window that looks again changes nothing on its screen', async () => {
    fenster();
    await warte(FRAGE_MS);
    const b = fenster();
    await warte(FRAGE_MS);
    const geaendert = vi.fn();
    b.w.abonnieren(() => geaendert(b.w.lesen().verbindet));
    await warte(3 * FENSTER_MS);
    expect(geaendert).not.toHaveBeenCalledWith(true);
  });

  it('a hidden window does not answer: the one in sight takes the lesson at once', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    sichtbar = false;
    expect((a.w as unknown as { hatStunde(f: unknown): boolean }).hatStunde({ von: 'x', rang: 1 })).toBe(false);
  });

  it('both lost the connection and ask at the same moment: one takes the way back, not both', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    halter = undefined;
    const b = fenster();
    a.w.zurueck();
    await warte(FRAGE_MS);
    expect(a.nehmen.mock.calls.length - 1 + b.nehmen.mock.calls.length).toBe(1);
    expect(halter).toBeDefined();
  });

  it('alone, a dropped connection comes back; also without BroadcastChannel', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    a.trennen();
    await warte(FRAGE_MS);
    expect(a.drin()).toBe(true);
    a.zu();
    vi.stubGlobal('BroadcastChannel', undefined);
    const c = fenster();
    await warte(0);
    expect(c.drin()).toBe(true);
  });

  it('a waiting window given up leaves what is stored for the other one', async () => {
    fenster();
    await warte(FRAGE_MS);
    const b = fenster();
    await warte(FRAGE_MS);
    vergessen.mockClear();
    expect(b.w.anderswo()).toBe(true);
    b.w.vergessen(true);
    expect(vergessen).not.toHaveBeenCalled();
    expect(b.w.anderswo()).toBe(false);
  });
});

describe('a second page opened before the way back of the first one is stored (R101-S2)', () => {
  /** Another page of the device got the way back: it is stored, every other page hears it. */
  const kommt = () => {
    gespeichert = { kennung: 'k1', code: 'BBBB', zeit: Date.now() };
    for (const f of [...fremd]) f();
  };
  /** `rueckweg: undefined` would take the default: a way back of another lesson is as good as none. */
  const KEINER: Rueckweg = { kennung: 'anders', code: 'AAAA', zeit: 0 };

  it('the first one in sight keeps the lesson, the second says so; once it is closed the second takes it', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    const b = fenster(KEINER);
    await warte(1000);
    expect(b.w.lesen()).toMatchObject({ verbindet: false, kannVersuchen: false, hinweis: undefined });
    kommt();
    await warte(FRAGE_MS);
    expect(a.drin()).toBe(true);
    expect(b.w.lesen()).toMatchObject({ verbindet: false, kannVersuchen: true, hinweis: ANDERES_FENSTER });
    halter = undefined;
    a.zu();
    await warte(FENSTER_MS + FRAGE_MS);
    expect(b.drin()).toBe(true);
  });

  it('the first one hidden (a new tab over it): the second takes the lesson', async () => {
    const a = fenster();
    await warte(FRAGE_MS);
    a.zu(); // a hidden page answers no question
    const b = fenster(KEINER);
    expect(b.nehmen).not.toHaveBeenCalled();
    halter = undefined;
    kommt();
    await warte(FRAGE_MS);
    expect(b.drin()).toBe(true);
  });

  it('a page opened with an invitation code does not take it by itself', async () => {
    const b = fenster(KEINER, false);
    kommt();
    await warte(FENSTER_MS);
    expect(b.nehmen).not.toHaveBeenCalled();
  });
});
