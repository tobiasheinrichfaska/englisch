// A direct connection between two browsers in the same WLAN, without any server:
// WebRTC data channel, introduced by QR codes.
// No STUN/TURN — the devices meet in the local network or not at all, and the page says which.
// Compact codes (src/logic/netz/einladung.ts); only a description that does not fit the
// template travels whole, deflated here. For lost connections: an iPad answers with its own identity (io/identitaet.ts), the host
// keeps a standing place per iPad (`platzBereiten`) that the iPad takes without a code of its own (`platzNehmen`),
// and a connection that went quiet ends within seconds (`wachen`) instead of seeming to hold.
import {
  ID_BYTES,
  MAX_SDP,
  kompaktPacken,
  nachrichtLesen,
  sdpBauen,
  sdpKuerzen,
  sdpLesen,
  vollPacken,
  type Art,
  type Beschreibung,
} from '../logic/netz/einladung';
import { antwortFuer, identitaetAus, mitZugang, type Identitaet } from '../logic/netz/identitaet';
import type { EigeneIdentitaet } from './identitaet';
import { hoechstens } from './zeit';

const SAMMELN_MS = 4000;
/** Reading the connection's statistics must not hold the join up. */
const STATISTIK_MS = 1000;
/** The other side scans the answer first: wait long enough for a person with a camera. */
const VERBINDEN_MS = 120000;
/** More than an offer or answer ever holds: a code that unpacks beyond this is refused. */
const MAX_AUSGEPACKT = 64 * 1024;
/** „disconnected“ this long (ICE says so after a few seconds without an answer) = the connection has ended. */
export const GETRENNT_MS = 6000;
/** An iPad taking its place: when the host is there, it answers within milliseconds. */
export const PLATZ_MS = 8000;
/**
 * A standing place something reached that did not become a channel this fast is spent (one use only). It must be
 * clearly longer than PLATZ_MS: the clock starts when the first ICE check reaches the place, while the iPad may
 * still be connecting for up to PLATZ_MS — a shorter time spends a place under an iPad that is about to arrive.
 */
export const VERBRAUCHT_MS = 12000;

/** A channel with more unsent bytes than this takes no further message (the state is sent whole again anyway). */
export const MAX_GEPUFFERT = 256 * 1024;

export interface Kanal {
  /** true when the text went into an open channel; false when it was dropped (channel not open). */
  senden(text: string): boolean;
  beiNachricht(f: (text: string) => void): void;
  /** Once, when the connection ended — closed by either side, failed, or quiet for GETRENNT_MS. */
  beiEnde(f: () => void): void;
  schliessen(): void;
  /** How the two found each other, in words (never an address). */
  readonly weg: string;
  /** On the host: the identity in the iPad's answer, when it carries one (logic/netz/identitaet.ts). */
  readonly gegenueber?: Identitaet | undefined;
}

/** Safari, Chrome, Edge and Firefox have it; some embedded or test browsers do not (Playwright's WebKit on Windows). */
export function webrtcDa(): boolean {
  return typeof RTCPeerConnection === 'function';
}

export const OHNE_WEBRTC = 'Dieser Browser kann keine direkte Verbindung zu einem anderen Gerät aufbauen (WebRTC fehlt). Bitte Safari, Chrome oder Edge verwenden.';

function neueVerbindung(zertifikat?: RTCCertificate): RTCPeerConnection {
  if (!webrtcDa()) throw new Error(OHNE_WEBRTC);
  if (zertifikat) {
    try {
      return new RTCPeerConnection({ iceServers: [], certificates: [zertifikat] });
    } catch {
      // Refused (expired?): a certificate of its own — a rejoin then fails at once, the two codes still work.
    }
  }
  return new RTCPeerConnection({ iceServers: [] });
}

/** The full description once all local candidates are in (one QR code, no trickling). */
function gesammelt(pc: RTCPeerConnection): Promise<string> {
  return new Promise((fertig) => {
    const ende = () => fertig(pc.localDescription?.sdp ?? '');
    if (pc.iceGatheringState === 'complete') return ende();
    const frist = window.setTimeout(ende, SAMMELN_MS);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(frist);
        ende();
      }
    });
  });
}

export function offen(channel: RTCDataChannel, pc: RTCPeerConnection, ms: number, grund: string): Promise<void> {
  return new Promise((fertig, fehler) => {
    if (channel.readyState === 'open') return fertig();
    const ende = () => {
      window.clearTimeout(frist);
      channel.removeEventListener('open', geoeffnet);
      pc.removeEventListener('connectionstatechange', geaendert);
    };
    const geoeffnet = () => {
      ende();
      fertig();
    };
    const geaendert = () => {
      if (pc.connectionState !== 'failed') return;
      ende();
      fehler(new Error('Keine direkte Verbindung möglich – trennt das WLAN die Geräte voneinander?'));
    };
    const frist = window.setTimeout(() => {
      ende();
      fehler(new Error(grund));
    }, ms);
    channel.addEventListener('open', geoeffnet);
    pc.addEventListener('connectionstatechange', geaendert);
  });
}

async function wegVon(pc: RTCPeerConnection): Promise<string> {
  try {
    const stats = await hoechstens(pc.getStats(), STATISTIK_MS);
    if (!stats) return 'verbunden';
    let paar: RTCIceCandidatePairStats | undefined;
    stats.forEach((s) => {
      if (s.type === 'candidate-pair' && (s as RTCIceCandidatePairStats).nominated) paar = s as RTCIceCandidatePairStats;
    });
    const lokal = paar ? (stats.get(paar.localCandidateId) as { candidateType?: string } | undefined) : undefined;
    const fern = paar ? (stats.get(paar.remoteCandidateId) as { candidateType?: string } | undefined) : undefined;
    // prflx: learned from the other's own packets (a standing place has no candidates of the iPad) — direct too.
    const direkt = (art?: string) => art === 'host' || art === 'prflx';
    if (direkt(lokal?.candidateType) && direkt(fern?.candidateType)) return 'direkt im WLAN';
    return lokal?.candidateType ? `über ${lokal.candidateType}` : 'verbunden';
  } catch {
    return 'verbunden';
  }
}

/**
 * Messages are kept from the moment the channel exists until the page listens: the host greets the
 * iPad („hallo“) at once, maybe before the iPad's side has finished opening.
 */
function puffern(channel: RTCDataChannel): (f: (text: string) => void) => void {
  const wartend: string[] = [];
  let empfaenger: ((text: string) => void) | undefined;
  channel.addEventListener('message', (e) => {
    const text = String(e.data);
    if (empfaenger) empfaenger(text);
    else wartend.push(text);
  });
  return (f) => {
    empfaenger = f;
    for (const text of wartend.splice(0)) f(text);
  };
}

interface Horcher {
  addEventListener(typ: string, f: () => void): void;
  removeEventListener(typ: string, f: () => void): void;
}

/**
 * Ends a connection honestly (no ping of our own, which a throttled background tab could fail): at once when the
 * channel closes or the connection fails or closes; after GETRENNT_MS of „disconnected“ (it may come back before);
 * and when the page is visible again, whatever happened meanwhile — a page that was asleep may have missed the
 * events. `ende` is called once. Returns the function that ends it now.
 */
export function wachen(
  pc: Horcher & { readonly connectionState: RTCPeerConnectionState },
  channel: Horcher & { readonly readyState: RTCDataChannelState },
  ende: () => void,
  seite: (Horcher & { readonly visibilityState: DocumentVisibilityState }) | undefined = typeof document === 'undefined' ? undefined : document,
): () => void {
  let vorbei = false;
  let frist: ReturnType<typeof setTimeout> | undefined;
  const aus = () => {
    if (vorbei) return;
    vorbei = true;
    if (frist !== undefined) clearTimeout(frist);
    pc.removeEventListener('connectionstatechange', pruefen);
    channel.removeEventListener('close', aus);
    seite?.removeEventListener('visibilitychange', sichtbar);
    ende();
  };
  function pruefen() {
    if (vorbei) return;
    const z = pc.connectionState;
    if (z === 'failed' || z === 'closed' || channel.readyState === 'closing' || channel.readyState === 'closed') aus();
    else if (z === 'disconnected') frist ??= setTimeout(aus, GETRENNT_MS);
    else if (frist !== undefined) {
      clearTimeout(frist);
      frist = undefined;
    }
  }
  function sichtbar() {
    if (seite?.visibilityState === 'visible') pruefen();
  }
  pc.addEventListener('connectionstatechange', pruefen);
  channel.addEventListener('close', aus);
  seite?.addEventListener('visibilitychange', sichtbar);
  pruefen();
  return aus;
}

export function kanalAus(
  channel: RTCDataChannel,
  pc: RTCPeerConnection,
  weg: string,
  beiNachricht: (f: (text: string) => void) => void,
  gegenueber?: Identitaet,
): Kanal {
  const enden: (() => void)[] = [];
  let vorbei = false;
  const beenden = wachen(pc, channel, () => {
    vorbei = true;
    channel.close();
    pc.close(); // the other side learns it at once
    for (const f of enden.splice(0)) f();
  });
  return {
    weg,
    gegenueber,
    senden: (text) => {
      if (channel.readyState !== 'open') return false; // ending: the watcher says so
      if (channel.bufferedAmount > MAX_GEPUFFERT) return false; // the other side does not keep up: drop, do not pile up
      try {
        channel.send(text);
        return true;
      } catch {
        queueMicrotask(beenden);
        return false;
      }
    },
    beiNachricht,
    beiEnde: (f) => {
      if (vorbei) queueMicrotask(f);
      else enden.push(f);
    },
    schliessen: beenden,
  };
}

/** The inviting side: an offer for the QR code, then the answer read back from the other device. */
export async function anbieten() {
  const pc = neueVerbindung();
  const channel = pc.createDataChannel('stunde', { ordered: true });
  const nachrichten = puffern(channel);
  let sdp: string;
  try {
    await pc.setLocalDescription(await pc.createOffer());
    sdp = await gesammelt(pc);
  } catch (e) {
    pc.close();
    throw e;
  }
  return {
    sdp,
    async verbinden(antwortSdp: string): Promise<Kanal> {
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: antwortSdp });
        await offen(channel, pc, 20000, 'Die Verbindung kam nicht zustande (20 s).');
        const b = sdpLesen(antwortSdp);
        return kanalAus(channel, pc, await wegVon(pc), nachrichten, b && identitaetAus(b));
      } catch (e) {
        pc.close();
        throw e;
      }
    },
    abbrechen: () => pc.close(),
  };
}

/** What an iPad says when no channel came: it cannot know whether the teacher's device read its answer. */
export const keineAntwortText = (zustand: RTCPeerConnectionState): string =>
  zustand === 'failed'
    ? 'Keine direkte Verbindung zum Lehrergerät möglich. Sind beide im selben WLAN? Manche WLANs trennen die Geräte.'
    : 'Das Lehrergerät hat die Antwort nicht eingelesen (2 Minuten) – oder das WLAN trennt die Geräte.';

/**
 * The joining side: answer an offer from the link, then wait until the host has read the answer. With the
 * device's identity (io/identitaet.ts) the answer carries its certificate and fixed ICE data — the host keeps them
 * and can let this iPad back in later without any code from it.
 */
export async function antworten(angebotSdp: string, ich?: EigeneIdentitaet) {
  const pc = neueVerbindung(ich?.zertifikat);
  const kommt = new Promise<{ channel: RTCDataChannel; nachrichten: (f: (text: string) => void) => void }>((fertig) =>
    pc.addEventListener('datachannel', (e) => fertig({ channel: e.channel, nachrichten: puffern(e.channel) }), { once: true }),
  );
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: angebotSdp });
    const roh = await pc.createAnswer();
    const fest = ich && roh.sdp ? mitZugang(roh.sdp, ich.zugang) : undefined;
    try {
      await pc.setLocalDescription(fest ? { type: 'answer', sdp: fest } : roh);
    } catch (e) {
      if (!fest) throw e;
      await pc.setLocalDescription(roh); // the browser refuses fixed ICE data: it joins, a rejoin needs the codes
    }
  } catch (e) {
    pc.close();
    throw e;
  }
  let sdp: string;
  try {
    sdp = await gesammelt(pc);
  } catch (e) {
    pc.close();
    throw e;
  }
  return {
    sdp,
    async verbunden(): Promise<Kanal> {
      let uhr: number | undefined;
      const frist = new Promise<never>((_, fehler) => {
        uhr = window.setTimeout(() => fehler(new Error(keineAntwortText(pc.connectionState))), VERBINDEN_MS);
      });
      try {
        const { channel, nachrichten } = await Promise.race([kommt, frist]).finally(() => window.clearTimeout(uhr));
        await offen(channel, pc, 20000, 'Die Verbindung kam nicht zustande (20 s).');
        return kanalAus(channel, pc, await wegVon(pc), nachrichten);
      } catch (e) {
        pc.close();
        throw e;
      }
    },
    abbrechen: () => pc.close(),
  };
}

/** A standing place on the host: an offer whose answer the host wrote from the iPad's identity. */
export interface Platz {
  /** The host's offer — packed with `platzCode` it is the iPad's rejoin code. */
  readonly angebot: Beschreibung;
  /** The iPad came: its channel. Fails when the place is spent (reached, but no channel within VERBRAUCHT_MS) or closed. */
  readonly kommt: Promise<Kanal>;
  /** Nothing has reached it yet: it may be replaced without breaking an iPad's way back. */
  frei(): boolean;
  schliessen(): void;
}

async function angebotMitAntwort(pc: RTCPeerConnection, ipad: Identitaet): Promise<Beschreibung> {
  await pc.setLocalDescription(await pc.createOffer());
  const angebot = sdpLesen(await gesammelt(pc));
  if (!angebot) throw new Error('Das Angebot passt nicht in die Vorlage.');
  await pc.setRemoteDescription({ type: 'answer', sdp: antwortFuer(ipad) });
  return angebot;
}

/**
 * The host keeps a place ready for one known iPad: the iPad's answer is
 * written at once, so the place waits — for hours if need be — until that iPad's checks arrive, and becomes a
 * channel within milliseconds. Only the offer travels to the iPad. One use: once something reached it, it becomes
 * a channel or is spent (the browsers keep the first handshake), and the host makes a new one.
 */
export async function platzBereiten(ipad: Identitaet): Promise<Platz> {
  const pc = neueVerbindung();
  const channel = pc.createDataChannel('stunde', { ordered: true });
  const nachrichten = puffern(channel);
  let angebot: Beschreibung;
  try {
    angebot = await angebotMitAntwort(pc, ipad);
  } catch (e) {
    pc.close();
    throw e;
  }
  let erledigt = false;
  let frist: number | undefined;
  let aufgeben: (grund: Error) => void = () => undefined;
  const kommt = new Promise<Kanal>((fertig, fehler) => {
    aufgeben = (grund) => {
      if (erledigt) return;
      erledigt = true;
      window.clearTimeout(frist);
      pc.close();
      fehler(grund);
    };
    pc.addEventListener('iceconnectionstatechange', () => {
      if (erledigt || frist !== undefined || pc.iceConnectionState === 'new') return;
      frist = window.setTimeout(() => aufgeben(new Error('Der Platz ist verbraucht.')), VERBRAUCHT_MS);
    });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') aufgeben(new Error('Der Platz ist verbraucht.'));
    });
    channel.addEventListener(
      'open',
      () => {
        if (erledigt) return;
        erledigt = true;
        window.clearTimeout(frist);
        void wegVon(pc).then((weg) => fertig(kanalAus(channel, pc, weg, nachrichten)));
      },
      { once: true },
    );
  });
  kommt.catch(() => undefined); // whoever holds the place decides; a place closed unwatched ends quietly
  return {
    angebot,
    kommt,
    frei: () => !erledigt && pc.iceConnectionState === 'new',
    schliessen: () => aufgeben(new Error('Der Platz ist geschlossen.')),
  };
}

/**
 * An iPad takes its standing place: it answers the host's offer itself, with its identity — nothing goes back by
 * code. Ends within PLATZ_MS: the host answers at once when it is there and knows this iPad.
 */
export async function platzNehmen(angebot: Beschreibung, ich: EigeneIdentitaet): Promise<Kanal> {
  const pc = neueVerbindung(ich.zertifikat);
  const warten = new Promise<Kanal>((fertig, fehler) => {
    const frist = window.setTimeout(() => fehler(new Error('Das Lehrergerät hat nicht geantwortet.')), PLATZ_MS);
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState !== 'failed') return;
      window.clearTimeout(frist);
      fehler(new Error('Die Verbindung zum Lehrergerät kam nicht zustande.'));
    });
    pc.addEventListener(
      'datachannel',
      (e) => {
        const channel = e.channel;
        const nachrichten = puffern(channel);
        const auf = () => {
          window.clearTimeout(frist);
          void wegVon(pc).then((weg) => fertig(kanalAus(channel, pc, weg, nachrichten)));
        };
        if (channel.readyState === 'open') auf();
        else channel.addEventListener('open', auf, { once: true });
      },
      { once: true },
    );
  });
  warten.catch(() => undefined); // handled below; a late timeout after an error stays quiet
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: sdpBauen(angebot) });
    const roh = await pc.createAnswer();
    const fest = roh.sdp ? mitZugang(roh.sdp, ich.zugang) : undefined;
    if (!fest) throw new Error('Dieses iPad kann seinen alten Platz nicht nehmen.');
    await pc.setLocalDescription({ type: 'answer', sdp: fest });
    return await warten;
  } catch (e) {
    pc.close();
    throw e;
  }
}

/** Text → smaller bytes for a QR code (deflate-raw where the browser can); first byte: 1 packed, 0 not. */
export async function packen(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') return Uint8Array.of(0, ...bytes);
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return Uint8Array.of(1, ...new Uint8Array(await new Response(stream).arrayBuffer()));
}

export async function auspacken(bytes: Uint8Array): Promise<string | undefined> {
  try {
    let roh: Uint8Array;
    if (bytes[0] === 0) roh = bytes.slice(1);
    else if (bytes[0] === 1 && typeof DecompressionStream !== 'undefined') {
      const leser = new Blob([bytes.slice(1) as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const teile: Uint8Array[] = [];
      let laenge = 0;
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        laenge += value.length;
        if (laenge > MAX_AUSGEPACKT) {
          await leser.cancel();
          return undefined;
        }
        teile.push(value);
      }
      roh = new Uint8Array(laenge);
      let bei = 0;
      for (const t of teile) {
        roh.set(t, bei);
        bei += t.length;
      }
    } else return undefined;
    return new TextDecoder('utf-8', { fatal: true }).decode(roh);
  } catch {
    return undefined;
  }
}

/** A new invitation's id (each answer is accepted only by the invitation it answers). */
export function neueId(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(ID_BYTES));
}

/** An offer or answer as the bytes of a QR code: compact when the template fits, else the whole SDP packed. */
export async function beschreibungPacken(art: Exclude<Art, 'wieder'>, id: Uint8Array, sdp: string): Promise<Uint8Array> {
  const b = sdpLesen(sdp);
  return b ? kompaktPacken(art, id, b) : vollPacken(art, id, await packen(sdpKuerzen(sdp)));
}

/** A scanned or pasted code back to its kind, id and the SDP for setRemoteDescription — or undefined. */
export async function beschreibungLesen(bytes: Uint8Array): Promise<{ art: Art; id: Uint8Array; sdp: string } | undefined> {
  const n = nachrichtLesen(bytes);
  if (!n) return undefined;
  if ('beschreibung' in n) return { art: n.art, id: n.id, sdp: sdpBauen(n.beschreibung) };
  const sdp = await auspacken(n.voll);
  return sdp && sdp.startsWith('v=0') && sdp.length <= MAX_SDP ? { art: n.art, id: n.id, sdp } : undefined;
}
