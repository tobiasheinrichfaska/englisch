// Views opened inside a page of the wheel (a detail view opened from a list): the system's
// back gesture closes the innermost of them first — the same as its own „Zurück“ — and the page
// only when none is open. The page's one history entry stays meanwhile.
import { useEffect, useRef } from 'react';

const offene: Array<{ zurueck: () => void }> = [];

/** Marks a view as open; the returned function takes it off again. */
export function ebeneAnmelden(zurueck: () => void): () => void {
  const ebene = { zurueck };
  offene.push(ebene);
  return () => {
    const i = offene.indexOf(ebene);
    if (i >= 0) offene.splice(i, 1);
  };
}

/** Closes the view opened last; false when no view inside the page is open. */
export function innereEbeneSchliessen(): boolean {
  const oberste = offene.at(-1);
  if (!oberste) return false;
  oberste.zurueck();
  return true;
}

/** While `offen`, the system's back gesture calls `zurueck`. */
export function useInnereEbene(offen: boolean, zurueck: () => void): void {
  const aktuell = useRef(zurueck);
  useEffect(() => {
    aktuell.current = zurueck;
  });
  useEffect(() => (offen ? ebeneAnmelden(() => aktuell.current()) : undefined), [offen]);
}
