import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meldungSpeichern } from '../../src/io/meldungen';
import { MeldungenSeite } from '../../src/ui/meldungen/MeldungenSeite';
import { Rahmen } from '../../src/ui/navigation/Rahmen';
import { Ansage } from '../../src/ui/Ansage';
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

// A region that appears together with its message: Ansage keeps it in the page, empty and out of the flow.
describe('always-mounted live regions (Ansage)', () => {
  it('is a live region with no room and no text before its text arrives, even when mounted with a text', () => {
    const html = renderToStaticMarkup(createElement(Ansage, { rolle: 'alert', style: { margin: 0, fontSize: 17 } }, 'Hallo'));
    expect(html).toMatch(/^<p role="alert" style="position:absolute;width:1px;height:1px;[^"]*"><\/p>$/);
    expect(html).not.toContain('font-size');
  });
  it('the empty StatusZeile is out of the flow (no flex gap while there is nothing to say)', () => {
    expect(renderToStaticMarkup(createElement(StatusZeile, { text: '' }))).toContain('position:absolute');
  });
  /** The message is the content of an `<Ansage>` (not of a role element mounted only together with it). */
  const inAnsage = (quelle: string, text: string, vorkommen = 1) => {
    // every place of the text in the file (a message shown in several branches is in a region in each)
    const stellen = [...quelle.matchAll(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))].map((m) => m.index);
    expect(stellen.length, text).toBe(vorkommen);
    return stellen.every((stelle) => {
      const auf = quelle.lastIndexOf('<Ansage', stelle);
      return auf > -1 && !quelle.slice(auf, stelle).includes('</Ansage>') && !quelle.slice(auf, stelle).includes('role=');
    });
  };
  it.each([
    ['stunde/GemeinsameRunde.tsx', 'Getrennt: ${'],
    ['netz/NetzSeite.tsx', 'Verbunden mit ${v.name} ✓'],
    ['netz/NetzSeite.tsx', 'Kamera wird gestartet'],
    ['netz/NetzSeite.tsx', "'Verbinde …'"],
    ['netz/NetzSeite.tsx', 'Der Ton läuft in Schleife'],
    ['netz/NetzSeite.tsx', 'Noch kein Ton: Er startet'],
    ['netz/NetzSeite.tsx', '!schonDabei && stunde.meldung'],
    ['netz/NetzSeite.tsx', 'Antwort wird vorbereitet'],
    ['netz/NetzSeite.tsx', "getrennt && wieder.verbindet ? 'Verbinde wieder"],
    ['stunde/WiederBeitreten.tsx', "'Verbinde wieder mit dem Lehrergerät …'"],
    ['stunde/WiederBeitreten.tsx', '[meldung, wieder.hinweis]'],
    ['uebungen/WortRunde.tsx', 'Richtig! 🎉'],
    ['uebungen/WortRunde.tsx', "hoerbar('Nicht ganz."],
    ['uebungen/WortRunde.tsx', 'hoerbar(meldung, meldungNr)'],
    ['uebungen/MuenzRunde.tsx', 'Richtig! 🎉'],
    ['uebungen/MuenzRunde.tsx', 'hoerbar(hinweis, hinweisNr)'],
    ['uebungen/MuenzRunde.tsx', 'hoerbar(meldung, meldungNr)'],
    ['uebungen/WahlKarte.tsx', 'Alle sprechen den Satz jetzt zusammen nach!'],
    ['uebungen/Runde.tsx', 'hoerbar(meldung, meldungNr)'],
    ['uebungen/Teilnehmer.tsx', 'hoerbar(fehler, fehlerNr)'],
    ['stunde/Fuss.tsx', 'Das Lehrergerät hat nicht geantwortet'],
    ['stunde/Fuss.tsx', 'hoerbar(meldung, meldungNr)'],
    ['stunde/GemeinsameRunde.tsx', 'hoerbar(meldung, meldungNr)', 2],
    ['netz/NetzSeite.tsx', 'für den Ton zu lang'],
    ['netz/NetzSeite.tsx', '{hinweis}'],
    ['netz/NetzSeite.tsx', '${wieder.hinweis'],
    ['netz/NetzSeite.tsx', '{fehler}'],
    ['schreiben/SchreibRunde.tsx', 'hoerbar(fehler, fehlerNr)'],
    ['schreiben/SchreibRunde.tsx', 'nicht gespeichert.'],
  ] as [string, string, number?][])('%s: „%s“ is said in an always-mounted region', (datei, text, vorkommen) => {
    expect(inAnsage(readFileSync(`src/ui/${datei}`, 'utf8'), text, vorkommen)).toBe(true);
  });
  it('the lesson message of the device list has an always-mounted region, said once under „Weitere Aufgabe“', () => {
    const quelle = readFileSync('src/ui/stunde/GeraeteUndKinder.tsx', 'utf8');
    expect(quelle.match(/<Ansage rolle="alert"[^>]*>\s*\{meldung \? hoerbar\(meldung, meldungNr\) : null\}/g)).toHaveLength(2);
    expect(quelle).not.toContain('role="alert"');
    // the round's own region (Fuss or end page) says it there; the list only shows it
    expect(readFileSync('src/ui/stunde/WeitereAufgabe.tsx', 'utf8')).toMatch(/<GeraeteUndKinder [^>]*ansagen=\{false\}/);
  });
});
