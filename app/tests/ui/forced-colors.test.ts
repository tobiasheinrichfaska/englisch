import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LevelWahl } from '../../src/ui/uebungen/LevelWahl';
import { RAND_KNOPF, hauptknopf, klein, knopf, kopfknopf } from '../../src/ui/uebungen/stil';

// In `forced-colors: active` backgrounds are replaced; a button with `border: none` then has no boundary and the
// chosen level (green only) is not marked. A transparent border becomes ButtonText there; an underline survives.
describe('forced colors', () => {
  it('every button style keeps a transparent border the browser can paint', () => {
    for (const s of [knopf, hauptknopf, klein, kopfknopf]) {
      expect(s.border).toBe(`${RAND_KNOPF}px solid transparent`);
    }
  });

  it('the border does not grow the main button: padding gives back what the border takes', () => {
    expect(knopf.padding).toBe(`${14 - RAND_KNOPF}px ${20 - RAND_KNOPF}px`);
  });

  it('the chosen level is underlined, the others are not', () => {
    const html = renderToStaticMarkup(createElement(LevelWahl, { namen: ['A', 'B', 'C'] as never, nr: 1, onLevel: () => undefined }));
    const knoepfe = [...html.matchAll(/<button([^>]*)>/g)].map((m) => m[1] ?? '');
    expect(knoepfe).toHaveLength(3);
    const unterstrichen = knoepfe.map((k) => /text-decoration:underline/.test(k));
    expect(unterstrichen).toEqual([false, true, false]);
    expect(knoepfe[1]).toContain('aria-pressed="true"');
  });
});
