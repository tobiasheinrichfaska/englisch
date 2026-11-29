import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { einladungHoeren, mikrofonFehler } from '../../src/io/ton';

class Spur {
  muted = false;
  onended: (() => void) | null = null;
  onmute: (() => void) | null = null;
  stop = vi.fn();
}

class Kontext {
  static letzter: Kontext;
  /** Whether resume() brings the context back. */
  static laeuftWieder = true;
  state = 'suspended';
  sampleRate = 48000;
  destination = {};
  onstatechange: (() => void) | null = null;
  constructor() {
    Kontext.letzter = this;
  }
  resume() {
    if (Kontext.laeuftWieder) this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createMediaStreamSource() {
    return { connect: () => undefined };
  }
  createScriptProcessor() {
    return { connect: () => undefined, onaudioprocess: null };
  }
  wechselt(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
}

let spur: Spur;

beforeEach(() => {
  vi.useFakeTimers();
  spur = new Spur();
  Kontext.laeuftWieder = true;
  vi.stubGlobal('AudioContext', Kontext);
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [spur] }) },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const starten = async () => {
  const onAus = vi.fn();
  const ton = await einladungHoeren(() => undefined, onAus);
  return { ton, onAus, ctx: Kontext.letzter };
};

describe('einladungHoeren: a microphone that stops delivering', () => {
  it('regression: a track that ends is reported, once', async () => {
    const { onAus } = await starten();
    spur.onended?.();
    spur.onended?.();
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('regression: an audio context that is interrupted and cannot be resumed is reported', async () => {
    const { onAus, ctx } = await starten();
    Kontext.laeuftWieder = false;
    ctx.wechselt('interrupted');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('regression: an audio context that never runs is reported', async () => {
    Kontext.laeuftWieder = false;
    const { onAus } = await starten();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('regression: a track that stays muted is reported', async () => {
    const { onAus } = await starten();
    spur.muted = true;
    spur.onmute?.();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('says nothing about a short interruption or while all is well', async () => {
    const { onAus, ctx } = await starten();
    ctx.wechselt('interrupted'); // resume() brings it back
    spur.muted = true;
    spur.onmute?.();
    spur.muted = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).not.toHaveBeenCalled();
  });

  it('says nothing after it was stopped', async () => {
    const { ton, onAus, ctx } = await starten();
    Kontext.laeuftWieder = false;
    ctx.wechselt('interrupted');
    ton.stop();
    spur.onended?.();
    ctx.onstatechange?.();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).not.toHaveBeenCalled();
    expect(spur.stop).toHaveBeenCalled();
  });
});

describe('mikrofonFehler', () => {
  const nichtGefunden = () => new DOMException('no mediaDevices', 'NotFoundError');

  it('regression: without mediaDevices it names https, not a missing microphone', () => {
    vi.stubGlobal('navigator', {});
    expect(mikrofonFehler(nichtGefunden())).toMatch(/nur über https/);
  });

  it('with mediaDevices a NotFoundError still means no microphone', () => {
    expect(mikrofonFehler(nichtGefunden())).toMatch(/kein Mikrofon gefunden/);
  });
});
