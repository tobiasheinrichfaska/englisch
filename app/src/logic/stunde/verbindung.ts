// Messages of the connection itself, next to the lesson's (nachrichten.ts): a device that connected first says
// who it was („anmelden“ — empty for a new iPad, its old place after a reload, wieder.ts); the host greets it
// with the name and id it gave it and its own id; „Ping senden“ is answered with a „pong“; „ende“ = the host
// closed the lesson, the device forgets its place; „entfernt“ = the host took this one iPad out of the lesson, the
// device forgets its place too (an old app refuses the unknown message and treats the close as a lost connection); „voll“ = the host refuses this iPad because the lesson has no
// place left (`grund`: 'platz' = all places are taken, 'zaehler' = the host has numbered 99 iPads in total; absent
// = 'platz', as the first version sent it; the device shows a fixed text per reason). „uhr“/„zeit“ = an iPad learns how far its
// clock is from the host's (uhr.ts), „spielen“ = the host has a clip played on the iPads of a task at a moment of
// its clock, „meldung“ = an iPad passes on a „Klingt falsch?“ to the teacher's device; „platz“ = the host's
// standing place for this iPad as a rejoin code (logic/netz/identitaet.ts): the iPad keeps it and takes it by
// itself when its connection ends or after a reload; „daten“ = the fingerprints of the sender's exercise data
// (passung.ts). The host sends it right BEFORE „hallo“: an app from before it passes over everything unknown until it
// is greeted, later it would show an error. An iPad answers with its own only then, so an older host never gets one
// (it would take an unknown first message for a new iPad, and refuse a later one). Read strictly.
import { meldungLesen } from '../meldungen/meldungen';
import { ausBase64url } from '../netz/einladung';
import { platzCodeLesen } from '../netz/identitaet';
import { ABDRUECKE_WERT, type Abdruecke } from './passung';
import { istKennung } from './stunde';
import { MAX_GERAETE } from './typen';

/** Why the host refuses an iPad: no free place now, or the lesson has numbered its iPads up to the limit. */
export type VollGrund = 'platz' | 'zaehler';

export type Verbindungsnachricht =
  | { readonly t: 'ping' | 'pong'; readonly n: number }
  | { readonly t: 'hallo'; readonly name: string; readonly id: string; readonly gastgeber: string }
  | { readonly t: 'anmelden'; readonly id?: string; readonly kennung?: string }
  | { readonly t: 'ende' }
  | { readonly t: 'entfernt' }
  | { readonly t: 'voll'; readonly grund?: VollGrund }
  | { readonly t: 'uhr'; readonly a: number }
  | { readonly t: 'zeit'; readonly a: number; readonly b: number }
  | { readonly t: 'spielen'; readonly text: string; readonly um: number }
  | { readonly t: 'meldung'; readonly text: string; readonly datei: string; readonly wo: string }
  | { readonly t: 'platz'; readonly kennung: string; readonly code: string }
  | { readonly t: 'daten'; readonly werte: Abdruecke };

/** What a refused iPad shows (the host holds at most MAX_GERAETE devices, itself included). */
export const VOLL_TEXT = `Die Stunde ist voll – es passen höchstens ${MAX_GERAETE - 1} iPads. Bitte beim Lehrergerät nachfragen.`;
/** What an iPad shows when the lesson has used up its iPad numbers: only the teacher can help. */
export const ZAEHLER_TEXT = 'Diese Stunde hat schon sehr viele iPads gesehen. Das Lehrergerät muss die Stunde neu starten und neu einladen.';
export const vollText = (grund: VollGrund | undefined): string => (grund === 'zaehler' ? ZAEHLER_TEXT : VOLL_TEXT);

const NAME = /^iPad \d{1,2}$/;
/** A rejoin code as base64url: far more than one with four candidates needs (about 200). */
export const MAX_PLATZ_CODE = 400;

/** A rejoin code from a „platz“ message or the device's store: base64url of a compact „wieder“ code, nothing else. */
export const istPlatzCode = (x: unknown): x is string => {
  if (typeof x !== 'string' || x.length === 0 || x.length > MAX_PLATZ_CODE) return false;
  const bytes = ausBase64url(x);
  return bytes !== undefined && platzCodeLesen(bytes) !== undefined;
};

export function verbindungLesen(text: string): Verbindungsnachricht | undefined {
  if (text.length > 1200) return undefined;
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return undefined;
  const o = x as Record<string, unknown>;
  const felder = Object.keys(o).length;
  if ((o.t === 'ping' || o.t === 'pong') && Number.isSafeInteger(o.n) && felder === 2) {
    return { t: o.t, n: o.n as number };
  }
  if (o.t === 'hallo' && typeof o.name === 'string' && NAME.test(o.name) && istKennung(o.id) && istKennung(o.gastgeber)) {
    return felder === 4 ? { t: 'hallo', name: o.name, id: o.id, gastgeber: o.gastgeber } : undefined;
  }
  if (o.t === 'anmelden') {
    if (felder === 1) return { t: 'anmelden' };
    return felder === 3 && istKennung(o.id) && istKennung(o.kennung) ? { t: 'anmelden', id: o.id, kennung: o.kennung } : undefined;
  }
  if (o.t === 'platz') {
    return felder === 3 && istKennung(o.kennung) && istPlatzCode(o.code) ? { t: 'platz', kennung: o.kennung, code: o.code } : undefined;
  }
  if (o.t === 'daten') {
    const w = o.werte;
    if (felder !== 2 || typeof w !== 'object' || w === null || Array.isArray(w)) return undefined;
    const gut = Object.entries(w).every(([id, x]) => istKennung(id) && typeof x === 'string' && ABDRUECKE_WERT.test(x));
    return gut ? { t: 'daten', werte: w as Abdruecke } : undefined;
  }
  if (o.t === 'ende' && felder === 1) return { t: 'ende' };
  if (o.t === 'entfernt' && felder === 1) return { t: 'entfernt' };
  if (o.t === 'voll' && felder === 1) return { t: 'voll' };
  if (o.t === 'voll' && felder === 2 && (o.grund === 'platz' || o.grund === 'zaehler')) return { t: 'voll', grund: o.grund };
  const zeitpunkt = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
  if (o.t === 'uhr' && felder === 2 && zeitpunkt(o.a)) return { t: 'uhr', a: o.a };
  if (o.t === 'zeit' && felder === 3 && zeitpunkt(o.a) && zeitpunkt(o.b)) return { t: 'zeit', a: o.a, b: o.b };
  if (o.t === 'spielen' && felder === 3 && zeitpunkt(o.um) && typeof o.text === 'string') {
    // The same rules as a report's text (no control characters, at most 300 characters, not blank).
    const m = meldungLesen({ text: o.text, datei: '', wo: '', von: 'x', zeit: 0, anzahl: 1 });
    return m ? { t: 'spielen', text: m.text, um: o.um } : undefined;
  }
  if (o.t === 'meldung' && felder === 4) {
    const m = meldungLesen({ text: o.text, datei: o.datei, wo: o.wo, von: 'x', zeit: 0, anzahl: 1 });
    return m ? { t: 'meldung', text: m.text, datei: m.datei, wo: m.wo } : undefined;
  }
  return undefined;
}

export const verbindungText = (n: Verbindungsnachricht): string => JSON.stringify(n);
