import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { geschichtsSchritte } from '../../src/logic/uebungen/runde';
import { datenLesen, type GeschichtsLevel } from '../../src/logic/uebungen/typen';
import { GespraechVerlauf } from '../../src/ui/uebungen/GespraechVerlauf';

const daten = datenLesen(roh);
const gespraeche: GeschichtsLevel[] = daten.bereiche
  .flatMap((b) => b.uebungen.flatMap((u) => u.level))
  .filter((l): l is GeschichtsLevel => l.art === 'geschichte' && l.rollen !== undefined);

const fehlt = (): never => { throw new Error('no conversation'); };

function html(level: GeschichtsLevel, wahlen: number[]) {
  const schritte = geschichtsSchritte(level, wahlen);
  const h = renderToStaticMarkup(
    createElement(GespraechVerlauf, { schritte, bis: schritte.length, rollen: level.rollen ?? { A: 'A', B: 'B' }, onWort: () => undefined }),
  );
  return { schritte, h };
}

// Button names of one rendered history, each prefixed with the label of its bubble group (as the e2e sweep does).
function schluessel(h: string): string[] {
  const aus: string[] = [];
  for (const teil of h.split(/(?=<div role="group")/)) {
    const gruppe = /^<div role="group" aria-label="([^"]*)"/.exec(teil)?.[1] ?? '';
    for (const m of teil.matchAll(/<button([^>]*)>(.*?)<\/button>/g)) {
      const name = /aria-label="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? (m[2] ?? '').replace(/<[^>]*>/g, '');
      aus.push(`${gruppe}\u0000${name}`);
    }
  }
  return aus;
}

describe('GespraechVerlauf: names of the words of earlier bubbles', () => {
  it('finds conversations', () => expect(gespraeche.length).toBeGreaterThan(3));
  for (const wahl of [0, 1]) {
    it(`no two buttons share a name outside different named groups (always option ${wahl})`, () => {
      const fehler: string[] = [];
      let geprueft = 0;
      for (const level of gespraeche) {
        let wahlen: number[] = [];
        for (let runde = 0; runde < 40; runde++) {
          const { schritte, h } = html(level, wahlen);
          const k = schluessel(h);
          if (wahlen.length >= 2) geprueft++;
          const doppelt = k.filter((x, i) => k.indexOf(x) !== i);
          if (doppelt.length) fehler.push(`${level.name} (${wahlen.length} lines): ${[...new Set(doppelt)].slice(0, 3).join(' | ')}`);
          if (schritte.every((s) => s.art !== 'wahl' || s.gewaehlt !== undefined) && wahlen.length > 0 && schritte.filter((s) => s.art === 'wahl').length <= wahlen.length) break;
          wahlen = [...wahlen, wahl];
        }
      }
      expect(geprueft).toBeGreaterThan(10);
      expect(fehler.slice(0, 5)).toEqual([]);
    });
  }
  it('every bubble has its own label naming line and role', () => {
    const { h } = html(gespraeche[0] ?? fehlt(), [0, 0, 0]);
    const labels = [...h.matchAll(/<div role="group" aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(labels.length).toBeGreaterThanOrEqual(2);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels[0]).toMatch(/^Zeile 1, Rolle [AB]$/);
  });
});
