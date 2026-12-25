import type { FussKnopf, FussLage, Tipp } from '../../logic/fokus/tipp';

/** How long „Vorgelesen ✓“ waits for the teacher's device before it says so (instead of seeming to hang). */
export const ANTWORT_MS = 4000;

/**
 * Which button of the bottom bar was tapped last. The next card re-mounts the bar's contents (their key holds the card), and
 * „Vorgelesen ✓“ and „Ich lese!“ disappear: the focus would fall to the page. The bar puts it on the same-named
 * button of the new state, else on a neighbour, else on itself — but only when it really got lost, and only for
 * a tap of this device. A change made by another device never puts the focus on a button: lost with the old card, it
 * goes to the bar itself (ui/fokusRettung.ts), where the next Enter does nothing.
 */
let zuletztGetippt: Tipp | undefined;

export const tippMerken = (knopf: FussKnopf, vorher: FussLage) => {
  zuletztGetippt = { knopf, bis: Date.now() + 2 * ANTWORT_MS, vorher };
};
/** The tap's request was refused: a later change is none of this device's doing. */
export const tippVergessen = () => {
  zuletztGetippt = undefined;
};
export const tippHolen = (): Tipp | undefined => zuletztGetippt;

/** True when this device's own „Weiter ▶“ or „◀ Zurück“ on card `vorher` turned it. Asks only: the bar still needs the tap. */
export const schrittDurchMeinenTipp = (vorher: number): boolean => {
  const t = zuletztGetippt;
  return !!t && (t.knopf === 'weiter' || t.knopf === 'zurueck') && t.bis >= Date.now() && t.vorher.karte === vorher;
};

/**
 * True once, when the round has just ended through this device's own tap on „Fertig ✓“ (a fresh tap on „Weiter ▶“
 * from the last card). The bar is gone by then, so the end page asks; a finish made by another device is none
 * of this device's doing and never takes the focus.
 */
export function endeDurchMeinenTipp(letzteKarte: number): boolean {
  const tipp = zuletztGetippt;
  const meins = !!tipp && tipp.knopf === 'weiter' && tipp.bis >= Date.now() && tipp.vorher.karte === letzteKarte;
  if (meins) zuletztGetippt = undefined;
  return meins;
}
