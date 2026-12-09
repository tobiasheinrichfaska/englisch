import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/io/meldungen', () => ({
  meldungenLaden: () => [{ text: 'hot dog', datei: 'x.mp3', wo: 'Rechnen', von: 'dieses Gerät', zeit: 0, anzahl: 1 }],
  beiMeldungen: () => () => undefined,
  meldungenLeeren: () => undefined,
}));

describe('Gemeldete Aussprachen page', () => {
  it('marks the reported English text lang="en" (WCAG 3.1.2)', async () => {
    const { MeldungenSeite } = await import('../../src/ui/meldungen/MeldungenSeite');
    const html = renderToStaticMarkup(createElement(MeldungenSeite, { onZurueck: () => undefined }));
    expect(html).toMatch(/<span lang="en">hot dog<\/span>/);
  });
});
