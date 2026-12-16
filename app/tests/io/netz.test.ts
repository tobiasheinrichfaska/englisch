import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ID_BYTES, vollPacken } from '../../src/logic/netz/einladung';
import { GETRENNT_MS, MAX_GEPUFFERT, anbieten, beschreibungLesen, kanalAus, keineAntwortText, wachen } from '../../src/io/netz';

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

describe('the way two devices found each other (wegVon, through anbieten)', () => {
  type Art = string | undefined;
  const weg = async (lokal: Art, fern: Art): Promise<string> => {
    class Kanal2 extends EventTarget {
      readyState = 'open';
      bufferedAmount = 0;
      close() {}
    }
    class Pc extends EventTarget {
      connectionState = 'connected';
      iceGatheringState = 'complete';
      localDescription = { sdp: 'v=0' };
      createDataChannel() {
        return new Kanal2();
      }
      async createOffer() {
        return { type: 'offer', sdp: 'v=0' };
      }
      async setLocalDescription() {}
      async setRemoteDescription() {}
      async getStats() {
        return new Map<string, unknown>([
          ['p', { type: 'candidate-pair', nominated: true, localCandidateId: 'l', remoteCandidateId: 'r' }],
          ['l', { candidateType: lokal }],
          ['r', { candidateType: fern }],
        ]);
      }
      close() {}
    }
    vi.stubGlobal('RTCPeerConnection', Pc);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    try {
      const einladung = await anbieten();
      return (await einladung.verbinden('v=0')).weg;
    } finally {
      vi.unstubAllGlobals();
    }
  };

  it('host and peer-reflexive: directly in the WLAN', async () => {
    expect(await weg('host', 'prflx')).toBe('direkt im WLAN');
  });
  it('a relay on the remote side: named after the local candidate', async () => {
    expect(await weg('host', 'relay')).toBe('über host');
  });
  it('a relay on the local side: named relay', async () => {
    expect(await weg('relay', 'host')).toBe('über relay');
  });
});

describe('beschreibungLesen: a whole code must unpack to an SDP', () => {
  const id = new Uint8Array(ID_BYTES).fill(1);
  const roh = (text: Uint8Array) => vollPacken('angebot', id, Uint8Array.of(0, ...text)); // 0: not deflated
  it('refuses a payload that does not start with v=0', async () => {
    expect(await beschreibungLesen(roh(new TextEncoder().encode('hello')))).toBeUndefined();
    expect(await beschreibungLesen(roh(new TextEncoder().encode('v=0\nok')))).toMatchObject({ art: 'angebot', sdp: 'v=0\nok' });
  });
  it('refuses a payload that is no valid UTF-8', async () => {
    expect(await beschreibungLesen(roh(Uint8Array.of(0x76, 0x3d, 0x30, 0x0a, 0xff)))).toBeUndefined();
  });
});
