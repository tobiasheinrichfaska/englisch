// The invitation of a lesson as sound: the teacher's device plays it in a loop, an iPad that
// does not use its camera listens with its microphone. The message is cut into packets; each packet is a
// marker (two tones of their own) and then symbols of three bytes, one tone out of sixteen for each of the
// six half-bytes. A packet carries which message it belongs to, its place and a check value, so listening
// may start anywhere and takes what it missed from the next loop. Audible on purpose: phone speakers and
// microphones carry this band reliably. Pure: samples in and out, the sample rate is a parameter. Anyone in
// earshot gets the invitation, as anyone who sees the QR code does; the iPad's answer still has to be shown
// to the teacher's camera.

export const DATEN_JE_PAKET = 16;
export const MAX_PAKETE = 16;
export const MAX_BYTES = MAX_PAKETE * DATEN_JE_PAKET - 1;

const SYMBOL_S = 0.09;
/** The part of a symbol that is analysed (the rest is left to echo and timing). */
const FENSTER_S = 0.044;
const SCHRITT_S = 0.01;
/**
 * Where the middle of a marker lies after the first window that saw it (clean signals: 55 to 75 ms).
 * Reverberation draws out the end of a marker but not its start, so this is the second place to try.
 */
const MITTE_AB_BEGINN_S = 0.065;
const BLENDE_S = 0.006;
const BASIS_HZ = 1500;
const ABSTAND_HZ = 93.75;
const GRUPPEN = 6;
const BYTES_JE_SYMBOL = GRUPPEN / 2;
const MARKE_HZ = [11250, 11906.25] as const;
/** Kopf: message check value (2), index, number of packets, length; then the data and its check value (2). */
const PAKET_BYTES = 5 + DATEN_JE_PAKET + 2;
const SYMBOLE = Math.ceil(PAKET_BYTES / BYTES_JE_SYMBOL);
const MIN_RATE = 32000;

/** The audio device runs too slowly for the marker tones (some Bluetooth headsets switch to 16 kHz). */
export class AbtastrateZuNiedrig extends Error {
  constructor() {
    super('Dieses Gerät gibt den Ton zu grob wieder (zu niedrige Abtastrate) – bitte stattdessen den Code mit der Kamera scannen.');
    this.name = 'AbtastrateZuNiedrig';
  }
}

export const abtastrateReicht = (rate: number) => Number.isFinite(rate) && rate >= MIN_RATE;
/** Both marker tones must be this much stronger than the frequencies beside them. */
const MARKE_UEBER = 12;

/** CRC-16/CCITT-FALSE, over a marker of this app. */
function pruefwert(bytes: ArrayLike<number>): number {
  let c = 0xffff;
  const alles = [0x45, 0x37, ...Array.from(bytes)];
  for (const b of alles) {
    c ^= b << 8;
    for (let i = 0; i < 8; i += 1) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff;
  }
  return c;
}

const tonHz = (gruppe: number, wert: number) => BASIS_HZ + (gruppe * 16 + wert) * ABSTAND_HZ;

/** The packets of a message, in order. */
export function sender(nachricht: Uint8Array): Uint8Array[] {
  if (nachricht.length < 1 || nachricht.length > MAX_BYTES) throw new Error('Ton: die Nachricht ist zu lang oder leer');
  const kennung = pruefwert(nachricht);
  const anzahl = Math.ceil(nachricht.length / DATEN_JE_PAKET);
  return Array.from({ length: anzahl }, (_, nr) => {
    const paket = new Uint8Array(SYMBOLE * BYTES_JE_SYMBOL);
    paket.set([kennung >> 8, kennung & 255, nr, anzahl, nachricht.length]);
    paket.set(nachricht.subarray(nr * DATEN_JE_PAKET, (nr + 1) * DATEN_JE_PAKET), 5);
    const p = pruefwert(paket.subarray(0, 5 + DATEN_JE_PAKET));
    paket.set([p >> 8, p & 255], 5 + DATEN_JE_PAKET);
    return paket;
  });
}

/** One whole round of the message as samples — to be played in a loop. */
export function schleife(nachricht: Uint8Array, rate: number): Float32Array {
  const pakete = sender(nachricht);
  const symbol = Math.round(SYMBOL_S * rate);
  const blende = Math.max(1, Math.round(BLENDE_S * rate));
  const aus = new Float32Array(pakete.length * (SYMBOLE + 1) * symbol);
  let bei = 0;
  const toene = (hz: readonly number[], staerke: number) => {
    for (let i = 0; i < symbol; i += 1) {
      const huelle = Math.min(1, i / blende, (symbol - 1 - i) / blende);
      let x = 0;
      // Phases spread out, so the tones do not all peak together.
      for (let t = 0; t < hz.length; t += 1) x += Math.sin((2 * Math.PI * (hz[t] as number) * i) / rate + t * t * 0.7);
      aus[bei + i] = staerke * huelle * x;
    }
    bei += symbol;
  };
  for (const paket of pakete) {
    toene(MARKE_HZ, 0.4);
    for (let s = 0; s < SYMBOLE; s += 1) {
      const hz = Array.from({ length: GRUPPEN }, (_, g) => {
        const byte = paket[s * BYTES_JE_SYMBOL + (g >> 1)] ?? 0;
        return tonHz(g, g % 2 === 0 ? byte >> 4 : byte & 15);
      });
      toene(hz, 0.9 / GRUPPEN);
    }
  }
  return aus;
}

/** Goertzel power of one frequency in a Hann-windowed frame. */
function staerke(frame: Float32Array, rate: number, hz: number): number {
  const k = 2 * Math.cos((2 * Math.PI * hz) / rate);
  let s1 = 0;
  let s2 = 0;
  for (const x of frame) {
    const s0 = x + k * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - k * s1 * s2;
}

export interface Hoerstand {
  /** Packets of the current message heard so far. */
  readonly teile: number;
  /** 0 until the first packet was heard. */
  readonly gesamt: number;
  readonly nachricht?: Uint8Array;
}

export interface Empfaenger {
  /** The next samples of the microphone. */
  nimm(samples: Float32Array): Hoerstand;
}

export function empfaenger(rate: number): Empfaenger {
  if (!abtastrateReicht(rate)) throw new AbtastrateZuNiedrig();
  const symbol = SYMBOL_S * rate;
  const laenge = Math.round(FENSTER_S * rate);
  const schritt = Math.round(SCHRITT_S * rate);
  const hann = Float32Array.from({ length: laenge }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (laenge - 1)));
  const frame = new Float32Array(laenge);
  let puffer = new Float32Array(0);
  /** Position of puffer[0] in the whole stream, and of the next window to look at for a marker. */
  let anfang = 0;
  let suche = 0;
  let markeSeit: number | undefined;
  let markeBis = 0;
  /** Markers whose symbols are not all here yet: first window that saw each, and the middle of all that did. */
  const offen: { seit: number; mitte: number }[] = [];
  const abBeginn = MITTE_AB_BEGINN_S * rate;
  let kennung = -1;
  let gesamtLaenge = 0;
  const teile = new Map<number, Uint8Array>();
  let gesamt = 0;
  let fertig: Uint8Array | undefined;

  const fenster = (von: number): Float32Array => {
    for (let i = 0; i < laenge; i += 1) frame[i] = (puffer[von - anfang + i] ?? 0) * (hann[i] as number);
    return frame;
  };
  const istMarke = (von: number): boolean => {
    const f = fenster(von);
    return MARKE_HZ.every((hz) => {
      const hier = staerke(f, rate, hz);
      const daneben = (staerke(f, rate, hz - 3 * ABSTAND_HZ) + staerke(f, rate, hz + 3 * ABSTAND_HZ)) / 2;
      return hier > MARKE_UEBER * daneben && hier > 1e-6 * laenge * laenge;
    });
  };
  /** Reads the packet behind a marker centred there; false if the check value does not fit. */
  const paketLesen = (mitte: number): boolean => {
    const bytes = new Uint8Array(SYMBOLE * BYTES_JE_SYMBOL);
    for (let s = 0; s < SYMBOLE; s += 1) {
      const f = fenster(Math.round(mitte + (s + 1) * symbol - laenge / 2));
      for (let g = 0; g < GRUPPEN; g += 1) {
        let best = 0;
        let most = -1;
        for (let w = 0; w < 16; w += 1) {
          const p = staerke(f, rate, tonHz(g, w));
          if (p > most) {
            most = p;
            best = w;
          }
        }
        const i = s * BYTES_JE_SYMBOL + (g >> 1);
        bytes[i] = (bytes[i] ?? 0) | (g % 2 === 0 ? best << 4 : best);
      }
    }
    const p = pruefwert(bytes.subarray(0, 5 + DATEN_JE_PAKET));
    if (bytes[5 + DATEN_JE_PAKET] !== p >> 8 || bytes[6 + DATEN_JE_PAKET] !== (p & 255)) return false;
    const [hoch = 0, tief = 0, nr = 0, anzahl = 0, len = 0] = bytes;
    if (len < 1 || len > MAX_BYTES || anzahl !== Math.ceil(len / DATEN_JE_PAKET) || nr >= anzahl) return false;
    const diese = (hoch << 8) | tief;
    if (diese !== kennung || len !== gesamtLaenge) {
      kennung = diese;
      gesamtLaenge = len;
      teile.clear();
      fertig = undefined;
    }
    gesamt = anzahl;
    teile.set(nr, bytes.slice(5, 5 + DATEN_JE_PAKET));
    if (teile.size < anzahl) return true;
    const ganz = new Uint8Array(anzahl * DATEN_JE_PAKET);
    for (const [i, daten] of teile) ganz.set(daten, i * DATEN_JE_PAKET);
    const nachricht = ganz.slice(0, len);
    if (pruefwert(nachricht) === kennung) fertig = nachricht;
    return true;
  };

  return {
    nimm(samples) {
      const neu = new Float32Array(puffer.length + samples.length);
      neu.set(puffer);
      neu.set(samples, puffer.length);
      puffer = neu;
      const ende = anfang + puffer.length;
      for (; suche + laenge <= ende; suche += schritt) {
        if (istMarke(suche)) {
          markeSeit ??= suche;
          markeBis = suche;
        } else if (markeSeit !== undefined) {
          // The windows that saw the marker lie around its middle.
          if (markeBis - markeSeit >= 2 * schritt) offen.push({ seit: markeSeit, mitte: (markeSeit + markeBis + laenge) / 2 });
          markeSeit = undefined;
        }
      }
      for (let m = offen[0]; m && Math.max(m.mitte, m.seit + abBeginn) + SYMBOLE * symbol + laenge / 2 <= ende; m = offen[0]) {
        offen.shift();
        if (!paketLesen(m.mitte)) paketLesen(m.seit + abBeginn);
      }
      // Keep only what an open marker or the search still needs.
      const ab = Math.floor(Math.min(suche, markeSeit ?? suche, offen[0]?.seit ?? suche));
      if (ab > anfang) {
        puffer = puffer.slice(ab - anfang);
        anfang = ab;
      }
      return { teile: teile.size, gesamt, ...(fertig ? { nachricht: fertig } : {}) };
    },
  };
}
