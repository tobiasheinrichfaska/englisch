import { describe, expect, it } from 'vitest';
import { BEREICHE, DURCHSICHT, feldfarbe, flaechen } from '../../../src/ui/navigation/farben';
import { kontrast } from '../uebungen/kontrast.test';

/** The colour the eye sees: `fill` at `alpha` over `grund` (both #rrggbb). */
function ueberlagert(fill: string, grund: string, alpha: number): string {
  const teil = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(alpha * teil(fill, i) + (1 - alpha) * teil(grund, i)).toString(16).padStart(2, '0')).join('')}`;
}

describe('white wheel labels', () => {
  it('the rendered opacity is the one that is pinned here', () => {
    expect(DURCHSICHT).toBe(0.84);
  });

  for (const dunkel of [false, true]) {
    const grund = flaechen(dunkel).grund;
    it(`every area colour and sub-field shade keeps 4.5:1 with white text (${dunkel ? 'dark' : 'light'})`, () => {
      expect(BEREICHE).toHaveLength(9);
      for (const farbe of BEREICHE) {
        for (const index of [0, 1, 2]) {
          const feld = feldfarbe(farbe, index);
          expect(kontrast('#ffffff', ueberlagert(feld, grund, DURCHSICHT)), `${feld} (${farbe}, ${index})`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  it('neighbouring areas on the wheel still differ', () => {
    BEREICHE.forEach((farbe, i) => expect(farbe).not.toBe(BEREICHE[(i + 1) % BEREICHE.length]));
    expect(new Set(BEREICHE).size).toBe(BEREICHE.length);
  });
});
