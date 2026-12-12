import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import vorlesenRoh from '../../../src/daten/vorlesen.json';
import sprechtexte from '../../../src/daten/sprechtexte.json';
import { kartenVerborgen } from '../../../src/logic/stunde/anzeige';
import { baumAus, uebungMitId } from '../../../src/logic/uebungen/menue';
import {
  MAX_NAME,
  MAX_TEILNEHMER,
  allesAufdecken,
  aufdecken,
  etwasVerdeckt,
  fertigNach,
  geschichtsSchritte,
  drangekommenText,
  kartenFuerRunde,
  kartenStand,
  levelLesen,
  levelMerken,
  nameEntfernen,
  nameHinzufuegen,
  namenLesen,
  rundenSchritte,
  schritt,
  sprecher,
  waehlen,
  wortZustand,
  zeilenName,
  zeilenText,
  zufall,
} from '../../../src/logic/uebungen/runde';
import { mp3Fuer } from '../../../src/logic/uebungen/sprechen';
import {
  datenLesen,
  levelZeilen,
  vorlesenLesen,
  type GeschichtsLevel,
  type Karte,
  type KartenLevel,
  type Level,
  type RundenLevel,
  type Uebung,
} from '../../../src/logic/uebungen/typen';
import { gliederung } from '../../../src/logic/navigation/ring';

const daten = datenLesen(roh);
const vorlesen = vorlesenLesen(vorlesenRoh);
const uebung = (id: string): Uebung => {
  const u = uebungMitId(daten, id);
  if (!u) throw new Error(`${id} fehlt`);
  return u;
};
const level = (id: string, nr = 0): Level => {
  const l = uebung(id).level[nr];
  if (!l) throw new Error(`${id} Level ${nr + 1} fehlt`);
  return l;
};
const kartenLevel = (id: string, nr = 0): KartenLevel => {
  const l = level(id, nr);
  if (l.art !== 'karten') throw new Error(`${id} Level ${nr + 1} ist eine Geschichte`);
  return l;
};
const allesWasVorgelesenWird = (): string[] =>
  daten.bereiche.flatMap((b) =>
    b.uebungen.flatMap((u) =>
      u.level.flatMap((l) => [
        ...(l.titel ?? []).flatMap((t) => (t.wort ? [t.wort] : [])),
        ...levelZeilen(l).flatMap((z) => [
          ...(z.sprechen ? [z.sprechen] : []),
          ...(z.sprechenVerdeckt ? [z.sprechenVerdeckt] : []),
          ...z.tokens.flatMap((t) => (t.wort ? [t.wort] : [])),
        ]),
      ]),
    ),
  );

describe('no endless loops', () => {
  it('a shuffled level without cards gives an empty round', () => {
    const l = { ...kartenLevel('einmaleins'), karten: [], anzahl: 5 };
    expect(kartenFuerRunde(l, 1)).toEqual([]);
  });
});

describe('Übungsdaten (from python build.py)', () => {
  it('the real file reads: Lesen, Sprechen, Rechnen, Vokabeln with their exercises and levels', () => {
    expect(daten.bereiche.map((b) => [b.name, b.uebungen.map((u) => u.name)])).toEqual([
      ['Lesen', ['Geschichten', 'Zeitformen', 'Schreiben']],
      ['Sprechen', ['Gefühle', 'Gespräche', 'Erklären']],
      ['Rechnen', ['Plus', 'Minus', 'Mal', 'Geteilt', 'Zahlen und Preise']],
      ['Vokabeln', ['Basiswortschatz', 'Unregelmäßige', 'Wörter in drei Schritten']],
    ]);
    expect(daten.bereiche.flatMap((b) => b.uebungen.map((u) => u.level.length))).toEqual([8, 9, 3, 9, 10, 7, 10, 10, 8, 8, 6, 14, 5, 7]);
    expect(kartenLevel('geschichten').karten).toHaveLength(26);
    expect(level('geschichten').name).toBe('A Day at the Zoo');
    expect(level('geschichten').verb).toBe('liest');
    expect(kartenLevel('gefuehle', 1).karten[0]?.bild).toBe('😊');
    expect(kartenLevel('einmaleins')).toMatchObject({ verb: 'rechnet', anzahl: 10, mischen: true, name: 'Zahlen 1 bis 5' });
    expect(kartenLevel('einmaleins').karten).toHaveLength(25); // level 1 = 1–5 × 1–5 (the easy start)
    expect(level('geschichten', 3).art).toBe('geschichte'); // from level 4 the readers steer the story
  });

  it('a broken file says what is wrong instead of showing half a page', () => {
    expect(() => datenLesen({})).toThrow('titel oder bereiche fehlen');
    expect(() => datenLesen({ titel: 'T', bereiche: [{ id: 'a', name: 'A', uebungen: [] }] })).toThrow('keine Übungen');
    const mitLevel = (l: unknown) => ({ titel: 'T', bereiche: [{ id: 'a', name: 'A', uebungen: [{ id: 'x', name: 'X', level: l }] }] });
    const mit = (karten: unknown) => mitLevel([{ name: 'L', verb: 'liest', art: 'karten', karten }]);
    expect(() => datenLesen(mitLevel([]))).toThrow('keine Level');
    expect(() => datenLesen(mit([]))).toThrow('keine Karten');
    expect(() => datenLesen(mit([{ zeilen: [{ tokens: [{ en: 'Hi' }] }] }]))).toThrow('Wort 1 unvollständig');
    expect(() => datenLesen(mit([{ zeilen: [{ tokens: [{ en: 'Hi', de: 'Hallo', verdeckt: 'alles' }] }] }]))).toThrow(
      'verdeckt ist en, de oder beide',
    );
    expect(() => datenLesen(mitLevel([{ name: 'L', verb: 'liest', art: 'quiz' }]))).toThrow('art ist karten, geschichte, schreiben, muenzen oder begriffe');
    const wort = (en: string, bild: string) => ({ en, de: en, bild, sprechen: en });
    const begriffe = (b: unknown) => mitLevel([{ name: 'L', verb: 'übt', art: 'begriffe', begriffe: b }]);
    expect(() => datenLesen(begriffe([wort('a', '🍎'), wort('b', '🍎'), wort('c', '🍎')]))).toThrow('keine drei Wörter mit verschiedenen Bildern');
    expect(() => datenLesen(begriffe([wort('a', '🍎'), wort('b', '🍎'), wort('c', '🍌')]))).toThrow('keine drei Wörter');
    expect(() => datenLesen(begriffe([wort('a', '🍎'), wort('b', '🍌'), wort('c', '🍇')]))).not.toThrow();
    // a differs from b and c, but b and c are one picture or one near-set: still no group of three
    expect(() => datenLesen(begriffe([wort('a', '🍎'), wort('b', '🍌'), wort('c', '🍌')]))).toThrow('keine drei Wörter');
    const nah = (en: string, bild: string) => ({ ...wort(en, bild), nah: ['s'] });
    expect(() => datenLesen(begriffe([wort('a', '🍎'), nah('b', '🍌'), nah('c', '🍇')]))).toThrow('keine drei Wörter');
    expect(() => datenLesen(mitLevel([{ name: 'L', verb: 'schreibt', art: 'schreiben', figuren: [] }]))).toThrow('keine Figuren');
  });

  it('a story level is read strictly: known scenes, all reached, no circle', () => {
    const karte = { zeilen: [{ tokens: [{ en: 'Hi', de: 'Hallo' }] }] };
    const frage = { tokens: [{ en: 'Yes?', de: 'Ja?' }] };
    const option = (ziel: string) => ({ zeile: frage, ziel });
    const story = (szenen: unknown, start = 'a') => ({
      titel: 'T',
      bereiche: [{ id: 'b', name: 'B', uebungen: [{ id: 'x', name: 'X', level: [{ name: 'S', verb: 'liest', art: 'geschichte', start, szenen }] }] }],
    });
    const gut = [
      { id: 'a', karten: [karte], wahl: { frage, optionen: [option('b'), option('c')] } },
      { id: 'b', karten: [karte], weiter: 'c' },
      { id: 'c', karten: [karte] },
    ];
    const l = datenLesen(story(gut)).bereiche[0]?.uebungen[0]?.level[0];
    expect(l?.art === 'geschichte' && [...l.szenen.keys()]).toEqual(['a', 'b', 'c']);
    expect(() => datenLesen(story(gut, 'z'))).toThrow('Start-Szene fehlt');
    expect(() => datenLesen(story([...gut.slice(0, 2), { id: 'c', karten: [karte], weiter: 'a' }]))).toThrow('Kreis');
    expect(() => datenLesen(story([...gut, { id: 'd', karten: [karte] }]))).toThrow('Szene „d“ wird nie erreicht');
    expect(() => datenLesen(story([{ id: 'a', karten: [karte], weiter: 'q' }]))).toThrow('Szene „q“ fehlt');
    expect(() => datenLesen(story([{ id: 'a', karten: [karte], wahl: { frage, optionen: [option('a')] } }]))).toThrow(
      'mindestens zwei Antworten',
    );
  });

  it('the wheels: one area per area, its exercises as pages', () => {
    const baum = baumAus(daten);
    expect(baum.name).toBe('englisch');
    const gl = gliederung(baum);
    expect(gl.gruppen.map((g) => g.anzahl)).toEqual([3, 3, 5, 3]);
    expect(gl.seiten.map((s) => s.knoten.seite)).toEqual([
      'geschichten', 'zeitformen', 'schreiben', 'gefuehle', 'gespraeche', 'erklaeren', 'plus', 'minus', 'einmaleins', 'geteilt', 'preise', 'basis', 'verben', 'dreistufen',
    ]);
  });
});

describe('Vorlesen (MP3)', () => {
  it('every text a card can read has its MP3, and the file is there (regression: no clip may be missing)', () => {
    const fehlen = allesWasVorgelesenWird().filter((text) => !mp3Fuer(vorlesen, text));
    expect(fehlen).toEqual([]);
    const ohneDatei = Object.values(vorlesen.dateien).filter(
      (datei) => !existsSync(new URL(`../../../public/vorlesen/${datei}`, import.meta.url)),
    );
    expect(ohneDatei).toEqual([]);
  });

  it('the MP3 list belongs to the current texts (run tools/vorlesen.py after python build.py)', () => {
    expect(Object.keys(vorlesen.dateien).sort()).toEqual([...sprechtexte].sort());
  });

  it('single words and the sum without its result have their own clips', () => {
    expect(mp3Fuer(vorlesen, 'happy')).toMatch(/^vorlesen\/[0-9a-f]{40}\.mp3$/);
    expect(mp3Fuer(vorlesen, 'Five times four is')).toBeDefined();
    expect(mp3Fuer(vorlesen, 'gibt es nicht')).toBeUndefined();
  });

  it('a broken MP3 list is refused', () => {
    expect(() => vorlesenLesen({})).toThrow('stimme oder dateien fehlen');
    expect(() => vorlesenLesen({ stimme: 'x', dateien: { a: '../etc/passwd' } })).toThrow('ungültig');
  });

});

describe('Runde (one person after the other)', () => {
  it('adds names trimmed, refuses empty, too long, twice and too many', () => {
    expect(nameHinzufuegen([], '  Mia  ')).toEqual({ ok: true, namen: ['Mia'] });
    expect(nameHinzufuegen(['Mia'], 'Tom   Lee')).toEqual({ ok: true, namen: ['Mia', 'Tom Lee'] });
    expect(nameHinzufuegen(['Mia'], '   ')).toEqual({ ok: false, fehler: 'Bitte einen Namen eintippen.' });
    expect(nameHinzufuegen(['Mia'], 'mia')).toEqual({ ok: false, fehler: '„mia“ ist schon dabei.' });
    expect(nameHinzufuegen([], 'x'.repeat(MAX_NAME + 1)).ok).toBe(false);
    expect(nameHinzufuegen([], 'x'.repeat(MAX_NAME)).ok).toBe(true);
    const voll = Array.from({ length: MAX_TEILNEHMER }, (_, i) => `K${i}`);
    expect(nameHinzufuegen(voll, 'Neu').ok).toBe(false);
    expect(nameEntfernen(['Mia', 'Tom', 'Ben'], 1)).toEqual(['Mia', 'Ben']);
  });

  it('stored names are read with the typing rules: junk, empty and duplicates drop out', () => {
    expect(namenLesen(['Mia', ' Tom ', 'mia', '', 42, 'x'.repeat(MAX_NAME + 1), 'Ben'])).toEqual(['Mia', 'Tom', 'Ben']);
    expect(namenLesen('Mia')).toEqual([]);
    expect(namenLesen(null)).toEqual([]);
    expect(namenLesen(Array.from({ length: 40 }, (_, i) => `K${i}`))).toHaveLength(MAX_TEILNEHMER);
  });

  it('the end page claims everyone had a turn only when that is true', () => {
    expect(drangekommenText(3, 10)).toBe('Alle sind drangekommen.');
    expect(drangekommenText(10, 10)).toBe('Alle sind drangekommen.');
    expect(drangekommenText(30, 10)).toBe('10 von 30 sind drangekommen.');
  });

  it('every card one person, in turn; two at one iPad both get turns', () => {
    const namen = ['Mia', 'Tom', 'Ben'];
    expect([0, 1, 2, 3, 4, 7].map((k) => sprecher(namen, k))).toEqual(['Mia', 'Tom', 'Ben', 'Mia', 'Tom', 'Tom']);
    expect(sprecher([], 0)).toBeUndefined();
    const karten = kartenFuerRunde(kartenLevel('geschichten'), 1);
    const je = (n: string[]) => n.map((name) => karten.filter((_, k) => sprecher(n, k) === name).length);
    expect(je(['Mia'])).toEqual([26]);
    expect(je(['Mia', 'Tom'])).toEqual([13, 13]);
  });

  it('steps stay between the first and the last card', () => {
    expect(schritt(0, 5, -1)).toBe(0);
    expect(schritt(0, 5, 1)).toBe(1);
    expect(schritt(4, 5, 1)).toBe(4);
    expect(schritt(0, 0, 1)).toBe(0);
  });

  it('a story: every card in order; arithmetic: anzahl shuffled cards, each once, the same for the same seed', () => {
    expect(kartenFuerRunde(kartenLevel('geschichten'), 5)).toEqual(kartenLevel('geschichten').karten);
    const mal = kartenLevel('einmaleins');
    const runde = kartenFuerRunde(mal, 42);
    expect(runde).toHaveLength(10);
    expect(new Set(runde).size).toBe(10);
    expect(kartenFuerRunde(mal, 42)).toEqual(runde);
    expect(kartenFuerRunde(mal, 43)).not.toEqual(runde);
    const wenige = { ...mal, karten: mal.karten.slice(0, 3), anzahl: 7 };
    const lang = kartenFuerRunde(wenige, 9);
    expect(lang).toHaveLength(7);
    expect(new Set(lang.slice(0, 3)).size).toBe(3);
  });
});

describe('Karten: aufdecken und vorlesen', () => {
  const summe = (): Karte => {
    const k = kartenLevel('einmaleins').karten.find((x) => x.zeilen[0]?.sprechen === 'Three times four is twelve');
    if (!k) throw new Error('3 · 4 fehlt');
    return k;
  };

  it('the result is hidden; before it shows only the sum is read, after it the whole sentence', () => {
    const karte = summe();
    let stand = kartenStand(karte, zufall(1));
    expect([0, 1, 2, 3, 4].map((t) => wortZustand(karte, stand, 0, t).enVerdeckt)).toEqual([false, false, false, false, true]);
    expect(zeilenText(karte, stand, 0)).toBe('Three times four is');
    expect(etwasVerdeckt(karte, stand)).toBe(true);
    stand = aufdecken(stand, 0, 4);
    expect(wortZustand(karte, stand, 0, 4).enVerdeckt).toBe(false);
    expect(zeilenText(karte, stand, 0)).toBe('Three times four is twelve');
    expect(etwasVerdeckt(karte, stand)).toBe(false);
  });

  it('the result hides with its number („beide“); English to be said keeps its German and reads nothing before', () => {
    const summe: Karte = { zeilen: [{ tokens: [{ en: 'twelve', de: '12', wort: 'twelve', verdeckt: 'beide' }], sprechen: 'twelve' }] };
    expect(wortZustand(summe, kartenStand(summe, zufall(1)), 0, 0)).toEqual({ enVerdeckt: true, deVerdeckt: false });
    const sagen: Karte = { zeilen: [{ tokens: [{ en: 'apple', de: 'Apfel', wort: 'apple', verdeckt: 'en' }], sprechen: 'apple' }] };
    const stand = kartenStand(sagen, zufall(1));
    expect(wortZustand(sagen, stand, 0, 0)).toEqual({ enVerdeckt: true, deVerdeckt: false });
    expect(zeilenText(sagen, stand, 0)).toBeUndefined(); // said first, heard once uncovered
    expect(zeilenText(sagen, aufdecken(stand, 0, 0), 0)).toBe('apple');
  });

  it('German hidden under a word until uncovered; „Aufdecken“ uncovers everything', () => {
    const karte: Karte = { zeilen: [{ tokens: [{ en: 'apple', de: 'Apfel', wort: 'apple', verdeckt: 'de' }], sprechen: 'apple' }] };
    const stand = kartenStand(karte, zufall(1));
    expect(wortZustand(karte, stand, 0, 0)).toEqual({ enVerdeckt: false, deVerdeckt: true });
    expect(wortZustand(karte, allesAufdecken(karte, stand), 0, 0)).toEqual({ enVerdeckt: false, deVerdeckt: false });
    // Regression: the English can be heard while only the German is covered.
    expect(zeilenText(karte, stand, 0)).toBe('apple');
  });

  it('a tense said without German („beide“, a row of several words, no sprechenVerdeckt): nothing to hear until the whole row is uncovered', () => {
    const woerter: [string, string][] = [['Today', 'Heute'], ['I', 'ich'], ['play', 'spiele'], ['football.', 'Fußball.']];
    const karte: Karte = {
      zeilen: [
        {
          label: 'Present · Gegenwart',
          tokens: woerter.map(([en, de]) => ({ en, de, wort: en.replace('.', ''), verdeckt: 'beide' as const })),
          sprechen: 'Today I play football.',
        },
      ],
    };
    let stand = kartenStand(karte, zufall(1));
    // German is not „Deutsch?“ here: Satz.tsx hides it with its English (visibility), the logic only says „English hidden“.
    expect([0, 1, 2, 3].map((t) => wortZustand(karte, stand, 0, t))).toEqual(Array(4).fill({ enVerdeckt: true, deVerdeckt: false }));
    expect(zeilenText(karte, stand, 0)).toBeUndefined();
    stand = aufdecken(stand, 0, 2); // a tap uncovers that one word …
    expect([0, 1, 2, 3].map((t) => wortZustand(karte, stand, 0, t).enVerdeckt)).toEqual([true, true, false, true]);
    expect(zeilenText(karte, stand, 0)).toBeUndefined(); // … the row is heard only once nothing in it is hidden
    expect(etwasVerdeckt(karte, stand)).toBe(true);
    stand = [0, 1, 3].reduce((s, t) => aufdecken(s, 0, t), stand); // word by word …
    expect(zeilenText(karte, stand, 0)).toBe('Today I play football.');
    expect(etwasVerdeckt(karte, stand)).toBe(false);
    expect(zeilenText(karte, allesAufdecken(karte, kartenStand(karte, zufall(1))), 0)).toBe('Today I play football.'); // … or all at once
  });

  it('the real tenses level 9: one tense shows (German under „Deutsch?“, heard at once), the other two are „?“ and heard once uncovered', () => {
    const l = kartenLevel('zeitformen', 8);
    expect(l.name).toBe('Alle Sätze – eine Zeitform gegeben, ohne Deutsch');
    expect(l.karten).toHaveLength(40);
    for (const karte of l.karten) {
      expect(karte.zeilen).toHaveLength(3);
      const stand = kartenStand(karte, zufall(1));
      const art = (z: number) => [...new Set(karte.zeilen[z]?.tokens.map((t) => t.verdeckt))].join();
      expect(karte.zeilen.map((_, z) => art(z)).sort()).toEqual(['beide', 'beide', 'de']);
      karte.zeilen.forEach((zeile, z) => {
        expect(zeile.sprechenVerdeckt).toBeUndefined();
        expect(zeilenText(karte, stand, z)).toBe(art(z) === 'de' ? zeile.sprechen : undefined);
        expect(zeilenText(karte, allesAufdecken(karte, stand), z)).toBe(zeile.sprechen);
      });
    }
  });

  it('einesZeigen: exactly one word of the row shows, the others are uncovered one by one', () => {
    const karte: Karte = {
      zeilen: [
        {
          einesZeigen: true,
          tokens: [
            { en: 'go', de: 'Grundform', wort: 'go' },
            { en: 'went', de: 'Vergangenheit', wort: 'went' },
            { en: 'gone', de: 'Partizip', wort: 'gone' },
          ],
          sprechen: 'go, went, gone',
        },
      ],
    };
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const stand = kartenStand(karte, zufall(seed));
      const sichtbar = [0, 1, 2].filter((t) => !wortZustand(karte, stand, 0, t).enVerdeckt);
      expect(sichtbar).toHaveLength(1);
      const einer = [0, 1, 2].find((t) => !sichtbar.includes(t)) ?? 0;
      expect([0, 1, 2].filter((t) => !wortZustand(karte, aufdecken(stand, 0, einer), 0, t).enVerdeckt)).toHaveLength(2);
      expect(zeilenText(karte, stand, 0)).toBeUndefined(); // the three only once nothing is hidden
      expect(zeilenText(karte, allesAufdecken(karte, stand), 0)).toBe('go, went, gone');
    }
  });
});

describe('Level und Geschichten mit Wahl', () => {
  const karte = (en: string): Karte => ({ zeilen: [{ tokens: [{ en, de: en, wort: en }], sprechen: en }] });
  const frage = { tokens: [{ en: 'What?', de: 'Was?', wort: 'What' }], sprechen: 'What?' };
  const option = (en: string, ziel: string) => ({ zeile: { tokens: [{ en, de: en, wort: en }], sprechen: en }, ziel });
  const story: GeschichtsLevel = {
    name: 'S',
    verb: 'liest',
    art: 'geschichte',
    start: 'a',
    szenen: new Map([
      ['a', { id: 'a', karten: [karte('one'), karte('two')], wahl: { frage, optionen: [option('left', 'b'), option('right', 'c')] } }],
      ['b', { id: 'b', karten: [karte('dog')], weiter: 'd' }],
      ['c', { id: 'c', karten: [karte('cat')], wahl: { frage, optionen: [option('up', 'd'), option('down', 'd')] } }],
      ['d', { id: 'd', karten: [karte('end')] }],
    ]),
  };
  const was = (schritte: ReturnType<typeof geschichtsSchritte>) =>
    schritte.map((s) => (s.art === 'karte' ? s.karte.zeilen[0]?.sprechen : `wahl${s.gewaehlt ?? '?'}`));

  it('the story runs up to the first open choice, then along the reactions chosen', () => {
    expect(was(geschichtsSchritte(story, []))).toEqual(['one', 'two', 'wahl?']);
    expect(was(geschichtsSchritte(story, [0]))).toEqual(['one', 'two', 'wahl0', 'dog', 'end']);
    expect(was(geschichtsSchritte(story, [1]))).toEqual(['one', 'two', 'wahl1', 'cat', 'wahl?']);
    expect(was(geschichtsSchritte(story, [1, 0]))).toEqual(['one', 'two', 'wahl1', 'cat', 'wahl0', 'end']);
    expect(was(rundenSchritte(story, 7, [0]))).toEqual(['one', 'two', 'wahl0', 'dog', 'end']);
  });

  it('a new choice keeps the earlier ones and drops the later ones; the end is a card, never an open choice', () => {
    const schritte = geschichtsSchritte(story, [1, 0]);
    expect(waehlen(schritte, [1, 0], 4, 1)).toEqual([1, 1]);
    expect(waehlen(schritte, [1, 0], 2, 0)).toEqual([0]);
    expect(fertigNach(schritte, schritte.length - 1)).toBe(true);
    const offen = geschichtsSchritte(story, [1]);
    expect(fertigNach(offen, offen.length - 1)).toBe(false);
    expect(fertigNach(schritte, 1)).toBe(false);
  });

  it('every turn of a story is one person, choices too', () => {
    const schritte = geschichtsSchritte(story, [1, 0]);
    expect(schritte.map((_, i) => sprecher(['Max', 'Moritz'], i))).toEqual(['Max', 'Moritz', 'Max', 'Moritz', 'Max', 'Moritz']);
  });

  it('a card level gives its shuffled cards as steps', () => {
    const mal = kartenLevel('einmaleins');
    expect(rundenSchritte(mal, 42, []).map((s) => s.art === 'karte' && s.karte)).toEqual(kartenFuerRunde(mal, 42));
  });

  it('the level last used is remembered per exercise; junk and unknown levels start at level 1', () => {
    expect(levelLesen({ plus: 3, minus: 1 }, 'plus', 7)).toBe(3);
    expect(levelLesen({ plus: 9 }, 'plus', 7)).toBe(0);
    expect(levelLesen({ plus: -1 }, 'plus', 7)).toBe(0);
    expect(levelLesen({ plus: 2.5 }, 'plus', 7)).toBe(0);
    expect(levelLesen('kaputt', 'plus', 7)).toBe(0);
    expect(levelLesen(null, 'plus', 7)).toBe(0);
    expect(levelMerken({ minus: 1, kaputt: 'x' }, 'plus', 2)).toEqual({ minus: 1, plus: 2 });
    expect(levelMerken(undefined, 'plus', 0)).toEqual({ plus: 0 });
  });

  it('names each row of an explain card for a screen reader: the word, then the sentences 1…N', () => {
    // Regression: the word row was „Satz 1“, the sentences „So kannst du es erklären“, „Satz 3“, „Satz 4“…
    const level = uebung('erklaeren').level[0];
    const karte = level?.art === 'karten' ? level.karten[0] : undefined;
    if (!karte) throw new Error('keine Karte');
    const namen = karte.zeilen.map((_, z) => zeilenName(karte, z));
    expect(namen).toEqual(['Das Wort', ...karte.zeilen.slice(1).map((_, i) => `Satz ${i + 1}`)]);
    expect(karte.zeilen[1]?.label).toBe('So kannst du es erklären');
    expect(namen.length).toBeGreaterThan(2);
    const helfer = uebung('erklaeren').level[2];
    const mitHilfen = helfer?.art === 'karten' ? helfer.karten[0] : undefined;
    if (!mitHilfen) throw new Error('keine Karte');
    expect(mitHilfen.zeilen.map((_, z) => zeilenName(mitHilfen, z))).toEqual(['Das Wort', 'Hilfswörter']);
  });

  it('numbers „Satz N“ only among the rows without a name or label', () => {
    const zeile = (label?: string) => ({ tokens: [], ...(label ? { label } : {}) });
    const karte = { zeilen: [zeile(), zeile('Vorher'), zeile(), zeile()] };
    expect(karte.zeilen.map((_, z) => zeilenName(karte, z))).toEqual(['Satz 1', 'Vorher', 'Satz 2', 'Satz 3']);
  });

  it('the real Tabu climbs from whole sentences to all words forbidden (red)', () => {
    const zeilen = uebung('erklaeren').level.map((l) => (l.art === 'karten' ? (l.karten[0]?.zeilen ?? []) : []));
    expect(zeilen[0]?.some((z) => z.label === 'So kannst du es erklären')).toBe(true);
    expect(zeilen[0]?.some((z) => z.liste)).toBe(false);
    expect(zeilen[2]?.map((z) => z.label)).toEqual([undefined, 'Hilfswörter']);
    expect(zeilen[3]?.find((z) => z.verboten)?.tokens).toHaveLength(2);
    expect(zeilen[5]?.filter((z) => z.liste).every((z) => z.verboten)).toBe(true);
  });
});

describe('Tabu in der gemeinsamen Runde', () => {
  it('only the explaining child and the teacher see the card; the others never do', () => {
    const tabu = uebung('erklaeren').level[0] as RundenLevel;
    expect(tabu.art === 'karten' && tabu.geheim).toBe(true);
    expect(kartenVerborgen(tabu, false, false)).toBe(true);
    expect(kartenVerborgen(tabu, true, false)).toBe(false);
    expect(kartenVerborgen(tabu, false, true)).toBe(false);
    const gewoehnlich = uebung('zeitformen').level[0] as RundenLevel;
    expect(kartenVerborgen(gewoehnlich, false, false)).toBe(false);
  });
});

describe('Gespräche: ein geführter Dialog, das Gegenüber bekommt auch wieder Optionen', () => {
  const zeile = (en: string) => ({ tokens: [{ en, de: en, wort: en }], sprechen: en });
  const gespraech: GeschichtsLevel = {
    name: 'G',
    verb: 'spricht',
    art: 'geschichte',
    start: 'a1',
    rollen: { A: '🐱', B: '🐶' },
    szenen: new Map([
      ['a1', { id: 'a1', rolle: 'A', karten: [], wahl: { optionen: [{ zeile: zeile('Hello!'), ziel: 'b1' }, { zeile: zeile('Hi!'), ziel: 'b1' }] } }],
      ['b1', { id: 'b1', rolle: 'B', karten: [], wahl: { optionen: [{ zeile: zeile('How are you?'), ziel: 'a2' }, { zeile: zeile('Bye!') }] } }],
      ['a2', { id: 'a2', rolle: 'A', karten: [], wahl: { optionen: [{ zeile: zeile('Fine.') }, { zeile: zeile('Tired.') }] } }],
    ]),
  };

  it('each step is a choice for the next role; a line without a next step ends the conversation', () => {
    expect(geschichtsSchritte(gespraech, []).map((s) => s.art === 'wahl' && s.rolle)).toEqual(['A']);
    const kurz = geschichtsSchritte(gespraech, [1, 1]);
    expect(kurz.map((s) => s.art === 'wahl' && [s.rolle, s.gewaehlt, s.ende ?? false])).toEqual([
      ['A', 1, false],
      ['B', 1, true],
    ]);
    expect(fertigNach(kurz, 1)).toBe(true); // „Bye!“ ends it
    const lang = geschichtsSchritte(gespraech, [0, 0]);
    expect(lang).toHaveLength(3);
    expect(fertigNach(lang, 2)).toBe(false); // A still has to answer
    expect(fertigNach(geschichtsSchritte(gespraech, [0, 0, 1]), 2)).toBe(true);
  });

  it('a conversation reads strictly: steps without cards but with a choice, roles A or B, pictures for both', () => {
    const mit = (szene: unknown, rollen: unknown = { A: '🐱', B: '🐶' }) => ({
      titel: 'T',
      bereiche: [{ id: 'b', name: 'B', uebungen: [{ id: 'x', name: 'X', level: [{ name: 'G', verb: 'spricht', art: 'geschichte', start: 'a', szenen: [szene], rollen }] }] }],
    });
    const gut = { id: 'a', rolle: 'A', karten: [], wahl: { optionen: [{ zeile: zeile('Hi!') }, { zeile: zeile('Bye!') }] } };
    const l = datenLesen(mit(gut)).bereiche[0]?.uebungen[0]?.level[0];
    expect(l?.art === 'geschichte' && l.rollen).toEqual({ A: '🐱', B: '🐶' });
    expect(() => datenLesen(mit({ ...gut, rolle: 'C' }))).toThrow('Rolle ist A oder B');
    expect(() => datenLesen(mit(gut, { A: '🐱' }))).toThrow('Rollen ungültig');
    expect(() => datenLesen(mit({ id: 'a', karten: [] }))).toThrow('keine Karten'); // no cards and no choice
  });

  it('the real conversations: ten levels, two roles, the first step is role A', () => {
    const levels = uebung('gespraeche').level;
    expect(levels).toHaveLength(10);
    for (const l of levels) {
      expect(l.art === 'geschichte' && l.rollen && l.verb).toBe('spricht');
      const erster = l.art === 'geschichte' ? geschichtsSchritte(l, [])[0] : undefined;
      expect(erster?.art === 'wahl' && erster.rolle).toBe('A');
    }
  });

  it('every answer of the real conversations has pictures to tell it apart without reading', () => {
    const optionen = uebung('gespraeche').level.flatMap((l) =>
      l.art === 'geschichte' ? [...l.szenen.values()].flatMap((s) => s.wahl?.optionen ?? []) : [],
    );
    expect(optionen.length).toBeGreaterThan(600);
    expect(optionen.filter((o) => !o.bild)).toEqual([]);
  });
});


describe('Level names with English parts', () => {
  const geladen = datenLesen(roh);
  const alle = geladen.bereiche.flatMap((b) => b.uebungen.flatMap((u) => u.level));
  it('the parts joined are the name, and a story or conversation is named in English', () => {
    for (const l of alle) if (l.nameTeile) expect(l.nameTeile.map((t) => t.t).join('')).toBe(l.name);
    const bobo = alle.find((l) => l.name === 'Where is Bobo? – mit 2 Entscheidungen');
    expect(bobo?.nameTeile).toEqual([{ t: 'Where is Bobo?', en: true }, { t: ' – mit 2 Entscheidungen' }]);
    expect(alle.find((l) => l.name === 'Hello!')?.nameTeile).toEqual([{ t: 'Hello!', en: true }]);
  });
  it('parts that do not give the name are refused', () => {
    const kaputt = structuredClone(roh) as typeof roh;
    const erstes = kaputt.bereiche[0]?.uebungen[0]?.level[0] as { nameTeile?: unknown } | undefined;
    if (!erstes) throw new Error('kein Level');
    erstes.nameTeile = [{ t: 'anders', en: true }];
    expect(() => datenLesen(kaputt)).toThrow(/nameTeile/);
  });
});
