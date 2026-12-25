import { useEffect, useRef } from 'react';
import { scrollVerhalten } from '../logic/uebungen/bewegung';

/** The last press on the page: the element it was on (null after the person began to scroll), and is it still held? */
const druck: { ziel: EventTarget | null; unten: boolean } = { ziel: null, unten: false };

/** Notes a press or the start of a scroll. A cancelled pointer is a scroll by finger. */
export function druckMerken(e: Pick<Event, 'type' | 'target'> & { isPrimary?: boolean }): void {
  if (e.isPrimary === false) return; // a second finger does not end the drag of the first
  if (e.type === 'pointerdown') druck.unten = true;
  if (e.type === 'pointerup' || e.type === 'pointercancel') druck.unten = false;
  if (e.type === 'pointercancel' || e.type === 'wheel') druck.ziel = null;
  else if (e.type !== 'pointerup') druck.ziel = e.target;
}
/** Once at the start of the app. `click` too: VoiceOver and voice control may press without a pointer. */
export function druckBeobachten(): void {
  for (const art of ['pointerdown', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'click']) {
    window.addEventListener(art, druckMerken, { capture: true, passive: true });
  }
}

/**
 * Brings a new message into sight when it is written outside the visible part of the page (regression: a clip that failed
 * said so below a long card, a refused name above the list — the child saw nothing). `nr` counts the messages of the
 * place (see `hoerbar`), so the same words a second time count too; a message that goes, or is there at the mount, does
 * not scroll. Only when the message answers the last press: that press was in the block the message stands in (its
 * parent), no finger is down (a coin being dragged) and the person has not scrolled since — a clip can fail 4 s after
 * its tap. Never the focus.
 */
export function useInSicht<T extends HTMLElement>(nr: number, da: boolean) {
  const ref = useRef<T>(null);
  const gesehen = useRef(nr);
  useEffect(() => {
    if (!da || gesehen.current === nr) return;
    gesehen.current = nr;
    if (druck.unten || !druck.ziel || !ref.current?.parentElement?.contains(druck.ziel as Node)) return;
    const wenigBewegung = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    ref.current.scrollIntoView?.({ block: 'nearest', behavior: scrollVerhalten(wenigBewegung) });
  }, [nr, da]);
  return ref;
}
