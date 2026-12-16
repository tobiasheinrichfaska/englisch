import { describe, expect, it } from 'vitest';
import {
  MAX_EINTRAEGE,
  MAX_TEXT,
  anhaengen,
  uebernehmen,
  eintragPruefen,
  gueltigeFigur,
  einfuegen,
  geschichteLesen,
  zeileAlsText,
  type Eintrag,
} from '../../../src/logic/schreiben/geschichte';

const FIGUREN = ['Mia', 'Rex'];

describe('Geschichten schreiben (reihum, Beschreibung oder wörtliche Rede)', () => {
  it('a description is trimmed text; speech needs one of the characters of the story', () => {
    expect(eintragPruefen('beschreibung', '  It is   a sunny day. ', 'Max', undefined, FIGUREN)).toEqual({
      ok: true,
      eintrag: { art: 'beschreibung', text: 'It is a sunny day.', von: 'Max' },
    });
    expect(eintragPruefen('rede', 'Woof!', 'Moritz', 'Rex', FIGUREN)).toEqual({
      ok: true,
      eintrag: { art: 'rede', figur: 'Rex', text: 'Woof!', von: 'Moritz' },
    });
    expect(eintragPruefen('rede', 'Woof!', 'Moritz', undefined, FIGUREN)).toEqual({ ok: false, fehler: 'Wer sagt das? Bitte eine Figur antippen.' });
    expect(eintragPruefen('rede', 'Hi', 'Moritz', 'Draco', FIGUREN).ok).toBe(false);
    expect(eintragPruefen('beschreibung', '   ', 'Max', undefined, FIGUREN)).toEqual({ ok: false, fehler: 'Bitte zuerst etwas auf Englisch schreiben.' });
    expect(eintragPruefen('beschreibung', 'x'.repeat(MAX_TEXT + 1), 'Max', undefined, FIGUREN).ok).toBe(false);
    expect(eintragPruefen('beschreibung', 'x'.repeat(MAX_TEXT), 'Max', undefined, FIGUREN).ok).toBe(true);
  });

  it('a starter tapped in adds its words and room to go on; a word gets a space before it when needed', () => {
    expect(einfuegen('', 'It is …')).toBe('It is ');
    expect(einfuegen('It is ', 'sunny')).toBe('It is sunny');
    expect(einfuegen('It is sunny.', 'Then …')).toBe('It is sunny. Then ');
    expect(einfuegen('Hello', 'Look!')).toBe('Hello Look!');
    expect(einfuegen('Hi', '…')).toBe('Hi');
    // Regression: „Where is …?“ put its question mark before the gap („Where is ? “).
    expect(einfuegen('', 'Where is …?')).toBe('Where is ');
    expect(einfuegen('Look!', 'Where is …?')).toBe('Look! Where is ');
  });

  it('speech reads with the name and quotes', () => {
    expect(zeileAlsText({ art: 'rede', figur: 'Rex', text: 'Woof!', von: 'Max' })).toBe('Rex: “Woof!”');
    expect(zeileAlsText({ art: 'beschreibung', text: 'It is late.', von: 'Max' })).toBe('It is late.');
  });

  it('the story never grows beyond its limit', () => {
    const eins: Eintrag = { art: 'beschreibung', text: 'Hi.', von: 'Max' };
    const voll = Array.from({ length: MAX_EINTRAEGE }, () => eins);
    expect(anhaengen(voll, eins)).toHaveLength(MAX_EINTRAEGE);
    expect(anhaengen([], eins)).toEqual([eins]);
  });

  it('a stored story is read with the typing rules: unknown characters and broken lines drop out', () => {
    const gespeichert = {
      figuren: ['Rex', 'Unbekannt', 'Mia'],
      eintraege: [
        { art: 'beschreibung', text: 'It is late.', von: 'Max' },
        { art: 'rede', figur: 'Rex', text: 'Woof!', von: 'Moritz' },
        { art: 'rede', figur: 'Draco', text: 'Roar!', von: 'Max' },
        { art: 'gedicht', text: 'x', von: 'Max' },
        { art: 'beschreibung', text: '   ', von: 'Max' },
        'kaputt',
      ],
    };
    expect(geschichteLesen(gespeichert, FIGUREN)).toEqual({
      figuren: ['Mia', 'Rex'],
      eintraege: [
        { art: 'beschreibung', text: 'It is late.', von: 'Max' },
        { art: 'rede', figur: 'Rex', text: 'Woof!', von: 'Moritz' },
      ],
    });
    expect(geschichteLesen(null, FIGUREN)).toEqual({ figuren: [], eintraege: [] });
    expect(geschichteLesen('kaputt', FIGUREN)).toEqual({ figuren: [], eintraege: [] });
  });
});

describe('uebernehmen', () => {
  it('regression: a full story refuses the line with a reason, so the page can keep the typed text', () => {
    const e: Eintrag = { art: 'beschreibung', text: 'It is hot.', von: 'Mia' };
    const voll = Array.from({ length: MAX_EINTRAEGE }, () => e);
    expect(uebernehmen(voll, e)).toEqual({ ok: false, fehler: expect.stringContaining('voll') });
    expect(uebernehmen([], e)).toEqual({ ok: true, eintraege: [e] });
  });
});


describe('gueltigeFigur', () => {
  it('keeps a speaker who is still in the story', () => {
    expect(gueltigeFigur('Tom', ['Tom', 'Mia'])).toBe('Tom');
  });
  it('drops a speaker removed from the story, so the label and the check agree', () => {
    expect(gueltigeFigur('Mia', ['Tom'])).toBeUndefined();
    expect(gueltigeFigur(undefined, ['Tom'])).toBeUndefined();
  });
});
