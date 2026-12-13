import { afterEach, describe, expect, it, vi } from 'vitest';

// A fake audio element: `play` rejects while `blockiert` (autoplay refused), else it "starts" and fires onplaying.
class FakeAudio {
  static blockiert = true;
  static langsam = false;
  static letzte: FakeAudio | undefined;
  constructor() {
    FakeAudio.letzte = this;
  }
  muted = false;
  paused = true;
  src = '';
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  getAttribute(n: string) {
    return n === 'src' ? this.src : null;
  }
  load() {}
  pause() {
    this.paused = true;
  }
  play() {
    if (FakeAudio.langsam) return new Promise<void>(() => undefined); // the file is still on its way
    if (FakeAudio.blockiert) return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    this.paused = false;
    queueMicrotask(() => this.onplaying?.());
    return Promise.resolve();
  }
}

afterEach(() => {
  FakeAudio.langsam = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Klingt falsch? after a blocked clip', () => {
  it('does not report a clip that never sounded when the first-tap unlock plays another one muted', async () => {
    const hoerer = new Map<string, (() => void)[]>();
    vi.stubGlobal('window', {
      addEventListener: (a: string, f: () => void) => hoerer.set(a, [...(hoerer.get(a) ?? []), f]),
      removeEventListener: () => undefined,
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
    });
    vi.stubGlobal('Audio', FakeAudio);
    FakeAudio.blockiert = true;
    const v = await import('../../src/io/vorlesen');
    const gemeldet: string[] = [];
    v.beimAbspielen((g) => gemeldet.push(g.text));
    v.tonFreischaltenBeimErstenTipp();
    // a clip refused without a tap
    expect(await v.vorlesen('Zoo')).toBe('fehler');
    // the first tap unlocks the element with another clip, muted — and that one works
    FakeAudio.blockiert = false;
    hoerer.get('click')?.[0]?.();
    await new Promise((r) => setTimeout(r, 0));
    expect(gemeldet).toEqual([]);
  });
});

describe('a clip that starts after its hint was shown', () => {
  const fensterStub = () =>
    vi.stubGlobal('window', {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
    });

  it('tells the caller when the clip sounds after the call resolved fehler (slow network)', async () => {
    vi.useFakeTimers();
    fensterStub();
    vi.stubGlobal('Audio', FakeAudio);
    FakeAudio.langsam = true;
    const v = await import('../../src/io/vorlesen');
    const ergebnisse: string[] = [];
    let spaet = 0;
    void v.vorlesen('Zoo', undefined, () => (spaet += 1)).then((r) => ergebnisse.push(r));
    await vi.advanceTimersByTimeAsync(4001);
    expect(ergebnisse).toEqual(['fehler']);
    expect(spaet).toBe(0);
    FakeAudio.letzte?.onplaying?.(); // the file came at last: the child hears it
    expect(spaet).toBe(1);
  });

  it('does not call it for a clip that started in time', async () => {
    vi.useFakeTimers();
    fensterStub();
    vi.stubGlobal('Audio', FakeAudio);
    FakeAudio.langsam = true;
    const v = await import('../../src/io/vorlesen');
    let spaet = 0;
    const r = v.vorlesen('Zoo', undefined, () => (spaet += 1));
    FakeAudio.letzte?.onplaying?.();
    FakeAudio.letzte?.onended?.();
    expect(await r).toBe('mp3');
    await vi.advanceTimersByTimeAsync(5000);
    expect(spaet).toBe(0);
  });

  it('does not call it for a call a newer tap replaced', async () => {
    vi.useFakeTimers();
    fensterStub();
    vi.stubGlobal('Audio', FakeAudio);
    FakeAudio.langsam = true;
    const v = await import('../../src/io/vorlesen');
    let spaet = 0;
    void v.vorlesen('Zoo', undefined, () => (spaet += 1));
    await vi.advanceTimersByTimeAsync(4001);
    void v.vorlesen('Bus');
    FakeAudio.letzte?.onplaying?.(); // „Bus“ sounds, not „Zoo“
    expect(spaet).toBe(0);
  });
});
