import { describe, expect, it } from 'vitest';
import { losGehts, namenAendern, namenGeaendert, seiteStart, seitenAnsicht } from '../../../src/logic/uebungen/seite';

describe('exercise page: „Wer macht mit?“ and the round', () => {
  it('without names only „Wer macht mit?“ shows, no round yet', () => {
    expect(seitenAnsicht(seiteStart(0), 0)).toEqual({ namen: true, runde: false });
  });
  it('with stored names straight into the round', () => {
    expect(seitenAnsicht(seiteStart(2), 2)).toEqual({ namen: false, runde: true });
  });
  it('regression: „Namen ändern“ keeps the round (hidden), so card, choices and typed text stay', () => {
    const s = namenAendern(seiteStart(2));
    expect(seitenAnsicht(s, 2)).toEqual({ namen: true, runde: true });
    expect(seitenAnsicht(losGehts(s), 3)).toEqual({ namen: false, runde: true });
  });
  it('removing every name while changing them keeps the round too', () => {
    const s = namenGeaendert(namenAendern(seiteStart(1)), 0);
    expect(seitenAnsicht(s, 0)).toEqual({ namen: true, runde: true });
  });
  it('a list emptied from outside leads to „Wer macht mit?“ for good: the first name does not jump back', () => {
    const s = namenGeaendert(seiteStart(2), 0);
    expect(seitenAnsicht(s, 0)).toEqual({ namen: true, runde: true });
    expect(seitenAnsicht(namenGeaendert(s, 1), 1)).toEqual({ namen: true, runde: true });
  });
  it("regression: in a lesson „Los geht's“ with a typed name is not undone while the name is on its way", () => {
    // An iPad in a lesson only asks the teacher's device for the name: the list stays empty a moment.
    const los = losGehts(seiteStart(0));
    const unterwegs = namenGeaendert(los, 0);
    expect(seitenAnsicht(unterwegs, 0)).toEqual({ namen: true, runde: true });
    // The name arrives: the round shows without a second tap.
    expect(seitenAnsicht(namenGeaendert(unterwegs, 1), 1)).toEqual({ namen: false, runde: true });
  });
  it("a refused „Los geht's“ (list stays empty) and then a name edit: „Wer macht mit?“ stays when the name arrives", () => {
    // The page marks every edit on „Wer macht mit?“ with namenAendern (ui/uebungen/UebungSeite.tsx).
    const abgelehnt = namenGeaendert(losGehts(seiteStart(0)), 0);
    const dazu = namenAendern(abgelehnt);
    expect(seitenAnsicht(namenGeaendert(dazu, 1), 1)).toEqual({ namen: true, runde: true });
  });
  it('unchanged state is the same object (no render loop)', () => {
    const s = seiteStart(2);
    expect(namenGeaendert(s, 2)).toBe(s);
    const leer = seiteStart(0);
    expect(namenGeaendert(leer, 0)).toBe(leer);
  });
});
