// Getting an iPad back without the two codes after a lost connection. An iPad uses one identity for every connection it makes: a DTLS certificate kept on the
// device (io/identitaet.ts) and a fixed ICE user and password written into each of its answers. The host keeps
// both from the iPad's first answer, so later it can write that answer itself: a standing place („Platz“) — an offer
// with the iPad's answer already set, waiting until the iPad comes. Only the host's offer travels then (over the
// live channel, or as one QR code), and the iPad never shows a code again. Its connection checks still prove it is
// the same iPad: no other device holds its certificate.
// Pure: no randomness, no WebRTC.
import { ID_BYTES, gleicheId, kompaktPacken, nachrichtLesen, sdpBauen, type Beschreibung } from './einladung';

/** This app's fixed ICE user and password: longer than any browser's own (4 and 24, Firefox 8 hex and 32). */
export const UFRAG_LAENGE = 8;
export const PWD_LAENGE = 24;
const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const UFRAG = new RegExp(`^[A-Za-z0-9]{${UFRAG_LAENGE}}$`);
const PWD = new RegExp(`^[A-Za-z0-9]{${PWD_LAENGE}}$`);
const FINGERABDRUCK = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** The ICE user and password an iPad writes into every answer it makes. */
export interface Zugang {
  readonly ufrag: string;
  readonly pwd: string;
}

/** What the host keeps of an iPad: enough to write that iPad's answer to a standing offer. */
export interface Identitaet extends Zugang {
  /** SHA-256 of the iPad's DTLS certificate (32 bytes). */
  readonly fingerabdruck: Uint8Array;
}

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A new ICE user and password from random bytes (at least UFRAG_LAENGE + PWD_LAENGE of them). */
export function zugangAus(zufall: Uint8Array): Zugang {
  if (zufall.length < UFRAG_LAENGE + PWD_LAENGE) throw new Error('Zugang: zu wenig Zufall');
  const text = Array.from(zufall.slice(0, UFRAG_LAENGE + PWD_LAENGE), (b) => ZEICHEN[b % ZEICHEN.length]).join('');
  return { ufrag: text.slice(0, UFRAG_LAENGE), pwd: text.slice(UFRAG_LAENGE) };
}

/** A stored ICE user and password — exactly the two fields in this app's format, or undefined. */
export function zugangLesen(x: unknown): Zugang | undefined {
  if (!istObjekt(x) || Object.keys(x).length !== 2) return undefined;
  const { ufrag, pwd } = x;
  return typeof ufrag === 'string' && UFRAG.test(ufrag) && typeof pwd === 'string' && PWD.test(pwd) ? { ufrag, pwd } : undefined;
}

/**
 * The browser's own answer with the iPad's fixed ICE user and password, and `setup:active` (the iPad starts the
 * DTLS handshake — what the host's written answer says; the other way round the handshake never starts). Undefined
 * when the answer does not have exactly one of each line: then it is left as it is.
 */
export function mitZugang(sdp: string, z: Zugang): string | undefined {
  const zeilen = sdp.split(/\r?\n/);
  const eine = (vorne: string) => zeilen.filter((zeile) => zeile.startsWith(vorne)).length === 1;
  if (!eine('a=ice-ufrag:') || !eine('a=ice-pwd:') || !eine('a=setup:')) return undefined;
  if (!UFRAG.test(z.ufrag) || !PWD.test(z.pwd)) return undefined;
  return zeilen
    .map((zeile) => {
      if (zeile.startsWith('a=ice-ufrag:')) return `a=ice-ufrag:${z.ufrag}`;
      if (zeile.startsWith('a=ice-pwd:')) return `a=ice-pwd:${z.pwd}`;
      if (zeile.startsWith('a=setup:')) return 'a=setup:active';
      return zeile;
    })
    .join('\r\n');
}

/**
 * The identity in an iPad's answer — only when it carries this app's fixed ICE user and password: an answer with
 * the browser's own (storage off, or the browser refused them) can never be written again by the host.
 */
export function identitaetAus(antwort: Beschreibung): Identitaet | undefined {
  const { ufrag, pwd, fingerabdruck } = antwort;
  return UFRAG.test(ufrag) && PWD.test(pwd) && fingerabdruck.length === 32 ? { ufrag, pwd, fingerabdruck } : undefined;
}

export const gleicheIdentitaet = (a: Identitaet, b: Identitaet): boolean =>
  a.ufrag === b.ufrag && a.pwd === b.pwd && gleicheId(a.fingerabdruck, b.fingerabdruck);

/** The iPad's answer to a standing offer, written by the host: no candidates — the host learns its address from its checks. */
export function antwortFuer(ipad: Identitaet): string {
  return sdpBauen({ ufrag: ipad.ufrag, pwd: ipad.pwd, fingerabdruck: ipad.fingerabdruck, setup: 'active', kandidaten: [] });
}

/** Which iPad a rejoin code is for: the first ID_BYTES characters of its ICE user (padded with 0). */
export function kennzeichen(ufrag: string): Uint8Array {
  const bytes = new Uint8Array(ID_BYTES);
  for (let i = 0; i < Math.min(ID_BYTES, ufrag.length); i += 1) bytes[i] = ufrag.charCodeAt(i) & 255;
  return bytes;
}

/** A standing place as the bytes of a code (QR, or sent over the live channel): the host's offer, marked for one iPad. */
export function platzCode(ipad: Zugang, angebot: Beschreibung): Uint8Array {
  return kompaktPacken('wieder', kennzeichen(ipad.ufrag), angebot);
}

/** A rejoin code read strictly: the iPad's mark and the host's offer — anything else (an invitation, an answer) → undefined. */
export function platzCodeLesen(bytes: Uint8Array): { readonly kennzeichen: Uint8Array; readonly angebot: Beschreibung } | undefined {
  const n = nachrichtLesen(bytes);
  return n && n.art === 'wieder' && 'beschreibung' in n ? { kennzeichen: n.id, angebot: n.beschreibung } : undefined;
}

/** Is a rejoin code meant for the iPad with this ICE user? */
export const fuerMich = (kennzeichenBytes: Uint8Array, ich: Zugang): boolean => gleicheId(kennzeichenBytes, kennzeichen(ich.ufrag));

/** True when no candidate names a real address (only `*.local` names): then the WLAN has to resolve mDNS. */
export const nurVerdeckt = (b: Beschreibung): boolean => !b.kandidaten.some((k) => k.adresse.art === 'ipv4' || k.adresse.art === 'ipv6');

const fingerabdruckText = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');

/** An identity as the host stores it (JSON): the fingerprint as in an SDP. */
export const identitaetText = (i: Identitaet) => ({ fingerabdruck: fingerabdruckText(i.fingerabdruck), ufrag: i.ufrag, pwd: i.pwd });

/** A stored identity — exactly the three fields, in this app's format — or undefined. */
export function identitaetLesen(x: unknown): Identitaet | undefined {
  if (!istObjekt(x) || Object.keys(x).length !== 3) return undefined;
  const { fingerabdruck, ufrag, pwd } = x;
  if (typeof fingerabdruck !== 'string' || !FINGERABDRUCK.test(fingerabdruck)) return undefined;
  const zugang = zugangLesen({ ufrag, pwd });
  return zugang && { ...zugang, fingerabdruck: Uint8Array.from(fingerabdruck.split(':'), (h) => parseInt(h, 16)) };
}
