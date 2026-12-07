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

export const knopf: CSSProperties = {
  border: 'none',
  borderRadius: 14,
  padding: '14px 20px',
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
export const klein: CSSProperties = { ...knopf, padding: '8px 14px', fontSize: 17, minHeight: ZIEL, minWidth: ZIEL };

/** The small „Namen ändern“ / level buttons in the header of a round. */
export const kopfknopf: CSSProperties = { ...knopf, padding: '6px 12px', fontSize: 15, minHeight: ZIEL, minWidth: ZIEL };

export const hauptknopf: CSSProperties = { ...knopf, background: FARBE.gruen, color: '#fff' };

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
