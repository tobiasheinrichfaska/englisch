// The level each exercise was last played at on this device (localStorage), so a group continues where it
// stopped. Nothing leaves the device; without storage (private mode, blocked site data, full) the levels live as
// long as the page (a copy here, read first), after a reload every exercise starts at level 1.
import { levelLesen, levelMerken } from '../logic/uebungen/runde';
import { jsonLesen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-level';
/** The levels while this browser refused to keep them; undefined while the storage holds them. */
let imSpeicher: Record<string, number> | undefined;

function gespeichert(): unknown {
  return imSpeicher ?? jsonLesen(SCHLUESSEL);
}

export function levelLaden(uebungId: string, anzahl: number): number {
  return levelLesen(gespeichert(), uebungId, anzahl);
}

export function levelSpeichern(uebungId: string, nr: number): void {
  const neu = levelMerken(gespeichert(), uebungId, nr);
  imSpeicher = schreiben(SCHLUESSEL, JSON.stringify(neu)) ? undefined : neu;
}
