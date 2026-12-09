/** Attribute a page puts on its root while a page swipe would throw away what the user typed. */
export const WISCH_GESPERRT = 'data-wisch-gesperrt';

/**
 * Whether a typed draft (text not yet saved) blocks the page swipe: the swipe unmounts the exercise and its local
 * state with it. Blank text is nothing to lose. The wheel and the back button stay the ways out.
 */
export function wischGesperrt(entwurf: string): boolean {
  return entwurf.trim() !== '';
}
