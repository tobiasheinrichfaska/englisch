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
import { jsonLesen, loeschen, schreiben as speichern } from './speicher';

const GASTGEBER = 'englisch-stunde-gastgeber';
const GERAET = 'englisch-stunde-geraet';
const RUECKWEG = 'englisch-stunde-rueckweg';

const lesen = jsonLesen;

function schreiben(schluessel: string, text: string | undefined): void {
  // Storage off: the lesson lives as long as the page.
  if (text === undefined) loeschen(schluessel);
  else speichern(schluessel, text);
}

// A stored entry that reads back as nothing (expired or invalid) is deleted: it holds children's names and must not
// stay on the device.
function laden<T>(schluessel: string, lesenAls: (x: unknown, jetzt: number) => T | undefined, jetzt: number): T | undefined {
  const r = lesenAls(lesen(schluessel), jetzt);
  if (r === undefined) loeschen(schluessel); // nothing stored, expired or broken: removing is harmless or wanted
  return r;
}

export const sicherungLaden = (jetzt: number): Sicherung | undefined => laden(GASTGEBER, sicherungLesen, jetzt);
export const sicherungSpeichern = (s: Sicherung): void => schreiben(GASTGEBER, sicherungText(s));
export const sicherungVergessen = (): void => schreiben(GASTGEBER, undefined);

export const ausweisLaden = (jetzt: number): Ausweis | undefined => laden(GERAET, ausweisLesen, jetzt);
export const ausweisSpeichern = (a: Ausweis): void => schreiben(GERAET, JSON.stringify(a));
export const ausweisVergessen = (): void => schreiben(GERAET, undefined);

export const rueckwegLaden = (jetzt: number): Rueckweg | undefined => laden(RUECKWEG, rueckwegLesen, jetzt);
export const rueckwegSpeichern = (r: Rueckweg): void => schreiben(RUECKWEG, JSON.stringify(r));
export const rueckwegVergessen = (): void => schreiben(RUECKWEG, undefined);
