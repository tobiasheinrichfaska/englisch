// Corrupted and odd input of the sound receiver, built packet by packet (the wire format is repeated here on
// purpose: these tests pin it). Found unpinned by a mutation test of logic/ton/modem.ts.
import { describe, expect, it } from 'vitest';
import { empfaenger, MAX_BYTES } from '../../../src/logic/ton/modem';

const RATE = 48000;
const SYMBOL_S = 0.09;
const MARKE_HZ = [11250, 11906.25];
const SYMBOLE = 8; // ceil(23 bytes / 3)

function crc(bytes: ArrayLike<number>): number {
  let c = 0xffff;
  for (const b of [0x45, 0x37, ...Array.from(bytes)]) {
    c ^= b << 8;
    for (let i = 0; i < 8; i += 1) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff;
  }
  return c;
}

interface Paketwerte {
  kennung: number;
  nr: number;
  anzahl: number;
  len: number;
  daten?: Uint8Array;
  /** XOR onto the check bytes (high, low). */
  crcStoerung?: [number, number];
}

/** The 23 bytes of one packet: header, 16 data bytes, check value. */
function paketBytes(w: Paketwerte): Uint8Array {
  const b = new Uint8Array(23);
  b.set([w.kennung >> 8, w.kennung & 255, w.nr, w.anzahl, w.len]);
  b.set(w.daten ?? new Uint8Array(16).fill(w.nr + 1), 5);
  const p = crc(b.subarray(0, 21));
  b.set([(p >> 8) ^ (w.crcStoerung?.[0] ?? 0), (p & 255) ^ (w.crcStoerung?.[1] ?? 0)], 21);
  return b;
}

interface Klangwahl {
  /** Level of the whole packet (1 = as the sender plays it). */
  laut?: number;
  /** Marker length in seconds, centred in the marker slot (default: the whole slot). */
  markeS?: number;
  /** Extra tones next to the marker tones: [index of the marker tone, relative amplitude]. */
  nachbar?: [number, number][];
}

/** One packet as samples: marker, then eight symbols. */
function klang(bytes: Uint8Array, w: Klangwahl = {}): Float32Array {
  const symbol = Math.round(SYMBOL_S * RATE);
  const blende = Math.round(0.006 * RATE);
  const aus = new Float32Array((SYMBOLE + 1) * symbol);
  const laut = w.laut ?? 1;
  const schreibe = (bei: number, hz: number[], staerke: number, von = 0, bis = symbol) => {
    for (let i = von; i < bis; i += 1) {
      const huelle = Math.min(1, (i - von) / blende, (bis - 1 - i) / blende);
      let x = 0;
      for (let t = 0; t < hz.length; t += 1) x += Math.sin((2 * Math.PI * (hz[t] as number) * i) / RATE + t * t * 0.7);
      aus[bei + i] = staerke * huelle * x;
    }
  };
  const kurz = Math.round(((w.markeS ?? SYMBOL_S) * RATE));
  const von = Math.round((symbol - kurz) / 2);
  schreibe(0, MARKE_HZ, 0.4 * laut, von, von + kurz);
  for (const [t, a] of w.nachbar ?? []) {
    const mitte = MARKE_HZ[t] as number;
    for (let i = von; i < von + kurz; i += 1) {
      const huelle = Math.min(1, (i - von) / blende, (von + kurz - 1 - i) / blende);
      aus[i] = (aus[i] as number) + 0.4 * laut * a * huelle * (Math.sin((2 * Math.PI * (mitte - 281.25) * i) / RATE) + Math.sin((2 * Math.PI * (mitte + 281.25) * i) / RATE));
    }
  }
  for (let s = 0; s < SYMBOLE; s += 1) {
    const hz = Array.from({ length: 6 }, (_, g) => {
      const byte = bytes[s * 3 + (g >> 1)] ?? 0;
      return 1500 + (g * 16 + (g % 2 === 0 ? byte >> 4 : byte & 15)) * 93.75;
    });
    schreibe((s + 1) * symbol, hz, (0.9 / 6) * laut);
  }
  return aus;
}

/** Packets one after the other, a little silence in between and at both ends. */
function strom(...teile: Float32Array[]): Float32Array {
  const luecke = Math.round(0.25 * RATE);
  const laenge = teile.reduce((n, t) => n + t.length + luecke, luecke);
  const aus = new Float32Array(laenge);
  let bei = luecke;
  for (const t of teile) {
    aus.set(t, bei);
    bei += t.length + luecke;
  }
  return aus;
}

function hoeren(samples: Float32Array, e = empfaenger(RATE)) {
  for (let i = 0; i < samples.length; i += 4096) e.nimm(samples.subarray(i, i + 4096));
  return e.nimm(new Float32Array(RATE));
}

const nachrichtVon = (len: number, fuell: number) => Uint8Array.from({ length: len }, (_, i) => (i * 7 + fuell) & 255);
/** Packets of a real message with the header values of a sender. */
function echtePakete(nachricht: Uint8Array, kennungUeberschreiben?: number) {
  const kennung = kennungUeberschreiben ?? crc(nachricht);
  const anzahl = Math.ceil(nachricht.length / 16);
  return Array.from({ length: anzahl }, (_, nr) => {
    const daten = new Uint8Array(16);
    daten.set(nachricht.subarray(nr * 16, (nr + 1) * 16));
    return { kennung, nr, anzahl, len: nachricht.length, daten } satisfies Paketwerte;
  });
}

describe('the receiver on a clean hand-made packet (baseline of the cases below)', () => {
  it('a message in two packets is heard whole', () => {
    const n = nachrichtVon(20, 3);
    const stand = hoeren(strom(...echtePakete(n).map((p) => klang(paketBytes(p)))));
    expect(stand.nachricht).toEqual(n);
    expect(stand).toMatchObject({ teile: 2, gesamt: 2 });
  });
});


const paket = (w: Paketwerte, k?: Klangwahl) => klang(paketBytes(w), k);

describe('the receiver refuses packets that do not hold together', () => {
  const zwei = echtePakete(nachrichtVon(20, 5));

  it('a flipped check byte (high or low) drops the packet', () => {
    for (const stoerung of [[0x01, 0], [0, 0x01], [0x80, 0], [0, 0x80]] as [number, number][]) {
      const stand = hoeren(strom(paket({ ...(zwei[0] as Paketwerte), crcStoerung: stoerung })));
      expect(stand).toMatchObject({ teile: 0, gesamt: 0 });
    }
    // the same packet unharmed is taken
    expect(hoeren(strom(paket(zwei[0] as Paketwerte)))).toMatchObject({ teile: 1, gesamt: 2 });
  });

  it('a corrupt packet among good ones is left out, the message waits for its next loop', () => {
    const n = nachrichtVon(20, 5);
    const kaputt = paket({ ...(zwei[1] as Paketwerte), crcStoerung: [0, 1] });
    const e = empfaenger(RATE);
    const erst = hoeren(strom(paket(zwei[0] as Paketwerte), kaputt), e);
    expect(erst).toMatchObject({ teile: 1, gesamt: 2 });
    expect(erst.nachricht).toBeUndefined();
    expect(hoeren(strom(paket(zwei[1] as Paketwerte)), e).nachricht).toEqual(n);
  });

  it('a packet number at or beyond the packet count is refused, although its check value fits', () => {
    for (const nr of [2, 3, 255]) {
      const stand = hoeren(strom(paket({ ...(zwei[0] as Paketwerte), nr })));
      expect(stand).toMatchObject({ teile: 0, gesamt: 0 });
    }
    const einPaket = echtePakete(nachrichtVon(5, 1))[0] as Paketwerte;
    expect(hoeren(strom(paket({ ...einPaket, nr: 1 })))).toMatchObject({ teile: 0, gesamt: 0 });
  });

  it('a length that does not fit the packet count is refused, although its check value fits', () => {
    const p = zwei[0] as Paketwerte;
    for (const [len, anzahl] of [[20, 3], [20, 1], [16, 2], [17, 1], [33, 2], [0, 0], [0, 1], [5, 0], [255, 15]] as const) {
      const stand = hoeren(strom(paket({ ...p, len, anzahl })));
      expect(stand, `len ${len}, count ${anzahl}`).toMatchObject({ teile: 0, gesamt: 0 });
    }
  });

  it('the longest message (255 bytes, 16 packets) is still taken', () => {
    expect(MAX_BYTES).toBe(255);
    const n = nachrichtVon(MAX_BYTES, 9);
    const stand = hoeren(strom(...echtePakete(n).map((p) => paket(p))));
    expect(stand.nachricht).toEqual(n);
    expect(stand).toMatchObject({ teile: 16, gesamt: 16 });
  });

  it('a message whose check value does not fit its content is never reported as complete', () => {
    const n = nachrichtVon(20, 5);
    const stand = hoeren(strom(...echtePakete(n, crc(n) ^ 0x0100).map((p) => paket(p))));
    expect(stand).toMatchObject({ teile: 2, gesamt: 2 });
    expect(stand.nachricht).toBeUndefined();
  });
});

describe('the receiver tells one message from the next', () => {
  it('a packet of another message with the same length replaces what was heard', () => {
    const a = echtePakete(nachrichtVon(20, 5));
    const b = echtePakete(nachrichtVon(20, 6));
    expect(b[0]?.kennung).not.toBe(a[0]?.kennung);
    const stand = hoeren(strom(paket(a[0] as Paketwerte), paket(b[1] as Paketwerte)));
    expect(stand).toMatchObject({ teile: 1, gesamt: 2 });
  });

  it('a packet with the same check value but another length replaces what was heard', () => {
    const a = echtePakete(nachrichtVon(20, 5));
    const stand = hoeren(strom(paket(a[0] as Paketwerte), paket({ ...(a[1] as Paketwerte), len: 30 })));
    expect(stand).toMatchObject({ teile: 1, gesamt: 2 });
  });

  it('a new message wipes the finished one: no stale result while it is still incomplete', () => {
    const a = nachrichtVon(20, 5);
    const b = echtePakete(nachrichtVon(40, 6));
    const e = empfaenger(RATE);
    expect(hoeren(strom(...echtePakete(a).map((p) => paket(p))), e).nachricht).toEqual(a);
    const stand = hoeren(strom(paket(b[0] as Paketwerte)), e);
    expect(stand.nachricht).toBeUndefined();
    expect(stand).toMatchObject({ teile: 1, gesamt: 3 });
  });

  it('a new message that fails its final check leaves no stale result either', () => {
    const a = nachrichtVon(20, 5);
    const n = nachrichtVon(20, 6);
    const e = empfaenger(RATE);
    expect(hoeren(strom(...echtePakete(a).map((p) => paket(p))), e).nachricht).toEqual(a);
    const stand = hoeren(strom(...echtePakete(n, crc(n) ^ 1).map((p) => paket(p))), e);
    expect(stand.nachricht).toBeUndefined();
    expect(stand.teile).toBe(2);
  });

  it('hearing the finished message again keeps it', () => {
    const a = nachrichtVon(20, 5);
    const e = empfaenger(RATE);
    hoeren(strom(...echtePakete(a).map((p) => paket(p))), e);
    expect(hoeren(strom(paket(echtePakete(a)[0] as Paketwerte)), e).nachricht).toEqual(a);
  });
});

describe('the receiver refuses a sample rate it cannot work with', () => {
  it('not finite, or below 32 kHz', () => {
    for (const r of [NaN, Infinity, -Infinity, 0, -48000, 31999]) expect(() => empfaenger(r), String(r)).toThrow();
    expect(() => empfaenger(32000)).not.toThrow();
  });
});

describe('what counts as a marker', () => {
  const p = paketBytes(echtePakete(nachrichtVon(5, 1))[0] as Paketwerte);
  const mit = (k: Klangwahl, vorlauf = 0) => {
    const x = klang(p, k);
    const v = new Float32Array(x.length + Math.round(vorlauf * RATE));
    v.set(x, Math.round(vorlauf * RATE));
    return hoeren(strom(v)).teile;
  };

  it('a marker that is too quiet is not one, a quiet but clear one is (tones of 0.003 against 0.005)', () => {
    expect(mit({ laut: 0.003 / 0.4 })).toBe(0);
    expect(mit({ laut: 0.005 / 0.4 })).toBe(1);
  });

  it('both marker tones must stand out from the frequencies beside them', () => {
    expect(mit({ nachbar: [[0, 0.27]] })).toBe(1);
    expect(mit({ nachbar: [[0, 0.31]] })).toBe(0);
    expect(mit({ nachbar: [[1, 0.31]] })).toBe(0);
    expect(mit({ nachbar: [[0, 0.5]] })).toBe(0);
  });

  it('a marker must be seen over at least two steps (20 ms): a 4.5 ms burst at two alignments', () => {
    // Aligned at 0 ms the burst is seen by three windows, at 2 ms by two (found by trying; the receiver is
    // deterministic).
    expect(mit({ markeS: 0.0045 }, 0)).toBe(1);
    expect(mit({ markeS: 0.0045 }, 0.002)).toBe(0);
  });
});
