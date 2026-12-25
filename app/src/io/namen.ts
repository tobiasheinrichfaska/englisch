// The participants' names on this device, kept in the browser (localStorage) so they are not typed
// again for every exercise. Nothing leaves the device. Storage can be off (private mode, blocked site data, full):
// then the names live as long as the page is open (a copy here, read first: joining a lesson sends it on).
import { namenLesen } from '../logic/uebungen/runde';
import { geschichteVergessen } from './geschichte';
import { beiFremderAenderung, lesen, loeschen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-namen';
/** The names while this browser refused to keep them; undefined while the storage holds them. */
let imSpeicher: readonly string[] | undefined;

export function namenLaden(): readonly string[] {
  if (imSpeicher) return imSpeicher;
  try {
    const text = lesen(SCHLUESSEL);
    return text ? namenLesen(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

/** Called when another tab may have changed the names; returns the way to stop listening. */
export const beiFremdenNamen = (f: () => void): (() => void) => beiFremderAenderung(SCHLUESSEL, f);

/** Saves the names; false if this browser keeps nothing (the page then says so). */
export function namenSpeichern(namen: readonly string[]): boolean {
  // The story is written with the children's names: with the last name gone, it goes too.
  if (namen.length === 0) {
    imSpeicher = undefined;
    geschichteVergessen();
    return loeschen(SCHLUESSEL);
  }
  const ok = schreiben(SCHLUESSEL, JSON.stringify(namen));
  imSpeicher = ok ? undefined : [...namen];
  return ok;
}
