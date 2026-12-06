import { useEffect, useRef } from 'react';

/**
 * Focus for a heading that replaces the button just pressed (end page of a round): the button is gone
 * with its page, so without this the focus falls back to the page. Give the returned ref to the heading
 * (tabIndex -1).
 */
export function useFokusBei<T extends HTMLElement>(aktiv: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (aktiv) ref.current?.focus({ preventScroll: true });
  }, [aktiv]);
  return ref;
}
