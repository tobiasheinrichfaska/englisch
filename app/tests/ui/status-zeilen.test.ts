import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meldungSpeichern } from '../../src/io/meldungen';
import { MeldungenSeite } from '../../src/ui/meldungen/MeldungenSeite';
import { Rahmen } from '../../src/ui/navigation/Rahmen';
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
  it('the „Text kopieren“ button of the reports page has an always-mounted live region for its result', () => {
    meldungSpeichern({ text: 'hello', datei: '', wo: '', von: 'dieses Gerät', zeit: 1 });
    const html = renderToStaticMarkup(createElement(MeldungenSeite, { onZurueck: () => {} }));
    expect(html).toMatch(/<p role="status"[^>]*><\/p>/);
    expect(html.indexOf('Text kopieren</button>')).toBeLessThan(html.indexOf('role="status"'));
    expect(html).not.toContain('role="alert"');
  });
  afterEach(() => vi.unstubAllGlobals());
  it('the frame has its two live regions before any message arrives', () => {
    vi.stubGlobal('window', {});
    const leer = renderToStaticMarkup(createElement(Rahmen, { weg: [], onSprung: () => {}, children: null }));
    expect(leer.match(/role="status"/g)).toHaveLength(2);
    const voll = renderToStaticMarkup(
      createElement(Rahmen, { weg: [], onSprung: () => {}, status: 'Hallo', uebung: 'Aufgabe', children: null }),
    );
    expect(voll).toMatch(/role="status"[^>]*>Hallo</);
    expect(voll).toContain('Aufgabe');
  });
});
