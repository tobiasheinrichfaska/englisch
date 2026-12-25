// What a reload must not lose (logic/stunde/wieder.ts): on the host its lesson, on an iPad its place in it and,
// its way back (the host's standing place for it). localStorage, on this device only; read back
// strictly, older than six hours = gone. Without storage (private mode, blocked) a reload loses the lesson as
// before — the lesson itself runs the same.
import {
  ausweisLesen,
  rueckwegLesen,
  sicherungLesen,
  sicherungText,
  type Ausweis,
  type Rueckweg,
  type Sicherung,
} from '../logic/stunde/wieder';
import { beiFremderAenderung, jsonLesen, loeschen, schreiben as speichern } from './speicher';

const GASTGEBER = 'englisch-stunde-gastgeber';
const GERAET = 'englisch-stunde-geraet';
const RUECKWEG = 'englisch-stunde-rueckweg';

const lesen = jsonLesen;

/** False when the storage is off: the lesson then lives as long as the page. */
function schreiben(schluessel: string, text: string | undefined): boolean {
  return text === undefined ? loeschen(schluessel) : speichern(schluessel, text);
}

// A stored entry that reads back as nothing (expired or invalid) is deleted: it holds children's names and must not
// stay on the device.
function laden<T>(schluessel: string, lesenAls: (x: unknown, jetzt: number) => T | undefined, jetzt: number): T | undefined {
  const r = lesenAls(lesen(schluessel), jetzt);
  if (r === undefined) loeschen(schluessel); // nothing stored, expired or broken: removing is harmless or wanted
  return r;
}

export const sicherungLaden = (jetzt: number): Sicherung | undefined => laden(GASTGEBER, sicherungLesen, jetzt);
export const sicherungSpeichern = (s: Sicherung): void => void schreiben(GASTGEBER, sicherungText(s));
export const sicherungVergessen = (): void => void schreiben(GASTGEBER, undefined);

export const ausweisLaden = (jetzt: number): Ausweis | undefined => laden(GERAET, ausweisLesen, jetzt);
export const ausweisSpeichern = (a: Ausweis): boolean => schreiben(GERAET, JSON.stringify(a));
export const ausweisVergessen = (): void => void schreiben(GERAET, undefined);
/**
 * This device's place as it stands now: another page of it (the camera app opens a new tab per scanned link) may have
 * got a place since this one looked, or given it up. The stored one counts, unless this page's own could not be stored
 * (`gespeichert` false: storage off, or names still on their way) and is the newer one.
 */
export function ausweisJetzt(eigener: Ausweis | undefined, gespeichert: boolean, jetzt: number): Ausweis | undefined {
  const abgelegt = ausweisLaden(jetzt);
  return eigener && !gespeichert && !(abgelegt && abgelegt.zeit > eigener.zeit) ? eigener : abgelegt;
}
/** Called when another page of this device may have changed the place; returns the way to stop listening. */
export const beiFremdemAusweis = (f: () => void): (() => void) => beiFremderAenderung(GERAET, f);

export const rueckwegLaden = (jetzt: number): Rueckweg | undefined => laden(RUECKWEG, rueckwegLesen, jetzt);
export const rueckwegSpeichern = (r: Rueckweg): void => void schreiben(RUECKWEG, JSON.stringify(r));
export const rueckwegVergessen = (): void => void schreiben(RUECKWEG, undefined);
/** Called when another page of this device may have got a way back; returns the way to stop listening. */
export const beiFremdemRueckweg = (f: () => void): (() => void) => beiFremderAenderung(RUECKWEG, f);
