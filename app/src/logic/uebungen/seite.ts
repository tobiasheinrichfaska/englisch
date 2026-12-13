// What an exercise page shows: „Wer macht mit?“ and the round. A round once begun stays alive while the
// names are changed (only hidden), so the card, the choices, what is uncovered and a half typed line stay.

export interface SeitenStand {
  /** „Wer macht mit?“ is open until „Los geht's“. */
  readonly aendert: boolean;
  /** There has been a round on this page. */
  readonly begonnen: boolean;
  /** The list was empty when last looked at: only a change from some names to none counts as emptied. */
  readonly leer: boolean;
}

export function seiteStart(anzahlNamen: number): SeitenStand {
  return { aendert: anzahlNamen === 0, begonnen: anzahlNamen > 0, leer: anzahlNamen === 0 };
}

export function namenAendern(stand: SeitenStand): SeitenStand {
  return { ...stand, aendert: true };
}

export function losGehts(stand: SeitenStand): SeitenStand {
  return { ...stand, aendert: false, begonnen: true };
}

/**
 * A list emptied from outside (the teacher took the children off this iPad) leads to „Wer macht mit?“ for
 * good, so the first name typed does not jump straight back into the round. A list that stays empty is no
 * such change: in a lesson the name typed with „Los geht's“ is only asked for, and the round shows when it
 * arrives (regression: a second tap was needed).
 */
export function namenGeaendert(stand: SeitenStand, anzahlNamen: number): SeitenStand {
  const leer = anzahlNamen === 0;
  if (leer === stand.leer) return stand;
  return leer && !stand.aendert ? { ...stand, aendert: true, leer } : { ...stand, leer };
}

/** `runde`: the round exists — hidden while `namen` shows. */
export function seitenAnsicht(stand: SeitenStand, anzahlNamen: number): { readonly namen: boolean; readonly runde: boolean } {
  return { namen: stand.aendert || anzahlNamen === 0, runde: stand.begonnen };
}

/**
 * Whether a tap on the „Level“ button in a round needs a question first: only when a step beyond the first
 * was reached (or the child already did something on the first one). On the first step nothing is lost.
 */
export function neuAnfangenFragen(index: number, beruehrt = false): boolean {
  return index > 0 || (index === 0 && beruehrt);
}
