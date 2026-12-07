/**
 * A double tap on „Weiter“ would skip a step: the first tap shows the new step, whose own „Weiter“ sits where
 * the old one was and is already enabled, so the second tap advances again. A change of the step is therefore
 * refused while the previous one is younger than this (ms). Real taps, one per card, are never that close.
 */
export const SCHRITT_SPERRE_MS = 350;

/** May the step change now? `letzte` = time of the last change (null: none yet), both from the same clock. */
export function schrittErlaubt(letzte: number | null, jetzt: number, sperre = SCHRITT_SPERRE_MS): boolean {
  if (letzte === null) return true;
  // A clock that went backwards must not block for good.
  if (jetzt < letzte) return true;
  return jetzt - letzte >= sperre;
}
