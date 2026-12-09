import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATZ_MS, VERBRAUCHT_MS } from '../../src/io/netz';
import { EREIGNIS_MIN_MS, GEHALTEN_MS, Wiederaufnahme, kommtZurueck, streuen, type Verbund } from '../../src/io/wiederaufnahme';
import { LANGE_WEG_MS } from '../../src/logic/stunde/wiederzeiten';
import { anspruchPruefen, type Rueckweg } from '../../src/logic/stunde/wieder';

const bereiten = vi.hoisted(() => vi.fn());
vi.mock('../../src/io/netz', async (orig) => ({ ...(await orig<typeof import('../../src/io/netz')>()), platzBereiten: bereiten }));
vi.mock('../../src/logic/netz/identitaet', async (orig) => ({
  ...(await orig<typeof import('../../src/logic/netz/identitaet')>()),
  platzCode: () => new Uint8Array([1, 2, 3]),
}));
vi.mock('../../src/io/stundeSpeicher', () => ({
  rueckwegLaden: () => undefined,
  rueckwegSpeichern: () => undefined,
  rueckwegVergessen: () => undefined,
}));

// An iPad that lost its connection takes its stored place again: pauses are spread (x0.7 … x1.3) so iPads that lost the
// WLAN together do not knock together; events (online, visible) start a try at most every 2 s and do not burn the
// counter faster than the backoff.

describe('a standing place lives longer than the iPad tries', () => {
  it('VERBRAUCHT_MS is clearly longer than PLATZ_MS', () => {
    expect(VERBRAUCHT_MS).toBeGreaterThanOrEqual(PLATZ_MS + 3000);
  });
});

describe('streuen', () => {
  it('spreads between 0.7 and 1.3 times, with the random source injected', () => {
    expect(streuen(10000, () => 0)).toBe(7000);
    expect(streuen(10000, () => 0.5)).toBe(10000);
    expect(streuen(10000, () => 1)).toBe(13000);
  });
  it('clamps a wild random source', () => {
    expect(streuen(1000, () => -4)).toBe(700);
    expect(streuen(1000, () => 9)).toBe(1300);
  });
});

describe('Wiederaufnahme: tries of an iPad', () => {
  const AUSWEIS = { kennung: 'k1', ich: 'ipad-1', name: 'iPad 1', gastgeber: 'haupt', zeit: 0 };
  let seite: { visibilityState: string; ereignisse: Map<string, () => void> };
  let verbunden: boolean;
  let w: Wiederaufnahme;
  let nehmen: ReturnType<typeof vi.fn<(b: Uint8Array) => Promise<never>>>;

  const v: Verbund = {
    kennung: () => undefined,
    ipads: () => [],
    kanal: () => undefined,
    aufnehmen: () => undefined,
    sichern: () => undefined,
    beitreten: () => undefined,
    ausweis: () => AUSWEIS,
    verbunden: () => verbunden,
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_800_000_000_000);
    verbunden = false;
    const ereignisse = new Map<string, () => void>();
    seite = { visibilityState: 'visible', ereignisse };
    vi.stubGlobal('document', {
      get visibilityState() {
        return seite.visibilityState;
      },
      addEventListener: (n: string, f: () => void) => ereignisse.set(n, f),
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('window', {
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
      addEventListener: (n: string, f: () => void) => ereignisse.set(n, f),
      removeEventListener: () => undefined,
    });
    const weg: Rueckweg = { kennung: 'k1', code: 'AAAA', zeit: Date.now() };
    w = new Wiederaufnahme(new Map(), weg, () => 0.5); // 0.5 = exactly the nominal pause
    w.anbinden(v);
    nehmen = vi.fn<(b: Uint8Array) => Promise<never>>().mockRejectedValue(new Error('nein'));
    (w as unknown as { nehmen: typeof nehmen }).nehmen = nehmen;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const online = () => seite.ereignisse.get('online')?.();
  const machen = async (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('the pauses carry the spread (random source 0 → 0.7 times)', async () => {
    const w0 = new Wiederaufnahme(new Map(), { kennung: 'k1', code: 'AAAA', zeit: Date.now() }, () => 0);
    w0.anbinden(v);
    const n = vi.fn<(b: Uint8Array) => Promise<never>>().mockRejectedValue(new Error('nein'));
    (w0 as unknown as { nehmen: typeof n }).nehmen = n;
    w0.zurueck();
    await machen(0);
    expect(n).toHaveBeenCalledTimes(1);
    await machen(3499); // 0.7 x 5000
    expect(n).toHaveBeenCalledTimes(1);
    await machen(2);
    expect(n).toHaveBeenCalledTimes(2);
  });

  it('events within 2 s of the last try are dropped', async () => {
    w.beobachten(false);
    w.zurueck();
    await machen(0);
    expect(nehmen).toHaveBeenCalledTimes(1);
    await machen(EREIGNIS_MIN_MS - 100);
    online();
    await machen(0);
    expect(nehmen).toHaveBeenCalledTimes(1);
    await machen(200);
    online();
    await machen(0);
    expect(nehmen).toHaveBeenCalledTimes(2);
  });

  it('clock stepped back: an event is not dropped for as long as the step (regression)', async () => {
    w.beobachten(false);
    w.zurueck();
    await machen(0);
    expect(nehmen).toHaveBeenCalledTimes(1);
    await machen(3000);
    vi.setSystemTime(Date.now() - 10 * 60 * 1000);
    online();
    await machen(0);
    expect(nehmen.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('clock stepped back: an event counts again although the pause end lies in the "future" (regression)', async () => {
    const versuche = () => (w as unknown as { versuche: number }).versuche;
    w.beobachten(false);
    w.zurueck();
    await machen(0);
    expect(versuche()).toBe(1);
    await machen(3000); // inside the first pause of 5 s
    vi.setSystemTime(Date.now() - 10 * 60 * 1000);
    online();
    await machen(0);
    expect(versuche()).toBe(2);
  });

  it('clock stepped back while hidden: the host still renews its places after a long hide (regression)', async () => {
    const erneuern = vi.fn();
    (w as unknown as { erneuern: typeof erneuern }).erneuern = erneuern;
    w.beobachten(false);
    seite.visibilityState = 'hidden';
    seite.ereignisse.get('visibilitychange')?.();
    await machen(LANGE_WEG_MS + 1000);
    vi.setSystemTime(Date.now() - 10 * 60 * 1000);
    seite.visibilityState = 'visible';
    seite.ereignisse.get('visibilitychange')?.();
    expect(erneuern).toHaveBeenCalledTimes(1);
  });

  it('events during the backoff pause do not use up the counter, after it they do', async () => {
    const versuche = () => (w as unknown as { versuche: number }).versuche;
    w.beobachten(false);
    w.zurueck();
    await machen(0);
    expect(versuche()).toBe(1);
    await machen(EREIGNIS_MIN_MS + 100); // t = 2.1 s, pause of 5 s still running
    online();
    await machen(0);
    expect(nehmen).toHaveBeenCalledTimes(2);
    expect(versuche()).toBe(1); // tried, but not counted
    // an uncounted try does not push the end of the first pause (5 s) out
    await machen(EREIGNIS_MIN_MS + 100); // t = 4.2 s: still inside the first pause (until 5 s)
    online();
    await machen(0);
    expect(versuche()).toBe(1);
    await machen(2000); // t = 6.2 s: first pause over, last try (4.2 s) over 2 s ago
    online();
    await machen(0);
    expect(versuche()).toBe(2);
  });

  it('says that it is coming back between two tries, so the screen stays awake (regression)', async () => {
    expect(kommtZurueck(w.lesen())).toBe(false);
    w.zurueck();
    expect(kommtZurueck(w.lesen())).toBe(true); // trying
    await machen(0);
    expect(kommtZurueck(w.lesen())).toBe(true); // waiting for the next try
    await machen(10 * 60 * 1000);
    expect(kommtZurueck(w.lesen())).toBe(false); // given up
  });

  it('the timer tries count: after the last pause the iPad stops by itself', async () => {
    w.zurueck();
    await machen(10 * 60 * 1000);
    expect(nehmen).toHaveBeenCalledTimes(11);
    expect(w.lesen().hinweis).toContain('Von selbst');
  });
  it('versuchen() makes no attempt while the connection stands', async () => {
    verbunden = true;
    await w.versuchen();
    expect(nehmen).not.toHaveBeenCalled();
    expect(w.lesen().verbindet).toBe(false);
  });

  it('a second versuchen() while the first is pending is one attempt', async () => {
    nehmen.mockReturnValue(new Promise<never>(() => undefined));
    void w.versuchen();
    await w.versuchen();
    expect(nehmen).toHaveBeenCalledTimes(1);
    expect(w.lesen().verbindet).toBe(true);
  });

  it('kannVersuchen: false without a stored way back or pass, true with the matching way back', async () => {
    verbunden = true; // setzen() runs without an attempt
    const ohneWeg = new Wiederaufnahme(new Map(), undefined, () => 0.5);
    ohneWeg.anbinden(v);
    await ohneWeg.versuchen();
    expect(ohneWeg.lesen().kannVersuchen).toBe(false);
    const ohneAusweis = new Wiederaufnahme(new Map(), { kennung: 'k1', code: 'AAAA', zeit: Date.now() }, () => 0.5);
    ohneAusweis.anbinden({ ...v, ausweis: () => undefined });
    await ohneAusweis.versuchen();
    expect(ohneAusweis.lesen().kannVersuchen).toBe(false);
    const fremd = new Wiederaufnahme(new Map(), { kennung: 'andere', code: 'AAAA', zeit: Date.now() }, () => 0.5);
    fremd.anbinden(v);
    await fremd.versuchen();
    expect(fremd.lesen().kannVersuchen).toBe(false);
    await w.versuchen();
    expect(w.lesen().kannVersuchen).toBe(true);
  });
});

describe('Wiederaufnahme: a held place does not stay forever', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const platz = () => ({ schliessen: vi.fn(), frei: () => true }) as unknown as { schliessen: ReturnType<typeof vi.fn> };
  type Innen = { gehaltenSetzen(id: string, p: unknown): void; entfernen(id: string): void; beenden(): void };

  it('is closed after GEHALTEN_MS', () => {
    const w = new Wiederaufnahme(new Map(), undefined) as unknown as Innen;
    const p = platz();
    w.gehaltenSetzen('a', p);
    vi.advanceTimersByTime(GEHALTEN_MS - 1);
    expect(p.schliessen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(p.schliessen).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removing the iPad or ending the lesson closes it once and clears the timer', () => {
    const w = new Wiederaufnahme(new Map(), undefined) as unknown as Innen;
    const p = platz();
    const q = platz();
    w.gehaltenSetzen('a', p);
    w.gehaltenSetzen('b', q);
    w.entfernen('a');
    expect(p.schliessen).toHaveBeenCalledTimes(1);
    w.beenden();
    expect(q.schliessen).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(GEHALTEN_MS * 2);
    expect(p.schliessen).toHaveBeenCalledTimes(1);
  });
});

describe('Wiederaufnahme: host places', () => {
  const IDENT = { zeichen: 'x' } as never;
  const mkPlatz = () => ({
    angebot: 'v=0',
    schliessen: vi.fn(),
    frei: () => true,
    kommt: new Promise(() => undefined),
  });
  let kanal: { senden: ReturnType<typeof vi.fn> } | undefined;
  let ipads: string[];
  let w: Wiederaufnahme;
  const v: Verbund = {
    kennung: () => 'k1',
    ipads: () => ipads,
    kanal: () => kanal as never,
    aufnehmen: () => undefined,
    sichern: () => undefined,
    beitreten: () => undefined,
    ausweis: () => undefined,
    verbunden: () => false,
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
    });
    bereiten.mockReset();
    kanal = undefined;
    ipads = ['a'];
    w = new Wiederaufnahme(new Map([['a', IDENT]]), undefined, () => 0.5);
    w.anbinden(v);
    (w as unknown as { codesZeigen(): void }).codesZeigen = () => undefined;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const platzFuer = (id: string) => (w as unknown as { platzFuer(i: string): void }).platzFuer(id);

  it('a failed making is tried again with a growing pause, until it works', async () => {
    bereiten.mockRejectedValueOnce(new Error('x')).mockRejectedValueOnce(new Error('x')).mockResolvedValue(mkPlatz());
    platzFuer('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(bereiten).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(4999);
    expect(bereiten).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(bereiten).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(bereiten).toHaveBeenCalledTimes(3);
  });

  it('a timeout of the making is retried too, and the late place is closed', async () => {
    const spaet = mkPlatz();
    bereiten.mockReturnValueOnce(new Promise((ok) => setTimeout(() => ok(spaet), 20000))).mockRejectedValue(new Error('x'));
    platzFuer('a');
    await vi.advanceTimersByTimeAsync(10000);
    expect(bereiten).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10000);
    expect(spaet.schliessen).toHaveBeenCalledTimes(1);
    expect(bereiten.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('retries stop when the iPad leaves or the lesson ends', async () => {
    bereiten.mockRejectedValue(new Error('x'));
    platzFuer('a');
    await vi.advanceTimersByTimeAsync(0);
    w.entfernen('a');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(120000);
    expect(bereiten).toHaveBeenCalledTimes(1);
    w = new Wiederaufnahme(new Map([['b', IDENT]]), undefined, () => 0.5);
    ipads = ['b'];
    w.anbinden(v);
    platzFuer('b');
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    w.beenden();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the old place although the channel took the new one — a dead channel looks open (regression)', async () => {
    const alt = mkPlatz();
    const innen = w as unknown as { plaetze: Map<string, unknown>; gesendet: Map<string, unknown> };
    innen.plaetze.set('a', { platz: alt, code: new Uint8Array([1]) });
    innen.gesendet.set('a', alt);
    kanal = { senden: vi.fn().mockReturnValue(true) };
    bereiten.mockResolvedValue(mkPlatz());
    (w as unknown as { machen(i: string): Promise<void> }).machen('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(alt.schliessen).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(GEHALTEN_MS);
    expect(alt.schliessen).toHaveBeenCalledTimes(1);
  });

  it('a place counts as sent only when the channel took it; the old place stays held otherwise', async () => {
    const alt = mkPlatz();
    const neu = mkPlatz();
    const innen = w as unknown as { plaetze: Map<string, unknown>; gesendet: Map<string, unknown> };
    innen.plaetze.set('a', { platz: alt, code: new Uint8Array([1]) });
    innen.gesendet.set('a', alt);
    kanal = { senden: vi.fn().mockReturnValue(false) }; // exists, but not open
    bereiten.mockResolvedValue(neu);
    (w as unknown as { machen(i: string): Promise<void> }).machen('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(kanal.senden).toHaveBeenCalledTimes(1);
    expect(innen.gesendet.get('a')).toBe(alt); // not neu
    expect(alt.schliessen).not.toHaveBeenCalled(); // held as the iPad's way back
    // the next channel resends the new place; now it counts
    kanal.senden.mockReturnValue(true);
    platzFuer('a');
    expect(innen.gesendet.get('a')).toBe(neu);
  });

  const machen = async (ms = 0) => {
    void (w as unknown as { machen(i: string): Promise<void> }).machen('a');
    await vi.advanceTimersByTimeAsync(ms);
  };

  /** P1 reached the iPad, then the host makes its place anew twice. */
  const zweimalErneuern = async (vorDerZweiten: () => void = () => undefined) => {
    let kommtP1: (k: unknown) => void = () => undefined;
    const p1 = { ...mkPlatz(), kommt: new Promise<unknown>((ok) => (kommtP1 = ok)) };
    const p2 = mkPlatz();
    const p3 = mkPlatz();
    bereiten.mockResolvedValueOnce(p1).mockResolvedValueOnce(p2).mockResolvedValueOnce(p3);
    kanal = { senden: vi.fn().mockReturnValue(true) };
    await machen(); // P1, sent
    await machen(1000); // P2: the dead channel still takes it
    vorDerZweiten();
    await machen(); // P3
    return { p1, p2, p3, kommtP1 };
  };

  it('a second renewal holds only the newest old place per iPad and closes the one held before', async () => {
    const { p1, p2, p3 } = await zweimalErneuern();
    expect(p1.schliessen).toHaveBeenCalledTimes(1); // replaced when P2 was held
    expect(p2.schliessen).not.toHaveBeenCalled();
    w.angenommen('a', undefined);
    expect(p2.schliessen).toHaveBeenCalledTimes(1);
    expect(p3.schliessen).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('many renewals leave at most one held place per iPad, the replaced ones closed once, one timer left', async () => {
    const platzeListe = Array.from({ length: 8 }, () => mkPlatz());
    for (const p of platzeListe) bereiten.mockResolvedValueOnce(p);
    kanal = { senden: vi.fn().mockReturnValue(true) };
    for (let i = 0; i < platzeListe.length; i++) await machen(1000);
    const innen = w as unknown as { gehalten: Map<string, Map<unknown, number>> };
    expect(innen.gehalten.get('a')?.size).toBe(1);
    expect(innen.gehalten.get('a')?.has(platzeListe[6])).toBe(true);
    for (const p of platzeListe.slice(0, 6)) expect(p.schliessen).toHaveBeenCalledTimes(1);
    expect(platzeListe[6]?.schliessen).not.toHaveBeenCalled();
    expect(platzeListe[7]?.schliessen).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(GEHALTEN_MS);
    expect(platzeListe[6]?.schliessen).toHaveBeenCalledTimes(1);
  });

  it('the held place keeps its own deadline when the channel is gone before the next renewal (regression)', async () => {
    const { p1, p2 } = await zweimalErneuern(() => (kanal = undefined));
    expect(p1.schliessen).toHaveBeenCalledTimes(1); // replaced by P2
    expect(p2.schliessen).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(GEHALTEN_MS);
    expect(p2.schliessen).toHaveBeenCalledTimes(1);
    w.beenden();
    expect(p1.schliessen).toHaveBeenCalledTimes(1);
    expect(p2.schliessen).toHaveBeenCalledTimes(1);
  });
  it('the same identity again changes nothing: no place closed, one save, same place code', async () => {
    const sichern = vi.fn();
    w.anbinden({ ...v, sichern });
    const neu = () => ({ ufrag: 'ufrag', pwd: 'pwd', fingerabdruck: new Uint8Array(32).fill(7) }) as never;
    const platz = mkPlatz();
    bereiten.mockResolvedValue(platz);
    kanal = { senden: vi.fn().mockReturnValue(true) };
    const innen = w as unknown as { plaetze: Map<string, { code: Uint8Array }> };
    w.angenommen('a', neu());
    await vi.advanceTimersByTimeAsync(0);
    expect(sichern).toHaveBeenCalledTimes(1);
    const code = innen.plaetze.get('a')?.code;
    expect(code).toBeDefined();
    w.angenommen('a', neu()); // equal identity, another object
    await vi.advanceTimersByTimeAsync(0);
    expect(platz.schliessen).not.toHaveBeenCalled();
    expect(sichern).toHaveBeenCalledTimes(1);
    expect(innen.plaetze.get('a')?.code).toBe(code);
    expect(bereiten).toHaveBeenCalledTimes(1);
  });

  it('two makings of one iPad while the first is pending prepare one place', async () => {
    bereiten.mockReturnValue(new Promise(() => undefined));
    void (w as unknown as { machen(i: string): Promise<void> }).machen('a');
    void (w as unknown as { machen(i: string): Promise<void> }).machen('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(bereiten).toHaveBeenCalledTimes(1);
  });
});

describe('Wiederaufnahme: whose claim counts (regression: seat takeover by a bare claim)', () => {
  const echt = { ufrag: 'u1', pwd: 'p1', fingerabdruck: new Uint8Array([1, 2]) } as never;
  const fremd = { ufrag: 'u2', pwd: 'p2', fingerabdruck: new Uint8Array([9, 9]) } as never;
  const anspruch = { id: 'ipad-2', kennung: 'k1' };

  it('a different identity gets no seat; the same one, an unknown id or no identity yet does', () => {
    const w = new Wiederaufnahme(new Map([['ipad-2', echt]]), undefined);
    expect(anspruchPruefen(anspruch, w.identitaet('ipad-2'), fremd)).toEqual({});
    expect(anspruchPruefen(anspruch, w.identitaet('ipad-2'), undefined)).toEqual({});
    expect(anspruchPruefen(anspruch, w.identitaet('ipad-2'), { ...(echt as object) } as never)).toBe(anspruch);
    expect(anspruchPruefen({ id: 'ipad-3', kennung: 'k1' }, w.identitaet('ipad-3'), fremd)).toEqual({ id: 'ipad-3', kennung: 'k1' });
    expect(anspruchPruefen(anspruch, undefined, undefined)).toBe(anspruch);
  });

  it('a refused claim does not touch the stored identity of the real iPad', () => {
    const w = new Wiederaufnahme(new Map([['ipad-2', echt]]), undefined);
    anspruchPruefen(anspruch, w.identitaet('ipad-2'), fremd);
    expect(w.identitaet('ipad-2')).toBe(echt);
    expect(w.identitaeten().get('ipad-2')).toBe(echt);
  });
});
