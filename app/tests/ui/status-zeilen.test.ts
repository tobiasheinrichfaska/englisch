import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusZeile, Textfeld } from '../../src/ui/netz/NetzSeite';

// WCAG 4.1.3: a live region must already be in the page when its text arrives.
describe('status lines on the network page', () => {
  it('StatusZeile is a live region even while empty', () => {
    expect(renderToStaticMarkup(createElement(StatusZeile, { text: '' }))).toMatch(/<p role="status"[^>]*><\/p>/);
  });
  it('the „Kopieren“ button has an always-mounted live region for its result', () => {
    const html = renderToStaticMarkup(createElement(Textfeld, { wert: 'x', testid: 't', name: 'n' }));
    expect(html).toContain('role="status"');
    expect(html.indexOf('Kopieren</button>')).toBeLessThan(html.indexOf('role="status"'));
  });
});
