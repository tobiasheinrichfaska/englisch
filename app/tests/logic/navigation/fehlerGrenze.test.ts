import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FehlerGrenze, FehlerSeite } from '../../../src/ui/FehlerGrenze';

describe('error boundary at the app root', () => {
  it('a render exception switches it to the message', () => {
    expect(FehlerGrenze.getDerivedStateFromError()).toEqual({ fehler: true });
  });

  it('the message is calm and offers „Neu laden“', () => {
    const html = renderToStaticMarkup(createElement(FehlerSeite, { onNeuLaden: () => undefined }));
    expect(html).toContain('Neu laden');
    expect(html).toContain('Namen bleiben erhalten');
  });

  it('without an error the children show', () => {
    expect(renderToStaticMarkup(createElement(FehlerGrenze, null, createElement('p', null, 'Hallo')))).toBe('<p>Hallo</p>');
  });
});
