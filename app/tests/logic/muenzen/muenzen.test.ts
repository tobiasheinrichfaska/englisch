import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { aufgabenFuerRunde, betragAnzeige, muenzeAnzeige, muenzeName, summe, urteil, zahlOptionen } from '../../../src/logic/muenzen/muenzen';
import { rundenLevel } from '../../../src/logic/stunde/ablauf';
import { baumAus, uebungMitId } from '../../../src/logic/uebungen/menue';
import { datenLesen, levelZeilen, type MuenzLevel } from '../../../src/logic/uebungen/typen';

const daten = datenLesen(roh);
const preise = (nr: number): MuenzLevel => {
  const l = uebungMitId(daten, 'preise')?.level[nr];
  if (l?.art !== 'muenzen') throw new Error(`Level ${nr + 1} ist kein Münzlevel`);
  return l;
};

describe('Zahlen und Preise', () => {
  it('writes amounts as in a shop and coins by their face', () => {
    expect(betragAnzeige(250)).toBe('£2.50');
    expect(betragAnzeige(100)).toBe('£1.00');
    expect(betragAnzeige(50)).toBe('50p');
    expect(betragAnzeige(5)).toBe('5p');
    expect([5, 50, 100, 200].map(muenzeAnzeige)).toEqual(['5p', '50p', '£1', '£2']);
  });

  it('adds coins and says whether it is enough, too little or too much', () => {
    expect(summe([200, 50, 20, 5])).toBe(275);
    expect(summe([])).toBe(0);
    expect(urteil(250, 250)).toBe('richtig');
    expect(urteil(200, 250)).toBe('zuwenig');
    expect(urteil(255, 250)).toBe('zuviel');
  });

  it('takes the first `anzahl` of the tasks in a shuffled order, the same for the same seed', () => {
    const l = preise(2);
    const a = aufgabenFuerRunde(l, 7);
    expect(a).toHaveLength(l.anzahl ?? 0);
    expect(aufgabenFuerRunde(l, 7)).toEqual(a);
    expect(aufgabenFuerRunde(l, 8)).not.toEqual(a);
    expect(new Set(a.map((x) => x.betrag)).size).toBe(a.length);
  });

  it('offers three different numbers with the right one among them, all multiples of 5', () => {
    for (let betrag = 5; betrag <= 995; betrag += 5) {
      const o = zahlOptionen(betrag, 3);
      expect(o).toHaveLength(3);
      expect(new Set(o).size).toBe(3);
      expect(o).toContain(betrag);
      expect(o.every((x) => x > 0 && x % 5 === 0)).toBe(true);
    }
  });

  it('puts fifty beside fifteen (the „-ty“ / „-teen“ mix-up) whenever the drawn rank leaves room for it', () => {
    const seeds = Array.from({ length: 30 }, (_, i) => i);
    expect(seeds.some((s) => zahlOptionen(250, s).includes(215))).toBe(true);
    expect(seeds.some((s) => zahlOptionen(215, s).includes(250))).toBe(true);
  });

  it('does not let a child win by tapping the middle (or the biggest, or the smallest) number', () => {
    const betraege = Array.from({ length: 199 }, (_, i) => (i + 1) * 5);
    for (const seed of [0, 1, 3, 12345]) {
      const rang = [0, 0, 0];
      for (const betrag of betraege) {
        const o = zahlOptionen(betrag, seed);
        expect(new Set(o).size).toBe(3);
        expect(o).toContain(betrag);
        expect(o.every((x) => x > 0)).toBe(true);
        rang[o.filter((x) => x < betrag).length] = (rang[o.filter((x) => x < betrag).length] ?? 0) + 1;
      }
      for (const n of rang) expect(n / betraege.length).toBeGreaterThanOrEqual(0.25);
    }
  });

  it('shows the numbers in an order that is not just ascending', () => {
    const betraege = Array.from({ length: 199 }, (_, i) => (i + 1) * 5);
    const aufsteigend = betraege.filter((b) => {
      const o = zahlOptionen(b, 3);
      return o.every((x, i) => i === 0 || (o[i - 1] as number) < x);
    });
    expect(aufsteigend.length / betraege.length).toBeLessThan(0.4);
  });

  it('the real levels lay by dragging, then tapping, then choose the number, then say it', () => {
    const modi = uebungMitId(daten, 'preise')?.level.map((l) => (l.art === 'muenzen' ? l.modus : l.art));
    expect(modi).toEqual(['ziehen', 'ziehen', 'ziehen', 'tippen', 'zahl', 'sagen']);
    expect(preise(0).muenzen).toEqual([100, 200]);
    expect(preise(4).muenzen).toEqual([]);
  });

  it('every amount a level may ask can be paid with its coins and is read aloud', () => {
    for (let nr = 0; nr < 6; nr++) {
      const l = preise(nr);
      for (const a of l.aufgaben) {
        if (l.muenzen.length > 0) {
          const erreichbar = new Array<boolean>(a.betrag + 1).fill(false);
          erreichbar[0] = true;
          for (let s = 1; s <= a.betrag; s++) erreichbar[s] = l.muenzen.some((m) => s >= m && erreichbar[s - m]);
          expect(erreichbar[a.betrag], `${a.betrag}p in Level ${nr + 1}`).toBe(true);
        }
        expect(a.sprechen).not.toBe('');
      }
      expect(levelZeilen(l).map((z) => z.sprechen)).toEqual(l.aufgaben.map((a) => a.sprechen));
    }
  });

  it('is a page of the Rechnen wheel and does not run in a shared round', () => {
    const rechnen = baumAus(daten).kinder?.find((b) => b.name === 'Rechnen');
    expect(rechnen?.kinder?.map((k) => k.name)).toContain('Zahlen und Preise');
    expect(rundenLevel(daten, 'preise', 0)).toBeUndefined(); // writing and coins are for one iPad (no shared steps)
  });
});

describe('Münzen: Name enthält die Aufschrift (WCAG 2.5.3)', () => {
  // Like nameOhneText in tests/e2e/pruefen.mjs, but keeping the sign: £ and p are read by Voice Control.
  const rein = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}£€$%]+/gu, '');
  it.each([1, 2, 5, 10, 20, 50, 100, 200])('Münze %i: Name enthält die Aufschrift', (w) => {
    for (const tat of ['Münze', 'wieder wegnehmen'] as const) {
      const name = muenzeName(w, tat);
      expect(rein(name)).toContain(rein(muenzeAnzeige(w)));
      expect(name.startsWith(muenzeAnzeige(w))).toBe(true);
    }
  });
  it('nennt £1 und 1 Pfund', () => {
    expect(muenzeName(100)).toBe('£1 – 1 Pfund Münze');
    expect(muenzeName(5, 'wieder wegnehmen')).toBe('5p – 5 Pence wieder wegnehmen');
  });
});
