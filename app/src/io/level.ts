// The level each exercise was last played at on this device (localStorage), so a group continues where it
// stopped. Nothing leaves the device; without storage every exercise starts at level 1.
import { levelLesen, levelMerken } from '../logic/uebungen/runde';
import { jsonLesen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-level';

function gespeichert(): unknown {
  return jsonLesen(SCHLUESSEL);
}

export function levelLaden(uebungId: string, anzahl: number): number {
  return levelLesen(gespeichert(), uebungId, anzahl);
}

export function levelSpeichern(uebungId: string, nr: number): void {
  // Storage off (private mode, blocked): the level lives as long as the page.
  schreiben(SCHLUESSEL, JSON.stringify(levelMerken(gespeichert(), uebungId, nr)));
}
