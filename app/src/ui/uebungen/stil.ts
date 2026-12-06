import type { CSSProperties } from 'react';

/** The pages stand on the light sheet of the Reibräder (ReibNavi): drawn for light only. */
export const FARBE = {
  text: '#1d232a',
  leise: '#5b6672',
  deutsch: '#2f6aa8',
  gruen: '#1a7f37',
  gruenHell: '#e6f4ea',
  rand: '#d0d7de',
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
