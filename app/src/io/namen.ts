// The participants' names on this device, kept in the browser (localStorage) so they are not typed
// again for every exercise. Nothing leaves the device. Storage can be off (private mode, blocked site data, full):
// then the names live as long as the page is open (a copy here, read first: joining a lesson sends it on).
import { namenLesen } from '../logic/uebungen/runde';
import { geschichteSchreiber, geschichteVergessen } from './geschichte';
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
  // The story is written with the children's names: with the last name gone, it goes too („Wer macht mit?“ asks first).
  if (namen.length === 0) {
    imSpeicher = undefined;
    geschichteVergessen();
    return loeschen(SCHLUESSEL);
  }
  // A story still waiting (namenVomLehrergeraet) is only for the children who wrote it.
  if (namenLaden().length === 0 && !geschichteSchreiber().some((s) => namen.includes(s))) geschichteVergessen();
  const ok = schreiben(SCHLUESSEL, JSON.stringify(namen));
  imSpeicher = ok ? undefined : [...namen];
  return ok;
}

/**
 * Saves the names the teacher's device seats at this iPad. Nobody at the iPad was asked, and a child put at another
 * iPad by a slip may come back: an emptied list leaves the story waiting. It goes when the next children here wrote
 * none of it (`namenSpeichern`), and when the lesson is over for an iPad without names (`geschichteOhneKinder`).
 */
export function namenVomLehrergeraet(namen: readonly string[]): void {
  if (namen.length === 0) {
    imSpeicher = undefined;
    loeschen(SCHLUESSEL);
    return;
  }
  namenSpeichern(namen);
}

/** Outside a lesson: a story whose children are gone does not stay for the next ones. */
export function geschichteOhneKinder(): void {
  if (namenLaden().length === 0) geschichteVergessen();
}
