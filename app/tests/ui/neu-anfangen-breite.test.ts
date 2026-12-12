import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The question „Neu anfangen?“ opens below the „Level N“ button at the page's 12 px edge. With a fixed 280 px width
// plus 16 px padding and a 2 px border (content-box) it was 316 px wide and stuck out at 320 px (Slide Over): the page
// scroller could be panned sideways and the box was cut (WCAG 1.4.10). The real layout is checked in the browser
// (pruefen.mjs, „Neu anfangen?“ bei 320 px); this keeps the style from losing border-box and the screen bound.
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  // Render the question open: the first useState of the component is `offenBei`, the step it is open for (1 below).
  let erster = true;
  return {
    ...echt,
    useState: <T,>(start: T) => {
      if (erster) {
        erster = false;
        return echt.useState(1 as T);
      }
      return echt.useState(start);
    },
  };
});

describe('„Neu anfangen?“ at 320 px', () => {
  it('the open question counts border and padding into its width and never grows past the screen', async () => {
    const { NeuAnfangen } = await import('../../src/ui/uebungen/NeuAnfangen');
    const html = renderToStaticMarkup(createElement(NeuAnfangen, { levelNr: 2, index: 1, onNeu: () => undefined }));
    const stil = /<div role="group" aria-label="Neu anfangen\?" style="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(stil).toContain('position:absolute');
    expect(stil).toContain('box-sizing:border-box');
    expect(stil).toMatch(/width:min\(280px, ?calc\(100vw - 24px\)\)/);
  });
});
