/** The part of a DOM node the rule needs: whether another node lies inside it. */
export interface Bereich {
  contains(ziel: unknown): boolean;
}

/** Ways a small popup over the page (an element of the page, not a dialog) is closed from outside. */
export type AussenAnlass = 'fokus' | 'tipp' | 'escape';

/**
 * Whether an event closes an open popup: focus moved to an element outside it (Tab past its last button), a pointer
 * went down outside it (a tap next to it), or Escape was pressed while focus was outside it. Focus that goes nowhere
 * (`relatedTarget` null: Safari's tap on a non-focusable spot, or the window losing focus) does not close it; the tap
 * is caught by the pointer rule. Escape inside is the popup's own key handler (it moves focus back).
 */
export function aussenSchliesst(bereich: Bereich | null, anlass: AussenAnlass, ziel: unknown, taste?: string): boolean {
  if (!bereich || ziel === null || ziel === undefined) return false;
  if (anlass === 'escape' && taste !== 'Escape') return false;
  return !bereich.contains(ziel);
}
