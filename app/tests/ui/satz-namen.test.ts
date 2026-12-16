import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import type { Token } from '../../src/logic/uebungen/typen';
import { Satz } from '../../src/ui/uebungen/Satz';

// Every row of every step of every level of every exercise, as the data holds it.
function zeilen(x: unknown, aus: (readonly Token[])[] = []): (readonly Token[])[] {
  if (Array.isArray(x)) x.forEach((e) => zeilen(e, aus));
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (Array.isArray(o.tokens) && o.tokens.every((t) => t && typeof t === 'object' && 'en' in t)) aus.push(o.tokens as Token[]);
    Object.values(o).forEach((v) => zeilen(v, aus));
  }
  return aus;
}

// The names of the buttons of one rendered row, word buttons and „Deutsch?“ helpers alike (aria-labelledby resolved
// as a browser does: a button named by itself takes its visible text, hidden spans their text).
function namen(tokens: readonly Token[], zustand: (t: number) => { enVerdeckt: boolean; deVerdeckt: boolean }): string[] {
  const html = renderToStaticMarkup(createElement(Satz, { tokens, zustand, onWort: () => undefined, onAufdecken: () => undefined }));
  const nurText = (h: string) => h.replace(/<[^>]*>/g, '');
  const text = (id: string): string => {
    const m = new RegExp(`<(span)[^>]*id="${id}"[^>]*>(.*?)</\\1>`).exec(html);
    return nurText((m?.[2] ?? '').replace(/<span[^>]*hidden[^>]*>.*?<\/span>/g, ''));
  };
  return [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map((m) => {
    const bez = /aria-labelledby="([^"]*)"/.exec(m[1] ?? '')?.[1];
    if (bez) return bez.split(' ').map(text).join(' ').trim();
    return /aria-label="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? nurText(m[2] ?? '');
  });
}

describe('Satz: accessible names inside one row', () => {
  const alle = zeilen(roh);
  const szenarien: [string, (t: Token) => { enVerdeckt: boolean; deVerdeckt: boolean }][] = [
    ['as the data hides them', (t) => ({ enVerdeckt: t.verdeckt === 'en' || t.verdeckt === 'beide', deVerdeckt: t.verdeckt === 'de' })],
    ['all English covered, German shown', () => ({ enVerdeckt: true, deVerdeckt: false })],
    ['all covered, German hidden too', () => ({ enVerdeckt: true, deVerdeckt: true })],
    ['nothing covered', () => ({ enVerdeckt: false, deVerdeckt: false })],
  ];
  it('finds many rows', () => expect(alle.length).toBeGreaterThan(500));
  for (const [titel, f] of szenarien) {
    it(`no two buttons of a row share a name (${titel})`, () => {
      const fehler: string[] = [];
      for (const tokens of alle) {
        const n = namen(tokens, (t) => f(tokens[t] as Token));
        const doppelt = n.filter((x, i) => n.indexOf(x) !== i);
        if (doppelt.length) fehler.push(`${tokens.map((t) => t.en).join(' ')}: ${[...new Set(doppelt)].join(' | ')}`);
      }
      expect(fehler.slice(0, 10)).toEqual([]);
    });
  }
  it('a „Deutsch?“ button is named after its word and keeps its visible text in the name', () => {
    const tokens: Token[] = [
      { en: 'cat', de: 'Katze', verdeckt: 'de' },
      { en: 'dog', de: 'Hund', verdeckt: 'de' },
    ];
    expect(namen(tokens, () => ({ enVerdeckt: false, deVerdeckt: true }))).toEqual([
      'cat', 'Deutsch? zu cat aufdecken', 'dog', 'Deutsch? zu dog aufdecken',
    ]);
  });
});
