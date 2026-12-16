import type { CSSProperties } from 'react';

/** The pages stand on the light sheet of the Reibräder (ReibNavi): drawn for light only. */
export const FARBE = {
  text: '#1d232a',
  leise: '#5b6672',
  deutsch: '#2f6aa8',
  gruen: '#1a7f37',
  gruenHell: '#e6f4ea',
  /** Soft line of decorative cards and dividers (about 1.45:1: not enough to mark a field or a drop target). */
  rand: '#d0d7de',
  /** Border of fields, chips, choice cards and drop targets: at least 3:1 on white, the sheet and the light green (WCAG 1.4.11). */
  feld: '#818b98',
  flaeche: '#f6f8fa',
  fehler: '#b42318',
  fehlerHell: '#fdecea',
} as const;

/**
 * Every button carries a 2px transparent border: invisible on the light sheet, but in `forced-colors: active`
 * (Windows high contrast) the browser paints it in ButtonText, so a button keeps its boundary there. Its padding
 * is 2px smaller than the look it replaces, so the size does not change.
 */
export const RAND_KNOPF = 2;

export const knopf: CSSProperties = {
  border: `${RAND_KNOPF}px solid transparent`,
  borderRadius: 14,
  padding: '12px 18px',
  fontSize: 20,
  fontWeight: 700,
  background: FARBE.flaeche,
  color: FARBE.text,
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation',
};

/** Smallest height of anything a child taps (iPad): 44 px. */
export const ZIEL = 44;

/** Compact button (secondary actions); still ZIEL high. */
export const klein: CSSProperties = { ...knopf, padding: '6px 12px', fontSize: 17, minHeight: ZIEL, minWidth: ZIEL };

/** The small „Namen ändern“ / level buttons in the header of a round. */
export const kopfknopf: CSSProperties = { ...knopf, padding: '4px 10px', fontSize: 15, minHeight: ZIEL, minWidth: ZIEL };

export const hauptknopf: CSSProperties = { ...knopf, background: FARBE.gruen, color: '#fff' };

/**
 * A child's name (up to 20 wide letters) must never push a line off a narrow screen (iPad Slide Over, about
 * 320 px; WCAG 1.4.10): it may break anywhere, and what carries it never grows past its parent.
 */
export const NAME_UMBRUCH: CSSProperties = { overflowWrap: 'anywhere', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' };

/**
 * A <select> whose options hold names: never wider than its parent, and its widest option stays inside its box.
 * WebKit (Safari) counts the text of a narrowed select into the scroll width of every ancestor, so the page could
 * be panned sideways although the box fits; overflow: hidden does not stop that there, paint containment does
 * (Safari 15.4). The open list is the system's and stays whole.
 */
export const AUSWAHL: CSSProperties = { maxWidth: '100%', minWidth: 0, boxSizing: 'border-box', contain: 'paint' };

/** Smallest size of the German gloss under an English word (px): upright and 17 px, the only reading help on a card. */
export const GLOSSE = 17;

/** Visually hidden but read by screen readers (headings for the heading rotor). */
export const NUR_VORLESEN: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/**
 * The chosen level: green, and underlined. The underline is the mark that does not depend on colour — in
 * `forced-colors: active` the green is replaced, the underline stays.
 */
export const LEVEL_GEWAEHLT = {
  background: FARBE.gruen,
  color: '#fff',
  textDecoration: 'underline',
  textDecorationThickness: 3,
  textUnderlineOffset: 4,
} as const;
