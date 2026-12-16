import { describe, expect, it } from 'vitest';
import { kindNeu, stundeNeu } from '../../../src/logic/stunde/stunde';
import { geraetDazu, geraeteName, kindName } from '../../../src/logic/stunde/geraete';
import { gleicherName, istName } from '../../../src/logic/stunde/typen';
import { nameHinzufuegen, nameSauber, namenLesen, namenSchluessel } from '../../../src/logic/uebungen/runde';

const start = () => {
  const r = stundeNeu({ id: 'g1', name: 'Lehrer' }, 'abc');
  if (!r.ok) throw new Error(r.fehler);
  const d = geraetDazu(r.stand, { id: 'g2', name: 'iPad 1' });
  if (!d.ok) throw new Error(d.fehler);
  return d.stand;
};
const PERSISCH = 'می‌خواهم';
const INDISCH = 'क्‌ष';
const E1 = 'é';
const E2 = 'é';

describe('ZWNJ in names', () => {
  it.each([PERSISCH, INDISCH])('accepts %s on every path and keeps it stored', (n) => {
    expect(nameHinzufuegen([], n)).toEqual({ ok: true, namen: [n] });
    expect(namenLesen([n, 'Mia'])).toEqual([n, 'Mia']);
    expect(istName(n)).toBe(true);
    expect(geraeteName([], n)).toEqual({ ok: true, name: n });
    expect(kindName([], n)).toEqual({ ok: true, name: n });
    expect(kindNeu(start(), n, 'g2').ok).toBe(true);
  });

  it.each(['‌', '‌‌', '‌می', 'می‌', 'می‌‌خ', 'a ‌ b', 'a‌ '])('refuses %j', (n) => {
    expect(nameSauber(n)).toBe(false);
    expect(nameHinzufuegen([], n).ok).toBe(false);
    expect(namenLesen([n, 'Mia'])).toEqual(['Mia']);
    expect(istName(n)).toBe(false);
    expect(geraeteName([], n).ok).toBe(false);
    expect(kindName([], n).ok).toBe(false);
  });

  it('does not collapse a ZWNJ in the duplicate key, but still collapses joiners and selectors', () => {
    expect(namenSchluessel('می‌خواهم')).not.toBe(namenSchluessel('میخواهم'));
    expect(nameHinzufuegen(['میخواهم'], PERSISCH).ok).toBe(true);
    expect(namenSchluessel('A‍n')).toBe(namenSchluessel('An'));
    expect(namenSchluessel('A️n')).toBe(namenSchluessel('An'));
  });

  it('refuses blank-looking names made of U+034F and variation selectors', () => {
    for (const n of ['͏', '︀︀', '͏︀']) {
      expect(nameHinzufuegen([], n).ok, n).toBe(false);
      expect(istName(n)).toBe(false);
    }
  });
});

describe('NFC in names', () => {
  it('treats é and e+U+0301 as the same name everywhere', () => {
    expect(namenSchluessel(E1)).toBe(namenSchluessel(E2));
    expect(gleicherName(E1, E2)).toBe(true);
    expect(nameHinzufuegen([E1], E2).ok).toBe(false);
    expect(nameHinzufuegen([E2], E1).ok).toBe(false);
    expect(namenLesen([E1, E2])).toEqual([E1]);
    expect(geraeteName([{ id: 'g9', name: E1 }], E2).ok).toBe(false);
    expect(kindName([{ id: 'k1', name: E1, geraet: 'g2' } as never], E2).ok).toBe(false);
  });

  it('stores and shows the NFC form', () => {
    const r = nameHinzufuegen([], `Jos${E2}`);
    expect(r.ok && r.namen[0]).toBe(`Jos${E1}`);
    expect(geraeteName([], `Jos${E2}`)).toEqual({ ok: true, name: `Jos${E1}` });
    expect(kindName([], `Jos${E2}`)).toEqual({ ok: true, name: `Jos${E1}` });
    expect(namenLesen([`Jos${E2}`])).toEqual([`Jos${E1}`]);
    expect(istName(`Jos${E2}`)).toBe(false);
    expect(istName(`Jos${E1}`)).toBe(true);
  });
});
