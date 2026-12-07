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

/** The time of the last step change; shared by the rounds of one exercise, so it survives a remount of the round. */
export interface Stempel {
  letzte: number | null;
}

/**
 * Asks for a step change at `jetzt` and stamps it when it is granted. `pruefen` false: wanted at any time (a jump
 * back to a start page), but still stamped, so a second tap landing on the new page's button is refused.
 */
export function schrittVersuch(stempel: Stempel, pruefen: boolean, jetzt: number, sperre = SCHRITT_SPERRE_MS): boolean {
  if (pruefen && !schrittErlaubt(stempel.letzte, jetzt, sperre)) return false;
  stempel.letzte = jetzt;
  return true;
}

/**
 * Is this key press the auto-repeat of a held Enter or Space? A button reacts to Enter on every repeat (a click per
 * repeat, and the click has no `repeat` flag), so the rounds drop those key presses on their buttons: a held key
 * then moves exactly one step, with the first press.
 */
export function wiederholteTaste(e: { repeat: boolean; key: string }): boolean {
  return e.repeat && (e.key === 'Enter' || e.key === ' ');
}
