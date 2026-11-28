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

export const hauptknopf: CSSProperties = { ...knopf, background: FARBE.gruen, color: '#fff' };
