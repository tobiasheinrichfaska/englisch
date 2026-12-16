import { describe, expect, it } from 'vitest';
import { nachWahl, waehlen, type KartenStand, type Schritt } from '../../../src/logic/uebungen/runde';

const wahl = (gewaehlt: number) => ({ art: 'wahl', wahl: { optionen: [] }, gewaehlt }) as unknown as Schritt;
const karte = { art: 'karte', karte: { zeilen: [] } } as unknown as Schritt;
const schritte = [wahl(0), karte, wahl(1), karte, wahl(0)];
const stand: KartenStand = { aufgedeckt: new Set(['0:0']), gezeigt: new Map() };
const staende = new Map([
  [1, stand],
  [3, stand],
]);

describe('tapping an answer', () => {
  it('regression: the answer already chosen drops no later answers', () => {
    expect(waehlen(schritte, [0, 1, 0], 0, 0)).toEqual([0, 1, 0]);
    expect(waehlen(schritte, [0, 1, 0], 2, 1)).toEqual([0, 1, 0]);
  });
  it('regression: nor what was uncovered on later cards', () => {
    const r = nachWahl(schritte, [0, 1, 0], staende, 0, 0);
    expect(r.wahlen).toEqual([0, 1, 0]);
    expect([...r.staende.keys()]).toEqual([1, 3]);
  });
  it('another answer drops the later answers and what was uncovered after it', () => {
    const r = nachWahl(schritte, [0, 1, 0], staende, 2, 0);
    expect(r.wahlen).toEqual([0, 0]);
    expect([...r.staende.keys()]).toEqual([1]);
  });
});
