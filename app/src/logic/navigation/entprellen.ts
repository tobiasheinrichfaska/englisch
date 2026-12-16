/**
 * A double tap on „Weiter“ would skip a step: the first tap shows the new step, whose own „Weiter“ sits where
 * the old one was and is already enabled, so the second tap advances again. A change of the step is therefore
 * refused while the previous one is younger than this (ms). Real taps, one per card, are never that close.
 */
export const SCHRITT_SPERRE_MS = 350;

/**
 * May the step change now? `letzte` = time of the last change (null: none yet), `jetzt` = time of the input asking
 * for this one, both from the same clock. An input from just before the last change counts as close too: it was
 * queued while that change was being drawn (a second tap waiting behind the first). A clock that went far backwards
 * must not block for good.
 */
export function schrittErlaubt(letzte: number | null, jetzt: number, sperre = SCHRITT_SPERRE_MS): boolean {
  if (letzte === null) return true;
  return Math.abs(jetzt - letzte) >= sperre;
}

/** How far back an input's own time may lie and still be trusted (ms); older or odd values fall back to now. */
export const EINGABE_SPANNE_MS = 10_000;

/**
 * The time of the input that asks for a step change: the event's own time (`Event.timeStamp`, when the tap or key
 * happened, on the clock of `performance.now()`) when it is plausible, else `jetzt` (`performance.now()` in the
 * handler). The handler time alone is not enough: when the first tap's step takes long to draw (a slow device, a
 * cold page), the second tap of a double tap waits in the queue and reaches its handler more than the window later,
 * although the finger touched within it — the guard then let it skip a step. A browser that gives `timeStamp` on
 * another clock (epoch ms) or none falls back to `jetzt`.
 */
export function eingabeZeit(jetzt: number, ereignis: number | undefined, spanne = EINGABE_SPANNE_MS): number {
  if (ereignis === undefined || !Number.isFinite(ereignis) || ereignis <= 0) return jetzt;
  if (ereignis > jetzt || jetzt - ereignis > spanne) return jetzt;
  return ereignis;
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
