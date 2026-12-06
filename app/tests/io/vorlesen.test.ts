import { afterEach, describe, expect, it, vi } from 'vitest';

// A fake audio element: `play` rejects while `blockiert` (autoplay refused), else it "starts" and fires onplaying.
class FakeAudio {
  static blockiert = true;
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
    if (FakeAudio.blockiert) return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    this.paused = false;
    queueMicrotask(() => this.onplaying?.());
    return Promise.resolve();
  }
}

afterEach(() => {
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
