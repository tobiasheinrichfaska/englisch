import { describe, expect, it } from 'vitest';
import { abgewaehltBereinigt, kindNeu, kindWeg, stundeNeu } from '../../../src/logic/stunde/stunde';
import { geraetDazu } from '../../../src/logic/stunde/geraete';
import { istName } from '../../../src/logic/stunde/typen';
import { nameHinzufuegen, nameSauber, namenLesen, namenSchluessel } from '../../../src/logic/uebungen/runde';
import type { Stand } from '../../../src/logic/stunde/typen';

const start = (): Stand => {
  const r = stundeNeu({ id: 'g1', name: 'Lehrer' }, 'abc');
  if (!r.ok) throw new Error(r.fehler);
  const d = geraetDazu(r.stand, { id: 'g2', name: 'iPad 1' });
  if (!d.ok) throw new Error(d.fehler);
  return d.stand;
};

const UNSICHTBARE = ['​', '‎', '‮', '⁠', '­', '⠀', 'ㅤ', '\u115F', '\u1160', '\uFFA0'];

describe('invisible and look-alike names', () => {
  it.each(UNSICHTBARE)('refuses %j on every path', (z) => {
    expect(nameHinzufuegen([], z).ok).toBe(false);
    expect(nameHinzufuegen([], `M${z}ia`).ok).toBe(false);
    expect(kindNeu(start(), `Mi${z}a`, 'g2').ok).toBe(false);
    expect(istName(`Mi${z}a`)).toBe(false);
    expect(namenLesen([z, `Mi${z}a`, 'Tom'])).toEqual(['Tom']);
    expect(geraetDazu(start(), { id: 'g3', name: `P${z}ad` }).ok).toBe(false);
  });

  it('keeps emoji made with ZWJ, variation selector and tags', () => {
    for (const e of ['👨‍👩‍👧', '❤️', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', '🇩🇪', '👩🏽‍💻']) {
      expect(nameHinzufuegen([], e).ok, e).toBe(true);
      expect(istName(e), e).toBe(true);
    }
  });

  it('refuses a name of emoji glue alone', () => {
    expect(nameHinzufuegen([], '‍').ok).toBe(false);
    expect(nameHinzufuegen([], '️').ok).toBe(false);
  });

  it('refuses a name of tag characters or blanks alone', () => {
    expect(nameHinzufuegen([], '\u{E0067}\u{E0062}').ok).toBe(false);
    expect(nameSauber('\u{E0067}')).toBe(false);
    expect(nameSauber(' ')).toBe(false);
    expect(nameSauber('Mia')).toBe(true);
  });

  it('counts names that differ only by emoji glue as the same', () => {
    expect(nameHinzufuegen(['Mia'], 'M‍ia').ok).toBe(false);
    const s = kindNeu(start(), 'Mia', 'g2');
    if (!s.ok) throw new Error(s.fehler);
    expect(kindNeu(s.stand, 'M‍ia', 'g2').ok).toBe(false);
  });
});

describe('ids of removed children', () => {
  it('a mark of a removed child does not pass to the next child with the same id', () => {
    let s = start();
    for (const n of ['Anna', 'Ben', 'Mia']) {
      const r = kindNeu(s, n, 'g2');
      if (!r.ok) throw new Error(r.fehler);
      s = r.stand;
    }
    const mia = s.kinder.at(-1)?.id ?? '';
    const marke = new Set([mia]);
    const w = kindWeg(s, mia);
    if (!w.ok) throw new Error(w.fehler);
    const t = kindNeu(w.stand, 'Tom', 'g2');
    if (!t.ok) throw new Error(t.fehler);
    expect(t.stand.kinder.at(-1)?.id).toBe(mia);
    expect(abgewaehltBereinigt(w.stand, marke).size).toBe(0);
    expect(abgewaehltBereinigt(s, marke)).toBe(marke);
  });
});

/** All code points of the given Unicode property, as single-character strings (BMP and astral). */
const alle = (re: RegExp): string[] => {
  const out: string[] = [];
  for (let c = 0; c <= 0x10ffff; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    const z = String.fromCodePoint(c);
    if (re.test(z)) out.push(z);
  }
  return out;
};

describe('a name needs a visible base character', () => {
  const NUR = [
    ...alle(/^\p{M}$/u),
    ...alle(/^\p{Cf}$/u),
    ...alle(/^\p{Zs}$/u),
    ...alle(/^[︀-️]$/u),
    '͏', '឴', '឵', '᠋', '᠌', '᠍',
  ];

  it('covers the interesting classes', () => {
    expect(NUR.length).toBeGreaterThan(2000);
    for (const z of ['͏', '︀', '︎', '឴', '᠋', '́', '‌']) expect(NUR).toContain(z);
  });

  it('refuses a name made only of marks, format characters, spaces or selectors', () => {
    // A ZWNJ alone, doubled, leading or trailing is refused; between letters it is fine (see namen-zwnj-nfc.test.ts).
    const falsch = NUR.filter((z) => nameHinzufuegen([], z).ok || nameHinzufuegen([], z + z).ok || istName(z));
    expect(falsch.map((z) => z.codePointAt(0)?.toString(16))).toEqual([]);
    const falsch2 = NUR.filter((z) => kindNeu(start(), z, 'g2').ok);
    expect(falsch2.length).toBe(0);
  });

  it('accepts names with marks on a visible base', () => {
    for (const n of ['Zoë', 'José', 'Zoë', 'محمد', 'مُحَمَّد', 'हिन्दी', 'ไทย', 'กิ', '田中', '김민', 'ខ្មែរ', 'ᠮᠣᠩᠭᠣᠯ', '...', '7']) {
      expect(nameHinzufuegen([], n).ok, n).toBe(true);
      expect(istName(n.normalize('NFC')), n).toBe(true);
    }
  });

  it('counts names that differ only by invisible marks as the same', () => {
    for (const z of ['͏', '︀', '︎', '឴', '឵', '᠋', '᠍']) {
      expect(nameHinzufuegen(['Mia'], `Mi${z}a`).ok, z).toBe(false);
    }
    expect(nameHinzufuegen(['Jose'], 'José').ok).toBe(true);
  });
});

describe('tag characters only inside a flag (regression: hidden text after a name)', () => {
  const ole = 'Ole\u{E0069}\u{E0067}\u{E006E}';
  const england = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
  const schottland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
  it('hidden tags behind letters are refused, so a plain name is no duplicate of them', () => {
    expect(nameHinzufuegen([], ole).ok).toBe(false);
    expect(nameSauber(ole)).toBe(false);
    expect(nameSauber('\u{1F3F4}\u{E0067}')).toBe(false); // no cancel tag
  });
  it('a real flag sequence stays, and two flags are two names (the tags count in the key)', () => {
    expect(nameSauber(england)).toBe(true);
    expect(namenSchluessel(england)).not.toBe(namenSchluessel(schottland));
  });
});
