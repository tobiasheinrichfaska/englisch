import { describe, expect, it } from 'vitest';
import { FARBE, GLOSSE } from '../../../src/ui/uebungen/stil';

/** WCAG 2.x relative luminance and contrast ratio of two #rrggbb colours. */
function leuchtdichte(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function kontrast(a: string, b: string): number {
  const [x, y] = [leuchtdichte(a), leuchtdichte(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const GRUND = { weiss: '#ffffff', flaeche: FARBE.flaeche, gruenHell: FARBE.gruenHell } as const;

describe('Kontrast', () => {
  it('Felder, Chips und Ablageflächen heben sich mit mindestens 3:1 ab (WCAG 1.4.11)', () => {
    for (const [name, grund] of Object.entries(GRUND)) {
      expect(kontrast(FARBE.feld, grund), `feld auf ${name}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('der weiche Rand bleibt dem Schmuck vorbehalten (unter 3:1)', () => {
    expect(kontrast(FARBE.rand, '#ffffff')).toBeLessThan(3);
  });

  it('Textfarben haben mindestens 4,5:1 auf den Flächen, auf denen sie stehen', () => {
    // Exceptions: `gruen` on `gruenHell` is 4.47:1; it only stands there in the 24 px bold „Jetzt …“ pill (large text, 3:1 is enough).
    const text = ['text', 'leise', 'deutsch', 'fehler'] as const;
    for (const farbe of text) {
      for (const [name, grund] of Object.entries(GRUND)) {
        expect(kontrast(FARBE[farbe], grund), `${farbe} auf ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(kontrast(FARBE[farbe], FARBE.fehlerHell), `${farbe} auf fehlerHell`).toBeGreaterThanOrEqual(4.5);
    }
    expect(kontrast(FARBE.gruen, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(FARBE.gruen, FARBE.flaeche)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast('#ffffff', FARBE.gruen)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(FARBE.gruen, FARBE.gruenHell)).toBeGreaterThanOrEqual(3);
  });

  it('die deutsche Glosse ist mindestens 17 px groß', () => {
    expect(GLOSSE).toBeGreaterThanOrEqual(17);
  });
});
