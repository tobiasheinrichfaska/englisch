// The story being written, kept on this device (localStorage) so a reload or the next lesson can go on.
// Nothing leaves the device; „Neue Geschichte“ deletes it. Storage can be off (private mode, blocked site data, full):
// then the story lives as long as the page, like the names (a level tap or leaving the exercise must not lose it).
import { geschichteLesen, schreiberLesen, type Gespeichert } from '../logic/schreiben/geschichte';
import { beiFremderAenderung, lesen, loeschen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-geschichte';
/** The story as JSON while this browser refused to keep it; undefined while the storage holds the story. */
let imSpeicher: string | undefined;

export function geschichteLaden(figuren: readonly string[]): Gespeichert {
  try {
    const text = imSpeicher ?? lesen(SCHLUESSEL);
    return geschichteLesen(text ? JSON.parse(text) : undefined, figuren);
  } catch {
    return { figuren: [], eintraege: [] };
  }
}

/** Who wrote lines of the story kept on this device; empty: there is no line that could be lost. */
export function geschichteSchreiber(): readonly string[] {
  try {
    return schreiberLesen(JSON.parse(imSpeicher ?? lesen(SCHLUESSEL) ?? 'null'));
  } catch {
    return [];
  }
}

/** True while the story lives only in this page because the browser refused to keep it (the page then says so). */
export const geschichteNurAufDerSeite = (): boolean => imSpeicher !== undefined;

/** Called when another tab may have changed the story; returns the way to stop listening. */
export const beiFremderGeschichte = (f: () => void): (() => void) => beiFremderAenderung(SCHLUESSEL, f);

/** Deletes the stored story. */
export function geschichteVergessen(): boolean {
  imSpeicher = undefined;
  return loeschen(SCHLUESSEL);
}

/** Saves the story; false if this browser keeps nothing (the page then says so). */
export function geschichteSpeichern(stand: Gespeichert): boolean {
  if (stand.eintraege.length === 0 && stand.figuren.length === 0) return geschichteVergessen();
  const text = JSON.stringify(stand);
  const ok = schreiben(SCHLUESSEL, text);
  imSpeicher = ok ? undefined : text;
  return ok;
}
