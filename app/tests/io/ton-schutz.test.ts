// Guards of io/ton.ts that a mutation test found unpinned: constraints of the microphone, the looping source,
// clean-up when the set-up fails, the order of resume/getUserMedia, the patience before a stop is reported.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { einladungHoeren, einladungsSender } from '../../src/io/ton';

class Spur {
  muted = false;
  onended: (() => void) | null = null;
  onmute: (() => void) | null = null;
  stop = vi.fn();
}

const ereignisse: string[] = [];

class Quelle {
  buffer: unknown;
  loop = false;
  connect = vi.fn();
  start = vi.fn(() => ereignisse.push('start'));
  stop = vi.fn(() => ereignisse.push('stop'));
}

class Kontext {
  static letzter: Kontext;
  static laeuftWieder = true;
  static resumeVerzoegert: Promise<void> | undefined;
  static resumeFehler: Error | undefined;
  static knotenFehler: Error | undefined;
  state = 'suspended';
  sampleRate = 48000;
  destination = { name: 'ziel' };
  onstatechange: (() => void) | null = null;
  quellen: Quelle[] = [];
  eingang = { connect: vi.fn() };
  knoten: { connect: ReturnType<typeof vi.fn>; onaudioprocess: ((e: unknown) => void) | null } = {
    connect: vi.fn(),
    onaudioprocess: null,
  };
  resume = vi.fn(() => {
    if (Kontext.resumeFehler) return Promise.reject(Kontext.resumeFehler);
    if (Kontext.laeuftWieder) this.state = 'running';
    return Kontext.resumeVerzoegert ?? Promise.resolve();
  });
  close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });
  constructor() {
    Kontext.letzter = this;
  }
  createMediaStreamSource = vi.fn(() => this.eingang);
  createScriptProcessor = vi.fn(() => {
    if (Kontext.knotenFehler) throw Kontext.knotenFehler;
    return this.knoten;
  });
  createBuffer = vi.fn(() => ({ getChannelData: () => new Float32Array(1_000_000) }));
  createBufferSource = vi.fn(() => {
    const q = new Quelle();
    this.quellen.push(q);
    return q;
  });
  wechselt(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
}

let spur: Spur;
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  ereignisse.length = 0;
  spur = new Spur();
  Kontext.laeuftWieder = true;
  Kontext.resumeVerzoegert = undefined;
  Kontext.resumeFehler = undefined;
  Kontext.knotenFehler = undefined;
  getUserMedia = vi.fn(() => {
    ereignisse.push('getUserMedia');
    return Promise.resolve({ getTracks: () => [spur] });
  });
  vi.stubGlobal('AudioContext', Kontext);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const starten = async () => {
  const onAus = vi.fn();
  const onStand = vi.fn();
  const ton = await einladungHoeren(onStand, onAus);
  return { ton, onAus, onStand, ctx: Kontext.letzter };
};

const nachricht = Uint8Array.from([1, 2, 3, 4, 5]);

describe('einladungHoeren: the microphone is opened raw', () => {
  it('asks for no echo cancellation, no noise suppression, no gain control and no video', async () => {
    await starten();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
  });

  it('waits for resume() before it asks for the microphone, and wires source, processor and output', async () => {
    let weiter!: () => void;
    Kontext.resumeVerzoegert = new Promise<void>((r) => (weiter = r));
    const lauf = einladungHoeren(() => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(Kontext.letzter.resume).toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    weiter();
    await lauf;
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    const ctx = Kontext.letzter;
    expect(ctx.eingang.connect).toHaveBeenCalledWith(ctx.knoten);
    expect(ctx.knoten.connect).toHaveBeenCalledWith(ctx.destination);
  });

  it('a resume() that rejects fails the start before the microphone is asked for, and closes the context', async () => {
    Kontext.resumeFehler = new Error('resume kaputt');
    await expect(einladungHoeren(() => undefined)).rejects.toThrow('resume kaputt');
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(Kontext.letzter.close).toHaveBeenCalled();
  });

  it('hands every buffer to the listener with its peak', async () => {
    const { onStand, ctx } = await starten();
    const samples = new Float32Array(4096);
    samples[10] = -0.5;
    samples[20] = 0.25;
    ctx.knoten.onaudioprocess?.({ inputBuffer: { getChannelData: () => samples } });
    expect(onStand).toHaveBeenCalledTimes(1);
    expect(onStand).toHaveBeenCalledWith({ teile: 0, gesamt: 0 }, 0.5);
  });
});

describe('einladungHoeren: a set-up that fails cleans up', () => {
  it('stops the tracks, closes the context and rethrows when the processor cannot be made', async () => {
    Kontext.knotenFehler = new Error('kein Knoten');
    await expect(einladungHoeren(() => undefined)).rejects.toThrow('kein Knoten');
    expect(spur.stop).toHaveBeenCalledTimes(1);
    expect(Kontext.letzter.close).toHaveBeenCalledTimes(1);
  });

  it('closes the context and rethrows when the microphone is refused (no tracks to stop)', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('nein', 'NotAllowedError'));
    await expect(einladungHoeren(() => undefined)).rejects.toMatchObject({ name: 'NotAllowedError' });
    expect(Kontext.letzter.close).toHaveBeenCalledTimes(1);
    expect(spur.stop).not.toHaveBeenCalled();
  });
});

describe('einladungHoeren: patience before an interruption is reported', () => {
  it('reports a context that never runs after exactly 2000 ms, not before', async () => {
    Kontext.laeuftWieder = false;
    const { onAus } = await starten();
    await vi.advanceTimersByTimeAsync(1);
    expect(onAus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1998);
    expect(onAus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('keeps one timer while the interruption goes on (the first deadline is not pushed back)', async () => {
    Kontext.laeuftWieder = false;
    const { onAus, ctx } = await starten();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    ctx.wechselt('interrupted');
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(onAus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('a recovered interruption is forgotten: a later one gets a fresh timer and is reported', async () => {
    const { onAus, ctx } = await starten();
    Kontext.laeuftWieder = false;
    ctx.wechselt('interrupted');
    ctx.state = 'running'; // it came back by itself
    await vi.advanceTimersByTimeAsync(2500);
    expect(onAus).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    ctx.wechselt('interrupted');
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('tries resume() for a suspended or interrupted context, not for a running or a closed one', async () => {
    const { ctx } = await starten();
    ctx.resume.mockClear();
    spur.muted = true;
    spur.onmute?.(); // muted, but the context runs
    expect(ctx.resume).not.toHaveBeenCalled();
    Kontext.laeuftWieder = false;
    ctx.wechselt('interrupted');
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    ctx.resume.mockClear();
    ctx.wechselt('closed');
    expect(ctx.resume).not.toHaveBeenCalled();
  });

  it('does not wait for a resume() that stays pending', async () => {
    const { onAus, ctx } = await starten();
    Kontext.laeuftWieder = false;
    Kontext.resumeVerzoegert = new Promise<void>(() => undefined);
    ctx.wechselt('interrupted');
    await vi.advanceTimersByTimeAsync(2000);
    expect(onAus).toHaveBeenCalledTimes(1);
  });

  it('stop() clears a pending timer and closes the context; later events schedule nothing', async () => {
    Kontext.laeuftWieder = false;
    const { ton, ctx, onAus } = await starten();
    expect(vi.getTimerCount()).toBe(1);
    ton.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx.close).toHaveBeenCalledTimes(1);
    ctx.resume.mockClear();
    ctx.onstatechange?.();
    spur.onmute?.();
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx.resume).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onAus).not.toHaveBeenCalled();
  });

  it('reports once, and not at all after stop()', async () => {
    const a = await starten();
    spur.onended?.();
    spur.onended?.();
    expect(a.onAus).toHaveBeenCalledTimes(1);
    const b = await starten();
    b.ton.stop();
    spur.onended?.();
    expect(b.onAus).not.toHaveBeenCalled();
  });

  it('a report clears the pending timer and later events schedule nothing', async () => {
    Kontext.laeuftWieder = false;
    const { ctx, onAus } = await starten();
    expect(vi.getTimerCount()).toBe(1);
    spur.onended?.();
    expect(onAus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    ctx.resume.mockClear();
    ctx.wechselt('interrupted');
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx.resume).not.toHaveBeenCalled();
  });
});

describe('einladungsSender', () => {
  it('plays the invitation in a loop on the destination', () => {
    const sender = einladungsSender();
    const ctx = Kontext.letzter;
    expect(ctx.resume).toHaveBeenCalled();
    sender.spielen(nachricht);
    const q = ctx.quellen[0] as Quelle;
    expect(q.loop).toBe(true);
    expect(q.connect).toHaveBeenCalledWith(ctx.destination);
    expect(q.start).toHaveBeenCalledTimes(1);
  });

  it('stops the previous source before the next one starts', () => {
    const sender = einladungsSender();
    const ctx = Kontext.letzter;
    sender.spielen(nachricht);
    sender.spielen(Uint8Array.from([9, 9, 9]));
    expect(ctx.quellen).toHaveLength(2);
    expect(ereignisse).toEqual(['start', 'stop', 'start']);
    expect((ctx.quellen[0] as Quelle).stop).toHaveBeenCalledTimes(1);
    expect((ctx.quellen[1] as Quelle).stop).not.toHaveBeenCalled();
  });

  it('nothing to play stops the old source once and makes no new one', () => {
    const sender = einladungsSender();
    const ctx = Kontext.letzter;
    sender.spielen(nachricht);
    sender.spielen(undefined);
    sender.spielen(undefined);
    expect(ctx.quellen).toHaveLength(1);
    expect((ctx.quellen[0] as Quelle).stop).toHaveBeenCalledTimes(1);
    expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
  });

  it('stop() closes the context', () => {
    const sender = einladungsSender();
    sender.stop();
    expect(Kontext.letzter.close).toHaveBeenCalledTimes(1);
  });
});
