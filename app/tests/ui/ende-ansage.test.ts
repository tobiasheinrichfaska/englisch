import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EndeAnsage } from '../../src/ui/stunde/GemeinsameRunde';

// WCAG 4.1.3: when another iPad ends the round, this one gets no focus move; a live region that is already
// mounted (empty) before the end must carry the announcement.
describe('end of a shared round', () => {
  it('is a live region while the round runs (empty)', () => {
    expect(renderToStaticMarkup(createElement(EndeAnsage, { fertig: false }))).toMatch(/<p role="status"[^>]*><\/p>/);
  });
  it('says „Geschafft!“ in the same region at the end', () => {
    expect(renderToStaticMarkup(createElement(EndeAnsage, { fertig: true }))).toMatch(/<p role="status"[^>]*>Geschafft!<\/p>/);
  });
});
