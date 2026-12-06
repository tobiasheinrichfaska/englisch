import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GETRENNT_MS, MAX_GEPUFFERT, kanalAus, keineAntwortText, wachen } from '../../src/io/netz';

describe('keineAntwortText: no channel after two minutes (regression)', () => {
  it('does not blame the teacher for not reading the answer when the devices cannot reach each other', () => {
    expect(keineAntwortText('failed')).toContain('WLAN');
    expect(keineAntwortText('failed')).not.toContain('nicht eingelesen');
    expect(keineAntwortText('new')).toContain('nicht eingelesen');
    expect(keineAntwortText('new')).toContain('WLAN');
  });
});

// Fast, honest detection of lost connections: a connection that
// failed, closed or went quiet ends within seconds — no ping of our own that a throttled background tab could fail.

class Verbindung extends EventTarget {
  connectionState: RTCPeerConnectionState = 'connected';
  setzen(z: RTCPeerConnectionState) {
    this.connectionState = z;
    this.dispatchEvent(new Event('connectionstatechange'));
  }
}
class Kanal extends EventTarget {
  readyState: RTCDataChannelState = 'open';
}
class Seite extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
}

describe('kanalAus: backpressure (audit 5)', () => {
  it('drops a message while the channel holds more than MAX_GEPUFFERT unsent bytes', () => {
    const sent: string[] = [];
    const channel = Object.assign(new Kanal(), {
      bufferedAmount: 0,
      send: (t: string) => void sent.push(t),
      close: () => undefined,
    });
    const pc = Object.assign(new Verbindung(), { close: () => undefined });
    const k = kanalAus(channel as unknown as RTCDataChannel, pc as unknown as RTCPeerConnection, 'Test', () => undefined);
    expect(k.senden('a')).toBe(true);
    channel.bufferedAmount = MAX_GEPUFFERT + 1;
    expect(k.senden('b')).toBe(false);
    channel.bufferedAmount = 0;
    expect(k.senden('c')).toBe(true);
    expect(sent).toEqual(['a', 'c']);
  });
});

describe('wachen: when a connection counts as ended', () => {
  let pc: Verbindung;
  let kanal: Kanal;
  let seite: Seite;
  let ende: ReturnType<typeof vi.fn<() => void>>;
  beforeEach(() => {
    vi.useFakeTimers();
    pc = new Verbindung();
    kanal = new Kanal();
    seite = new Seite();
    ende = vi.fn<() => void>();
  });
  afterEach(() => vi.useRealTimers());

  it('at once when it fails or closes, or the channel closes — and only once', () => {
    for (const art of ['failed', 'closed', 'kanal'] as const) {
      pc = new Verbindung();
      kanal = new Kanal();
      ende = vi.fn<() => void>();
      wachen(pc, kanal, ende, seite);
      if (art === 'kanal') kanal.dispatchEvent(new Event('close'));
      else pc.setzen(art);
      pc.setzen('failed');
      kanal.dispatchEvent(new Event('close'));
      expect(ende).toHaveBeenCalledTimes(1);
    }
  });

  it('quiet („disconnected“) for GETRENNT_MS: ended — back before that: it holds', () => {
    wachen(pc, kanal, ende, seite);
    pc.setzen('disconnected');
    vi.advanceTimersByTime(GETRENNT_MS - 1);
    expect(ende).not.toHaveBeenCalled();
    pc.setzen('connected');
    vi.advanceTimersByTime(GETRENNT_MS * 2);
    expect(ende).not.toHaveBeenCalled();
    pc.setzen('disconnected');
    vi.advanceTimersByTime(GETRENNT_MS);
    expect(ende).toHaveBeenCalledTimes(1);
  });

  it('a page visible again looks for itself: a connection closed while it slept (no event came) ends then', () => {
    wachen(pc, kanal, ende, seite);
    pc.connectionState = 'closed'; // as after RTCPeerConnection.close(): no event
    expect(ende).not.toHaveBeenCalled();
    seite.visibilityState = 'hidden';
    seite.dispatchEvent(new Event('visibilitychange'));
    expect(ende).not.toHaveBeenCalled();
    seite.visibilityState = 'visible';
    seite.dispatchEvent(new Event('visibilitychange'));
    expect(ende).toHaveBeenCalledTimes(1);
  });

  it('a connection already dead when it is watched ends at once; the returned function ends it too', () => {
    pc.connectionState = 'failed';
    wachen(pc, kanal, ende, seite);
    expect(ende).toHaveBeenCalledTimes(1);
    const zweites = vi.fn<() => void>();
    const aus = wachen(new Verbindung(), new Kanal(), zweites, seite);
    aus();
    aus();
    expect(zweites).toHaveBeenCalledTimes(1);
  });

  it('stops listening once ended (no timer, no handler left)', () => {
    const aus = wachen(pc, kanal, ende, seite);
    pc.setzen('disconnected');
    aus();
    vi.advanceTimersByTime(GETRENNT_MS * 2);
    seite.dispatchEvent(new Event('visibilitychange'));
    expect(ende).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
