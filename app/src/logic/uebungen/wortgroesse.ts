/** Average glyph width of a bold (800) English word in em; system fonts measure 0.59 to 0.62, this keeps a margin. */
export const WORTBREITE_EM = 0.65;
/** Space the sheet takes left and right of its content (padding 12 px each side). */
export const RAND_PX = 24;

/** Width in px a word of `laenge` letters needs at `groesse` px (estimate). */
export function wortBreite(laenge: number, groesse: number): number {
  return laenge * groesse * WORTBREITE_EM;
}

/** Letters of the longest whitespace-separated word of `text`: a phrase wraps at its spaces, so only that word must fit. */
export function laengstesWort(text: string): number {
  return Math.max(1, ...text.split(/\s+/).map((w) => [...w].length));
}

/**
 * CSS font size of a big English word: `groesse` px, but never so big that the word (kept whole, not
 * broken) is wider than the viewport minus the sheet padding and `extraPx` (chip padding) — reflow at 320 px.
 */
export function wortSchrift(groesse: number, laenge: number, extraPx = 0): string {
  const n = Math.max(1, laenge);
  return `min(${groesse}px, calc((100vw - ${RAND_PX + extraPx}px) / ${+(n * WORTBREITE_EM).toFixed(2)}))`;
}

/** The same size in px at a given viewport width (what the CSS `min()` evaluates to). */
export function wortPx(groesse: number, laenge: number, viewportPx: number, extraPx = 0): number {
  return Math.min(groesse, (viewportPx - RAND_PX - extraPx) / (Math.max(1, laenge) * WORTBREITE_EM));
}
