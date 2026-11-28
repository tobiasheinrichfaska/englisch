import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { offen } from '../../src/io/netz';
import { hoechstens } from '../../src/io/zeit';

describe('hoechstens', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('gives the value when it comes in time, undefined when it does not, undefined on a refusal', async () => {
    expect(await hoechstens(Promise.resolve(7), 1000)).toBe(7);
    expect(await hoechstens(Promise.reject(new Error('x')), 1000)).toBeUndefined();
    const nie = hoechstens(new Promise<number>(() => undefined), 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await nie).toBeUndefined();
  });

  it('leaves no timer behind once the answer is in', async () => {
    await hoechstens(Promise.resolve(1), 1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('offen: no listener or timer is left behind', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (i: number) => clearTimeout(i) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const bau = () => {
    const channel = Object.assign(new EventTarget(), { readyState: 'connecting' }) as unknown as RTCDataChannel;
    const pc = Object.assign(new EventTarget(), { connectionState: 'connecting' }) as unknown as RTCPeerConnection;
    const zaehl = (t: EventTarget) => {
      let n = 0;
      const add = t.addEventListener.bind(t);
      const rem = t.removeEventListener.bind(t);
      t.addEventListener = (...a: Parameters<typeof add>) => (n++, add(...a));
      t.removeEventListener = (...a: Parameters<typeof rem>) => (n--, rem(...a));
      return () => n;
    };
    return { channel, pc, kanalN: zaehl(channel), pcN: zaehl(pc) };
  };

  it('open: listeners removed, timer cleared', async () => {
    const { channel, pc, kanalN, pcN } = bau();
    const p = offen(channel, pc, 20000, 'zu spät');
    channel.dispatchEvent(new Event('open'));
    await p;
    expect(kanalN()).toBe(0);
    expect(pcN()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('failed: rejected, listeners removed, timer cleared', async () => {
    const { channel, pc, kanalN, pcN } = bau();
    const p = offen(channel, pc, 20000, 'zu spät');
    const erwartet = expect(p).rejects.toThrow('Keine direkte Verbindung');
    (pc as { connectionState: string }).connectionState = 'failed';
    pc.dispatchEvent(new Event('connectionstatechange'));
    await erwartet;
    expect(kanalN()).toBe(0);
    expect(pcN()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('timeout: rejected with the reason, listeners removed', async () => {
    const { channel, pc, kanalN, pcN } = bau();
    const p = offen(channel, pc, 20000, 'zu spät');
    const erwartet = expect(p).rejects.toThrow('zu spät');
    await vi.advanceTimersByTimeAsync(20000);
    await erwartet;
    expect(kanalN()).toBe(0);
    expect(pcN()).toBe(0);
  });
});
