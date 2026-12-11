const NBSP = String.fromCharCode(0xa0);

/**
 * A live region is announced when its text changes. A message that repeats word for word (the same wrong
 * answer twice, „Fertig ✓“ on an empty text twice) changes nothing in the DOM, so a screen reader stays silent
 * the second time (WCAG 4.1.3). `nr` counts the events of one message place; every odd event gets one trailing
 * no-break space. It is invisible, the region stays mounted (a region inserted together with its text is often
 * not announced), and the text node really changes, which is what VoiceOver and NVDA react to.
 */
export function hoerbar(text: string, nr: number): string {
  return nr % 2 === 1 ? text + NBSP : text;
}
