// What the host needs of the exercise data in a shared round: the level that runs (cards or a story —
// writing cannot run on several devices) and its steps with the choices made so far (`Ablauf`). Every
// device builds the same steps from the same data, seed and choices (runde.ts `rundenSchritte`).
import { uebungMitId } from '../uebungen/menue';
import { rundenSchritte } from '../uebungen/runde';
import type { AppDaten, RundenLevel } from '../uebungen/typen';
import type { Ablauf, SchrittArt } from './stunde';

export function rundenLevel(daten: AppDaten, uebungId: string, level: number): RundenLevel | undefined {
  const l = uebungMitId(daten, uebungId)?.level[level];
  return l && l.art !== 'schreiben' && l.art !== 'muenzen' && l.art !== 'begriffe' ? l : undefined;
}

export function ablaufAus(daten: AppDaten): Ablauf {
  return (uebungId, level, seed, wahlen) => {
    const l = rundenLevel(daten, uebungId, level);
    if (!l) return undefined;
    return rundenSchritte(l, seed, wahlen).map(
      (s): SchrittArt =>
        s.art === 'karte'
          ? { art: 'karte' }
          : { art: 'wahl', optionen: s.wahl.optionen.length, ...(s.gewaehlt !== undefined ? { gewaehlt: s.gewaehlt } : {}) },
    );
  };
}

/** „Erst zuhören“ is preset for levels that are read („liest“); the host can switch it either way. */
export function zuhoerenVoreingestellt(level: RundenLevel): boolean {
  return level.verb === 'liest';
}
