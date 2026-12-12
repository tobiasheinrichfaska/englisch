import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Erzaehlung } from '../../src/ui/schreiben/SchreibRunde';

// A long unbroken word typed into the story has no break opportunity; on a 320 px screen every paragraph of the
// story must break anywhere and stay inside its parent (WCAG 1.4.10). The real layout is checked in the browser
// (pruefen.mjs, „Schreiben: langes Wort“); this keeps both paragraph kinds from losing the style.
describe('long words in the story', () => {
  it('the narration and the speech bubble both break anywhere', () => {
    const wort = 'Supercalifragilisticexpialidocious'.repeat(2);
    const html = renderToStaticMarkup(
      createElement(Erzaehlung, {
        eintraege: [
          { art: 'beschreibung', von: 'Max', text: wort },
          { art: 'rede', von: 'Max', figur: 'Rex', text: wort },
        ],
        figuren: [{ name: 'Rex', bild: '🐶' }],
      } as never),
    );
    const absaetze = [...html.matchAll(/<p [^>]*style="([^"]*)"/g)].map((m) => m[1] ?? '');
    expect(absaetze).toHaveLength(2);
    for (const stil of absaetze) {
      expect(stil).toContain('overflow-wrap:anywhere');
      expect(stil).toContain('max-width:100%');
    }
  });
});
