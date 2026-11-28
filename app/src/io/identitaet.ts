// This iPad's identity for every connection it makes (logic/netz/identitaet.ts): a DTLS certificate in IndexedDB and
// a fixed ICE user and password in localStorage, both made once and kept on this device only. The host keeps them
// from the iPad's first answer and can then let it back in without any code from the iPad. Without storage (private
// mode, blocked) both live as long as the page: a dropped connection still comes back, after a reload the iPad needs
// the codes again. Every wait has its own limit — IndexedDB in Safari has been seen to hang.
import { lesen as speicherLesen, schreiben as speicherSchreiben } from './speicher';
import { hoechstens } from './zeit';
import { zugangAus, zugangLesen, type Zugang } from '../logic/netz/identitaet';

const DATENBANK = 'englisch';
const ABLAGE = 'geraet';
const ZERTIFIKAT = 'zertifikat';
const ZUGANG = 'englisch-zugang';
const WARTEN_MS = 3000;
/** Browsers cap a certificate at a year; a new one comes a day before it ends (the host then needs the two codes once). */
const GUELTIG_MS = 365 * 24 * 60 * 60 * 1000;
const ERNEUERN_MS = 24 * 60 * 60 * 1000;

export interface EigeneIdentitaet {
  /** Undefined where the browser cannot make one (then every connection has its own and a rejoin fails at once). */
  readonly zertifikat: RTCCertificate | undefined;
  readonly zugang: Zugang;
}

function oeffnen(): Promise<IDBDatabase> {
  return new Promise((fertig, fehler) => {
    const anfrage = indexedDB.open(DATENBANK, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(ABLAGE);
    anfrage.onsuccess = () => fertig(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error);
    anfrage.onblocked = () => fehler(new Error('IndexedDB blockiert'));
  });
}

function lesen(db: IDBDatabase): Promise<unknown> {
  return new Promise((fertig, fehler) => {
    const anfrage = db.transaction(ABLAGE).objectStore(ABLAGE).get(ZERTIFIKAT);
    anfrage.onsuccess = () => fertig(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error);
  });
}

function schreiben(db: IDBDatabase, zertifikat: RTCCertificate): Promise<void> {
  return new Promise((fertig, fehler) => {
    const tx = db.transaction(ABLAGE, 'readwrite');
    tx.objectStore(ABLAGE).put(zertifikat, ZERTIFIKAT);
    tx.oncomplete = () => fertig();
    tx.onerror = () => fehler(tx.error);
    tx.onabort = () => fehler(tx.error);
  });
}

async function zertifikatNeu(): Promise<RTCCertificate | undefined> {
  if (typeof RTCPeerConnection !== 'function' || typeof RTCPeerConnection.generateCertificate !== 'function') return undefined;
  const art = { name: 'ECDSA', namedCurve: 'P-256', expires: GUELTIG_MS };
  return hoechstens(RTCPeerConnection.generateCertificate(art), WARTEN_MS);
}

async function zertifikatLaden(): Promise<RTCCertificate | undefined> {
  const db = typeof indexedDB === 'undefined' ? undefined : await hoechstens(oeffnen(), WARTEN_MS);
  const alt = db ? await hoechstens(lesen(db), WARTEN_MS) : undefined;
  if (typeof RTCCertificate !== 'undefined' && alt instanceof RTCCertificate && alt.expires - Date.now() > ERNEUERN_MS) {
    db?.close();
    return alt;
  }
  const neu = await zertifikatNeu();
  if (db && neu) await hoechstens(schreiben(db, neu), WARTEN_MS);
  db?.close();
  return neu;
}

function zugangLaden(): Zugang {
  try {
    const text = speicherLesen(ZUGANG);
    const alt = text ? zugangLesen(JSON.parse(text)) : undefined;
    if (alt) return alt;
  } catch {
    // Storage off or a broken entry: a new one below.
  }
  const neu = zugangAus(crypto.getRandomValues(new Uint8Array(32)));
  speicherSchreiben(ZUGANG, JSON.stringify(neu)); // storage off: this one lives as long as the page
  return neu;
}

let geladen: Promise<EigeneIdentitaet> | undefined;

/** This device's identity — the same for every call while the page lives. */
export function eigeneIdentitaet(): Promise<EigeneIdentitaet> {
  geladen ??= (async () => {
    const zugang = zugangLaden();
    let zertifikat: RTCCertificate | undefined;
    try {
      zertifikat = await zertifikatLaden();
    } catch {
      zertifikat = await zertifikatNeu().catch(() => undefined);
    }
    return { zertifikat, zugang };
  })();
  return geladen;
}
