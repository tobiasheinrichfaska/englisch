import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { uebungMitId } from '../../../src/logic/uebungen/menue';
import { datenLesen, levelZeilen, type Begriff, type BegriffeLevel } from '../../../src/logic/uebungen/typen';
import { rundenLevel } from '../../../src/logic/stunde/ablauf';
import { STUFEN_NAMEN, wortGruppen, wortRunde } from '../../../src/logic/woerter/dreistufen';

const daten = datenLesen(roh);
const levels = uebungMitId(daten, 'dreistufen')?.level ?? [];
const lv = (nr: number): BegriffeLevel => {
  const l = levels[nr];
  if (l?.art !== 'begriffe') throw new Error(`Level ${nr + 1} ist kein Wörter-Level`);
  return l;
};

describe('Wörter in drei Schritten', () => {
  it('takes three words of different pictures and words, shuffled, the same for the same seed', () => {
    for (let seed = 1; seed < 60; seed++) {
      const [g] = wortGruppen(lv(0), seed);
      expect(g).toHaveLength(3);
      expect(new Set(g?.map((b) => b.bild)).size).toBe(3);
      expect(new Set(g?.map((b) => b.en)).size).toBe(3);
    }
    expect(wortGruppen(lv(0), 5)).toEqual(wortGruppen(lv(0), 5));
    expect(wortGruppen(lv(0), 5)).not.toEqual(wortGruppen(lv(0), 6));
  });

  it('gives every group three steps each — see it, find it, say it — every word once per step', () => {
    const { woerter, schritte } = wortRunde(lv(0), 3);
    expect(woerter).toHaveLength(3);
    expect(schritte).toHaveLength(9);
    for (const stufe of [1, 2, 3] as const) {
      const dieser = schritte.filter((s) => s.stufe === stufe);
      expect(dieser.map((s) => s.wort).sort()).toEqual([0, 1, 2]);
    }
    expect(schritte.map((s) => s.stufe)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });

  it('step 2 offers the three words with the one asked for among them', () => {
    const { schritte } = wortRunde(lv(0), 11);
    for (const s of schritte.filter((x) => x.stufe === 2)) {
      expect([...s.optionen].sort()).toEqual([0, 1, 2]);
      expect(s.optionen).toContain(s.wort);
    }
    for (const s of schritte.filter((x) => x.stufe !== 2)) expect(s.optionen).toEqual([]);
  });

  it('the all-words level takes two groups: 18 steps over six different words', () => {
    const { woerter, schritte } = wortRunde(lv(6), 4);
    expect(woerter).toHaveLength(6);
    expect(new Set(woerter.map((w) => w.en)).size).toBe(6);
    expect(schritte).toHaveLength(18);
  });

  it('is a page of the Vokabeln wheel, says what the vocabulary cards say, and does not run in a shared round', () => {
    expect(levels.map((l) => l.name)).toEqual(['Start-Wörter', 'Satz-Wörter', 'Schule', 'Zuhause', 'Essen', 'Freizeit', 'Alle Wörter gemischt']);
    for (const l of levels) {
      if (l.art !== 'begriffe') throw new Error('kein Wörter-Level');
      expect(levelZeilen(l).map((z) => z.sprechen)).toEqual(l.begriffe.map((b) => b.sprechen));
    }
    expect(rundenLevel(daten, 'dreistufen', 0)).toBeUndefined();
    expect(STUFEN_NAMEN[2]).toBe('Zeig mir …');
  });

  it('never makes an empty lesson when one valid triple exists, whatever the shuffle (regression)', () => {
    const b = (en: string, bild: string) => ({ en, de: en, bild, sprechen: en });
    // Only {b, c, d} is valid; a greedy pass that starts with a strands it.
    const level: BegriffeLevel = {
      art: 'begriffe',
      name: 'x',
      verb: 'y',
      begriffe: [b('a', 'p1'), b('b', 'p2'), b('c', 'p1'), b('a', 'p3')],
    };
    for (let seed = 0; seed < 200; seed++) {
      const gruppen = wortGruppen(level, seed);
      expect(gruppen).toHaveLength(1);
      expect(wortRunde(level, seed).schritte).toHaveLength(9);
    }
  });

  it('never puts two near-synonyms in one group, so only one of the three pictures fits the heard word (regression)', () => {
    // house/home, drink/juice/water, tea/coffee, book/read, … are marked `nah` in the data.
    const nahe = (a: Begriff, b: Begriff): boolean => (a.nah ?? []).some((n) => (b.nah ?? []).includes(n));
    let gruppenGesamt = 0;
    for (const l of levels) {
      if (l.art !== 'begriffe') continue;
      const gruppenZahl = Math.floor((l.anzahl ?? 3) / 3);
      for (let seed = 0; seed < 400; seed++) {
        const gruppen = wortGruppen(l, seed);
        expect(gruppen.length, `${l.name}, Seed ${seed}`).toBe(gruppenZahl);
        for (const g of gruppen) {
          gruppenGesamt++;
          for (let i = 0; i < g.length; i++) {
            for (let j = i + 1; j < g.length; j++) {
              const [a, b] = [g[i] as Begriff, g[j] as Begriff];
              expect(nahe(a, b), `${l.name}, Seed ${seed}: ${a.en} / ${b.en}`).toBe(false);
            }
          }
        }
      }
    }
    expect(gruppenGesamt).toBeGreaterThan(1000);
    // The data really mark the cases that were found.
    const zuhause = levels.find((l) => l.name === 'Zuhause');
    const nah = (en: string) => (zuhause?.art === 'begriffe' ? zuhause.begriffe.find((b) => b.en === en)?.nah : undefined) ?? [];
    expect(nah('house').some((n) => nah('home').includes(n))).toBe(true);
  });

  it('marks the confusable pairs found in review, so they are never in one group (regression)', () => {
    const paare = [['chicken', 'meat'], ['cook', 'kitchen'], ['sleep', 'bedroom'], ['maths', 'number'], ['sweets', 'chocolate']];
    const alle = levels.flatMap((l) => (l.art === 'begriffe' ? l.begriffe : []));
    for (const [x, y] of paare) {
      const nah = (en: string) => alle.find((b) => b.en === en)?.nah ?? [];
      expect(nah(x as string).some((n) => nah(y as string).includes(n)), `${x} / ${y}`).toBe(true);
    }
    for (const [x, y] of [['happy', 'hungry']]) {
      const nah = (en: string) => alle.find((b) => b.en === en)?.nah ?? [];
      expect(nah(x as string).some((n) => nah(y as string).includes(n)), `${x} / ${y}`).toBe(false);
    }
  });

  it('marks art/draw/paint, party/birthday/present and night/sleep as near (regression)', () => {
    const alle = levels.flatMap((l) => (l.art === 'begriffe' ? l.begriffe : []));
    const nah = (en: string) => alle.find((b) => b.en === en)?.nah ?? [];
    const gleich = (x: string, y: string) => nah(x).some((n) => nah(y).includes(n));
    for (const [x, y] of [['art', 'draw'], ['art', 'paint'], ['party', 'birthday'], ['birthday', 'present'], ['party', 'present'], ['night', 'sleep']]) {
      expect(gleich(x as string, y as string), `${x} / ${y}`).toBe(true);
    }
    expect(gleich('happy', 'hungry')).toBe(false);
  });

  it('marks sport with swim/climb/tennis/basketball and bird with penguin as near (regression)', () => {
    const alle = levels.flatMap((l) => (l.art === 'begriffe' ? l.begriffe : []));
    const nah = (en: string) => alle.find((b) => b.en === en)?.nah ?? [];
    const gleich = (x: string, y: string) => nah(x).some((n) => nah(y).includes(n));
    for (const [x, y] of [['sport', 'swim'], ['sport', 'climb'], ['sport', 'tennis'], ['sport', 'basketball'], ['bird', 'penguin']]) {
      expect(gleich(x as string, y as string), `${x} / ${y}`).toBe(true);
    }
  });

  it('marks king/queen, horse/playground and other look-alike pairs as near (regression)', () => {
    const alle = levels.flatMap((l) => (l.art === 'begriffe' ? l.begriffe : []));
    const nah = (en: string) => alle.find((b) => b.en === en)?.nah ?? [];
    const gleich = (x: string, y: string) => nah(x).some((n) => nah(y).includes(n));
    for (const [x, y] of [['king', 'queen'], ['horse', 'playground'], ['lion', 'tiger'], ['rabbit', 'hamster'], ['teacher', 'pupil'],
      ['English', 'German'], ['baby', 'child'], ['tennis', 'basketball'], ['strawberry', 'cherry'], ['bread', 'sandwich'],
      ['pizza', 'burger'], ['he', 'she']]) {
      expect(gleich(x as string, y as string), `${x} / ${y}`).toBe(true);
    }
  });

  it('a triple needs words of different near-sets: it is built when one exists and left out when none does', () => {
    const b = (en: string, bild: string, nah?: string[]): Begriff => ({ en, de: en, bild, sprechen: en, ...(nah ? { nah } : {}) });
    const level = (begriffe: Begriff[]): BegriffeLevel => ({ art: 'begriffe', name: 'x', verb: 'y', begriffe });
    for (let seed = 0; seed < 100; seed++) {
      expect(wortGruppen(level([b('a', '1', ['s']), b('b', '2', ['s']), b('c', '3')]), seed)).toHaveLength(0);
      expect(wortGruppen(level([b('a', '1', ['s']), b('b', '2', ['s']), b('c', '3', ['s']), b('d', '4', ['t'])]), seed)).toHaveLength(0);
      expect(wortGruppen(level([b('a', '1', ['s']), b('b', '2', ['s']), b('c', '3'), b('d', '4', ['t'])]), seed)).toHaveLength(1);
    }
  });
});
