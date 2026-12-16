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

/**
 * A new step brings a new card: the scroll container of the page (the page's own `data-seitenscroll` area, or the
 * full-page `main` of a shared round) goes back to the top, so the first rows of the card are not left above the
 * visible area. Give the returned ref to the root of the round. Only the scroll position is touched, never the focus.
 */
export function useNachObenBei<T extends HTMLElement>(schritt: unknown, aus = false) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (aus) return;
    const behaelter = ref.current?.closest<HTMLElement>('[data-seitenscroll]') ?? ref.current?.closest<HTMLElement>('main');
    if (behaelter) behaelter.scrollTop = 0;
  }, [schritt, aus]);
  return ref;
}
