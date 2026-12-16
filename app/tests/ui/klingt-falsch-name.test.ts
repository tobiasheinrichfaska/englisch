import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MeldeKnopf } from '../../src/ui/meldungen/KlingtFalsch';

// Label in Name (WCAG 2.5.3): same normalisation as nameOhneText in tests/e2e/pruefen.mjs.
const rein = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const unescape = (t: string) => t.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');

describe('„Klingt falsch?“ button', () => {
  it('has an accessible name that contains its visible text', () => {
    const html = renderToStaticMarkup(createElement(MeldeKnopf, { text: 'hot dog', onMelden: () => undefined }));
    const name = unescape(/aria-label="([^"]*)"/.exec(html)?.[1] ?? '');
    const sichtbar = unescape(/>([^<]*)<\/button>/.exec(html)?.[1] ?? '').replace(/<!-- -->/g, '');
    expect(rein(sichtbar)).toContain('klingtfalsch');
    expect(rein(name)).toContain(rein(sichtbar));
    expect(name).toContain('Aussprache von „hot dog“');
  });
});
