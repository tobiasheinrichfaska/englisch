// Joining a lesson without a server: the host shows a QR code with
// a link to the app whose fragment carries its connection offer (`#s=…`); an iPad scans it in the app
// (or with its camera app), answers with a QR code of its own, and the host's camera reads that.
// Large codes (89×89 and 81×81 modules) scanned unreliably, so the
// codes are compact: only what a data channel needs — ICE user and password, the DTLS fingerprint,
// addresses and ports — travels; the rest of the SDP is rebuilt from a template. A description that does
// not fit the template (another fingerprint, another mid) travels whole, packed (src/io/netz.ts).
// A third kind: a rejoin code („wieder“) — the host's standing offer for one known iPad
// (logic/netz/identitaet.ts); the iPad answers it without showing a code of its own. Always compact.
// Pure: no randomness, no compression, no WebRTC here.

export const FRAGMENT = 's=';
/** Every invitation has its own id: an answer is accepted only by the invitation it answers. */
export const ID_BYTES = 6;
/** Released apps refuse a code with more addresses: `sdpLesen` chooses which ones travel (`rang`). */
export const MAX_KANDIDATEN = 4;
/** A data-channel offer or answer with its candidates stays far below this. */
export const MAX_SDP = 6000;

/** An invitation, its answer, or a rejoin code for one known iPad (never travels whole). */
export type Art = 'angebot' | 'antwort' | 'wieder';
export type Setup = 'actpass' | 'active' | 'passive';

export type Adresse =
  | { readonly art: 'ipv4'; readonly bytes: Uint8Array }
  | { readonly art: 'ipv6'; readonly bytes: Uint8Array }
  | { readonly art: 'mdns'; readonly uuid: Uint8Array }
  | { readonly art: 'name'; readonly text: string };

export interface Kandidat {
  readonly adresse: Adresse;
  readonly port: number;
}

/** What a data channel in the WLAN needs of an offer or answer. */
export interface Beschreibung {
  readonly ufrag: string;
  readonly pwd: string;
  /** SHA-256 of the DTLS certificate (32 bytes). */
  readonly fingerabdruck: Uint8Array;
  readonly setup: Setup;
  readonly kandidaten: readonly Kandidat[];
}

export type Nachricht =
  | { readonly art: Art; readonly id: Uint8Array; readonly beschreibung: Beschreibung }
  | { readonly art: Art; readonly id: Uint8Array; readonly voll: Uint8Array };

const ICE = /^[A-Za-z0-9+/]+$/;
const UUID_LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const SETUPS: readonly Setup[] = ['actpass', 'active', 'passive'];
// Format byte: compact or whole, offer or answer; 5 = a rejoin code (compact only).
const FORMAT = { angebot: 1, antwort: 2, angebotVoll: 3, antwortVoll: 4, wieder: 5 } as const;
const ADRESS_ART = { ipv4: 1, ipv6: 2, mdns: 3, name: 4 } as const;

function ipv4Lesen(text: string): Uint8Array | undefined {
  const teile = text.split('.');
  if (teile.length !== 4 || !teile.every((t) => /^\d{1,3}$/.test(t) && Number(t) <= 255)) return undefined;
  return Uint8Array.from(teile.map(Number));
}

function ipv6Lesen(text: string): Uint8Array | undefined {
  if (!/^[0-9a-f:]+$/i.test(text) || (text.match(/::/g) ?? []).length > 1) return undefined;
  const [vorn = '', hinten] = text.split('::');
  const a = vorn ? vorn.split(':') : [];
  const b = hinten !== undefined && hinten !== '' ? hinten.split(':') : [];
  const fehlt = 8 - a.length - b.length;
  if (hinten === undefined ? fehlt !== 0 : fehlt < 1) return undefined;
  const gruppen = [...a, ...Array<string>(hinten === undefined ? 0 : fehlt).fill('0'), ...b];
  if (!gruppen.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return undefined;
  const bytes = new Uint8Array(16);
  gruppen.forEach((g, i) => {
    const n = parseInt(g, 16);
    bytes[2 * i] = n >> 8;
    bytes[2 * i + 1] = n & 255;
  });
  return bytes;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function adresseLesen(text: string): Adresse {
  const v4 = ipv4Lesen(text);
  if (v4) return { art: 'ipv4', bytes: v4 };
  const v6 = text.includes(':') ? ipv6Lesen(text) : undefined;
  if (v6) return { art: 'ipv6', bytes: v6 };
  const uuid = UUID_LOCAL.exec(text);
  if (uuid) return { art: 'mdns', uuid: Uint8Array.from((uuid.slice(1).join('').match(/../g) ?? []).map((h) => parseInt(h, 16))) };
  return { art: 'name', text };
}

export function adresseText(a: Adresse): string {
  if (a.art === 'ipv4') return Array.from(a.bytes).join('.');
  if (a.art === 'ipv6') return (hex(a.bytes).match(/.{4}/g) ?? []).join(':');
  if (a.art === 'mdns') {
    const h = hex(a.uuid);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`;
  }
  return a.text;
}

/** What browsers write behind a WLAN address (WebRTC: 0 or nothing = cable, 10 = WLAN, 50 = unknown, 900 = mobile). */
const WLAN = /\snetwork-cost 10(?:\s|$)/;

/**
 * Which addresses go first when there are more than MAX_KANDIDATEN: a laptop with virtual machines lists the
 * adapters of those before its WLAN address, and no iPad can reach them. First the WLAN, last the IPv4 addresses
 * ending in .1 (the computer's own end of a virtual network) — so a computer on a cable keeps its address too.
 */
function rang(zeile: string, a: Adresse): number {
  if (WLAN.test(zeile)) return 0;
  return a.art === 'ipv4' && a.bytes[3] === 1 ? 2 : 1;
}

/**
 * The parts of an offer or answer a data channel needs — or undefined when the description does not fit
 * the template (then it travels whole): exactly one data-channel section with mid 0 and SCTP port 5000,
 * a SHA-256 fingerprint, ICE user and password. Only UDP host candidates (no STUN/TURN in the WLAN).
 */
export function sdpLesen(sdp: string): Beschreibung | undefined {
  const zeilen = sdp.split(/\r?\n/);
  const wert = (vorne: string) => zeilen.find((z) => z.startsWith(vorne))?.slice(vorne.length).trim();
  if (zeilen.filter((z) => z.startsWith('m=')).length !== 1 || !wert('m=application ')?.endsWith('webrtc-datachannel')) return undefined;
  const ufrag = wert('a=ice-ufrag:');
  const pwd = wert('a=ice-pwd:');
  const fp = wert('a=fingerprint:sha-256 ');
  const setup = wert('a=setup:') as Setup | undefined;
  if (wert('a=mid:') !== '0' || wert('a=sctp-port:') !== '5000') return undefined;
  if (!ufrag || !pwd || !ICE.test(ufrag) || !ICE.test(pwd) || ufrag.length > 255 || pwd.length > 255) return undefined;
  if (!fp || !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i.test(fp) || !setup || !SETUPS.includes(setup)) return undefined;
  const alle: { readonly rang: number; readonly kandidat: Kandidat }[] = [];
  for (const z of zeilen) {
    const k = /^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host(?: |$)/i.exec(z);
    if (!k) continue;
    const adresse = adresseLesen(k[1] ?? '');
    const port = Number(k[2]);
    if (port < 1 || port > 65535 || (adresse.art === 'name' && adresse.text.length > 255)) continue;
    alle.push({ rang: rang(z, adresse), kandidat: { adresse, port } });
  }
  // The best ones, in the browser's order (a stable sort: equal ranks keep the browser's choice too).
  const beste = new Set([...alle].sort((x, y) => x.rang - y.rang).slice(0, MAX_KANDIDATEN));
  return {
    ufrag,
    pwd,
    fingerabdruck: Uint8Array.from(fp.split(':').map((h) => parseInt(h, 16))),
    setup,
    kandidaten: alle.filter((x) => beste.has(x)).map((x) => x.kandidat),
  };
}

/** A complete SDP from the template — what setRemoteDescription is given on the other side. */
export function sdpBauen(b: Beschreibung): string {
  const fp = Array.from(b.fingerabdruck, (x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':');
  return [
    'v=0',
    'o=- 4962303333179871722 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...b.kandidaten.map((k, i) => `a=candidate:${i + 1} 1 udp ${2113937151 - i} ${adresseText(k.adresse)} ${k.port} typ host`),
    `a=ice-ufrag:${b.ufrag}`,
    `a=ice-pwd:${b.pwd}`,
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${b.setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
}

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

/** Format byte, id (for a rejoin code: the iPad's mark), ICE user and password, fingerprint, role, candidates. */
export function kompaktPacken(art: Art, id: Uint8Array, b: Beschreibung): Uint8Array {
  if (id.length !== ID_BYTES || b.fingerabdruck.length !== 32) throw new Error('Einladung: falsche Länge');
  const teile: number[] = [FORMAT[art], ...id, b.ufrag.length, ...ascii(b.ufrag), b.pwd.length, ...ascii(b.pwd)];
  teile.push(...b.fingerabdruck, SETUPS.indexOf(b.setup), b.kandidaten.length);
  for (const k of b.kandidaten) {
    const a = k.adresse;
    teile.push(ADRESS_ART[a.art]);
    if (a.art === 'ipv4' || a.art === 'ipv6') teile.push(...a.bytes);
    else if (a.art === 'mdns') teile.push(...a.uuid);
    else teile.push(a.text.length, ...ascii(a.text));
    teile.push(k.port >> 8, k.port & 255);
  }
  return Uint8Array.from(teile);
}

/** A description that does not fit the template: the whole SDP, packed by the caller. */
export function vollPacken(art: 'angebot' | 'antwort', id: Uint8Array, gepackt: Uint8Array): Uint8Array {
  if (id.length !== ID_BYTES) throw new Error('Einladung: falsche Länge');
  return Uint8Array.of(art === 'angebot' ? FORMAT.angebotVoll : FORMAT.antwortVoll, ...id, ...gepackt);
}

/** Reads a code strictly: anything else (another app's code, a cut or padded one) → undefined. */
export function nachrichtLesen(bytes: Uint8Array): Nachricht | undefined {
  const format = bytes[0];
  if (bytes.length < 1 + ID_BYTES) return undefined;
  const id = bytes.slice(1, 1 + ID_BYTES);
  if (format === FORMAT.angebotVoll || format === FORMAT.antwortVoll) {
    const voll = bytes.slice(1 + ID_BYTES);
    return voll.length > 0 ? { art: format === FORMAT.angebotVoll ? 'angebot' : 'antwort', id, voll } : undefined;
  }
  if (format !== FORMAT.angebot && format !== FORMAT.antwort && format !== FORMAT.wieder) return undefined;
  let bei = 1 + ID_BYTES;
  const nimm = (n: number): Uint8Array | undefined => {
    if (bei + n > bytes.length) return undefined;
    bei += n;
    return bytes.slice(bei - n, bei);
  };
  const text = () => {
    const n = nimm(1)?.[0];
    const t = n ? nimm(n) : undefined;
    return t ? String.fromCharCode(...t) : undefined;
  };
  const ufrag = text();
  const pwd = text();
  const fingerabdruck = nimm(32);
  const setup = SETUPS[nimm(1)?.[0] ?? 99];
  const anzahl = nimm(1)?.[0];
  if (!ufrag || !pwd || !ICE.test(ufrag) || !ICE.test(pwd) || !fingerabdruck || !setup) return undefined;
  if (anzahl === undefined || anzahl > MAX_KANDIDATEN) return undefined;
  const kandidaten: Kandidat[] = [];
  for (let i = 0; i < anzahl; i += 1) {
    const artByte = nimm(1)?.[0];
    let adresse: Adresse | undefined;
    if (artByte === ADRESS_ART.ipv4) adresse = ((b) => b && { art: 'ipv4' as const, bytes: b })(nimm(4));
    else if (artByte === ADRESS_ART.ipv6) adresse = ((b) => b && { art: 'ipv6' as const, bytes: b })(nimm(16));
    else if (artByte === ADRESS_ART.mdns) adresse = ((b) => b && { art: 'mdns' as const, uuid: b })(nimm(16));
    else if (artByte === ADRESS_ART.name) adresse = ((t) => t && /^[A-Za-z0-9.:-]+$/.test(t) ? { art: 'name' as const, text: t } : undefined)(text());
    const port = nimm(2);
    if (!adresse || !port) return undefined;
    const p = ((port[0] ?? 0) << 8) | (port[1] ?? 0);
    if (p < 1) return undefined;
    kandidaten.push({ adresse, port: p });
  }
  if (bei !== bytes.length) return undefined;
  const art: Art = format === FORMAT.angebot ? 'angebot' : format === FORMAT.antwort ? 'antwort' : 'wieder';
  return { art, id, beschreibung: { ufrag, pwd, fingerabdruck, setup, kandidaten } };
}

export function gleicheId(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

const BASE64URL = /^[A-Za-z0-9_-]*$/;

export function base64url(bytes: Uint8Array): string {
  let binaer = '';
  for (const b of bytes) binaer += String.fromCharCode(b);
  return btoa(binaer).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function ausBase64url(text: string): Uint8Array | undefined {
  if (!BASE64URL.test(text)) return undefined;
  try {
    const binaer = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binaer, (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
}

/** The link the host shows: the app's own address with the packed invitation in the fragment. */
export function einladungsLink(seite: string, gepackt: Uint8Array): string {
  return `${seite.split('#')[0]}#${FRAGMENT}${base64url(gepackt)}`;
}

/** The packed invitation from an address (opened or scanned), or undefined (none or a broken one). */
export function ausFragment(adresse: string): Uint8Array | undefined {
  const hash = adresse.includes('#') ? adresse.slice(adresse.indexOf('#') + 1) : adresse;
  if (!hash.startsWith(FRAGMENT)) return undefined;
  const wert = hash.slice(FRAGMENT.length);
  return wert.length === 0 || wert.length > 2 * MAX_SDP ? undefined : ausBase64url(wert);
}

// Lines a data channel does not need; dropping them (and TCP candidates — devices in one WLAN meet
// over UDP) keeps a whole description small too (726 characters without this).
const UNNOETIG = [/^a=extmap-allow-mixed$/, /^a=msid-semantic/, /^a=ice-options:trickle$/, /^a=candidate:\S+ \d+ tcp /i];

/** A whole offer or answer for a code: only what a data channel in the WLAN needs. */
export function sdpKuerzen(sdp: string): string {
  const zeilen = sdp.split(/\r?\n/).filter((z) => z !== '' && !UNNOETIG.some((muster) => muster.test(z)));
  return `${zeilen.join('\r\n')}\r\n`;
}
