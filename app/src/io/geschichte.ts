// The story being written, kept on this device (localStorage) so a reload or the next lesson can go on.
// Nothing leaves the device; „Neue Geschichte“ deletes it.
import { geschichteLesen, type Gespeichert } from '../logic/schreiben/geschichte';
import { lesen, loeschen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-geschichte';

export function geschichteLaden(figuren: readonly string[]): Gespeichert {
  try {
    const text = lesen(SCHLUESSEL);
    return geschichteLesen(text ? JSON.parse(text) : undefined, figuren);
  } catch {
    return { figuren: [], eintraege: [] };
  }
}

/** Deletes the stored story. */
export const geschichteVergessen = (): boolean => loeschen(SCHLUESSEL);

/** Saves the story; false if this browser keeps nothing (the page then says so). */
export function geschichteSpeichern(stand: Gespeichert): boolean {
  if (stand.eintraege.length === 0 && stand.figuren.length === 0) return loeschen(SCHLUESSEL);
  return schreiben(SCHLUESSEL, JSON.stringify(stand));
}
