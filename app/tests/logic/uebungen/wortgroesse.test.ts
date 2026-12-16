import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { laengstesWort, wortPx, wortSchrift } from '../../../src/logic/uebungen/wortgroesse';

const VOCAB = '../data/vocab';
const woerter: string[] = readdirSync(VOCAB)
  .filter((d) => d.endsWith('.json'))
  .flatMap((d) => (JSON.parse(readFileSync(`${VOCAB}/${d}`, 'utf8')).items ?? []).map((i: { en: string }) => i.en));

// Measured in Chromium: weight 800 needs 0.59 em (Helvetica) to 0.62 em (system-ui) per letter.
const BREITSTE_EM = 0.62;

describe('wortPx', () => {
  it('keeps a normal word at full size on a wide screen', () => {
    expect(wortPx(52, 6, 820)).toBe(52);
    expect(wortPx(52, 10, 820)).toBe(52);
  });
  it('shrinks „headphones“ below 52 px at 320 px', () => {
    expect(wortPx(52, 'headphones'.length, 320)).toBeLessThan(50);
  });
  it('lets every vocabulary word fit the 296 px of a 320 px screen, whole', () => {
    expect(woerter.length).toBeGreaterThan(100);
    for (const w of woerter) {
      const n = [...w].length;
      expect(n * wortPx(52, n, 320) * BREITSTE_EM, w).toBeLessThanOrEqual(296);
    }
  });
  it('also fits a word on a list chip (extra padding) and a long one', () => {
    expect([...'headphones'].length * wortPx(34, 10, 320, 32) * BREITSTE_EM).toBeLessThanOrEqual(264);
    expect(11 * wortPx(52, 11, 320) * BREITSTE_EM).toBeLessThanOrEqual(296);
  });
});

describe('wortSchrift', () => {
  it('is a CSS min() of the size and a viewport-relative value', () => {
    expect(wortSchrift(52, 10)).toBe('min(52px, calc((100vw - 24px) / 6.5))');
  });
});

describe('laengstesWort', () => {
  it('counts a single word whole and a phrase by its longest word', () => {
    expect(laengstesWort('headphones')).toBe(10);
    expect(laengstesWort('exercise book')).toBe(8);
    expect(laengstesWort('Two hundred and ten')).toBe(7);
    expect(laengstesWort('three hundred and seventy')).toBe(7);
    expect(laengstesWort('')).toBe(1);
  });
  it('keeps a phrase at its size when its longest word fits (wraps at the spaces)', () => {
    expect(wortPx(52, laengstesWort('exercise book'), 320)).toBeCloseTo(wortPx(52, 8, 320), 5);
    expect(wortPx(52, laengstesWort('exercise book'), 320)).toBeGreaterThan(50);
    expect(wortPx(34, laengstesWort('Two hundred and ten'), 320)).toBe(34);
  });
  it('lets the longest word of every vocabulary phrase fit whole at 320 px', () => {
    for (const w of woerter.filter((x) => /\s/.test(x))) {
      const n = laengstesWort(w);
      expect(n * wortPx(52, n, 320) * BREITSTE_EM, w).toBeLessThanOrEqual(296);
    }
  });
});
