// The participants' names on this device, kept in the browser (localStorage) so they are not typed
// again for every exercise. Nothing leaves the device. Storage can be off (private mode, blocked):
// then the names live as long as the page is open.
import { namenLesen } from '../logic/uebungen/runde';
import { geschichteVergessen } from './geschichte';
import { lesen, loeschen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-namen';

export function namenLaden(): readonly string[] {
  try {
    const text = lesen(SCHLUESSEL);
    return text ? namenLesen(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

/** Saves the names; false if this browser keeps nothing (the page then says so). */
export function namenSpeichern(namen: readonly string[]): boolean {
  // The story is written with the children's names: with the last name gone, it goes too.
  if (namen.length === 0) {
    geschichteVergessen();
    return loeschen(SCHLUESSEL);
  }
  return schreiben(SCHLUESSEL, JSON.stringify(namen));
}
