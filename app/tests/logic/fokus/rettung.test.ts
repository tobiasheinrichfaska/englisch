import { describe, expect, it } from 'vitest';
import { FRIST_MS, ersteFreie, fokusEntscheid, haltOhneDruck, naechsteFreie, neuFreigegeben, ohneDruckRetten, zielOhneDruck, type FokusLage } from '../../../src/logic/fokus/rettung';

const lage = (teil: Partial<FokusLage>): FokusLage => ({
  vergangenMs: 40,
  aufSeite: false,
  aufKnopf: true,
  knopfVerbunden: true,
  knopfGesperrt: false,
  ...teil,
});

describe('fokusEntscheid', () => {
  it('rescues when the focus fell to the page after the press', () => {
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, knopfVerbunden: false }))).toBe('retten');
  });

  it('rescues when the pressed button is still focused but gone or disabled', () => {
    expect(fokusEntscheid(lage({ knopfVerbunden: false }))).toBe('retten');
    expect(fokusEntscheid(lage({ knopfGesperrt: true }))).toBe('retten');
  });

  it('waits while the pressed button is still focused and usable', () => {
    expect(fokusEntscheid(lage({}))).toBe('warten');
  });

  it('leaves the focus alone when the page moved it to another element', () => {
    expect(fokusEntscheid(lage({ aufKnopf: false }))).toBe('fertig');
  });

  it('does not touch the focus later than the frist (an update from another device)', () => {
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, vergangenMs: FRIST_MS + 1 }))).toBe('fertig');
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, vergangenMs: FRIST_MS }))).toBe('retten');
  });
});


describe('naechsteFreie', () => {
  it('takes the next free control after the pressed one', () => {
    expect(naechsteFreie([true, false, true, true], 1, true)).toBe(2);
    expect(naechsteFreie([true, true, true], 0, false)).toBe(1);
  });

  it('in a group of choices falls back to the nearest free one before it, then to nothing', () => {
    expect(naechsteFreie([true, false, true, false], 3, true)).toBe(2);
    expect(naechsteFreie([true, true, false], 2, true)).toBe(1); // wrong last picture: an earlier choice
    expect(naechsteFreie([false, false], 1, true)).toBeUndefined();
    expect(naechsteFreie([], 0, true)).toBeUndefined();
  });

  it('elsewhere never goes back to a control before the pressed one', () => {
    expect(naechsteFreie([true, false], 1, false)).toBeUndefined(); // „◀ Zurück“ before a disabled „Weiter“
    expect(naechsteFreie([true, false, true], 1, false)).toBe(2);
    expect(naechsteFreie([true, false, false], 1, false)).toBeUndefined(); // „Level 1“ before a vanished „Los ▶“
  });

  it('a vanished button keeps its place in the group as it stood at the press', () => {
    expect(naechsteFreie([true, false, true], 1, true)).toBe(2); // middle name removed: the next one
    expect(naechsteFreie([true, true, false], 2, true)).toBe(1); // last name removed: the one before
  });
});

describe('neuFreigegeben', () => {
  it('finds a control that could not be used at the press and can now', () => {
    expect(neuFreigegeben([true, false, false], [false, false, true])).toBe(2);
    expect(neuFreigegeben([false, true], [true, true])).toBe(0);
  });

  it('ignores controls that stay unusable, were usable before, or are new', () => {
    expect(neuFreigegeben([true, false], [true, false])).toBeUndefined();
    expect(neuFreigegeben([true, true], [true, true])).toBeUndefined();
    expect(neuFreigegeben([undefined, undefined], [true, true])).toBeUndefined();
  });

  it('ignores a control of a moving row that woke up as a side effect (R78-S1: „Tom früher“ after removing the reader)', () => {
    expect(neuFreigegeben([false, false], [true, false], [true, false])).toBeUndefined();
    expect(neuFreigegeben([false, false], [true, true], [true, false])).toBe(1);
  });
});

describe('ersteFreie', () => {
  it('takes the first usable explicit target (the first coin of the coin group, the name field)', () => {
    expect(ersteFreie([true, true])).toBe(0);
    expect(ersteFreie([false, true, true])).toBe(1);
  });

  it('is undefined when no target is usable or there is none: the area takes the focus', () => {
    expect(ersteFreie([false, false])).toBeUndefined();
    expect(ersteFreie([])).toBeUndefined();
  });
});

describe('haltOhneDruck (R86-T1..T3: a focus lost without a press)', () => {
  it('takes the nearest area, labelled group or page that is still there', () => {
    expect(haltOhneDruck([{ art: undefined, da: false }, { art: 'gruppe', da: true }, { art: 'seite', da: true }])).toBe(1);
    expect(haltOhneDruck([{ art: 'gruppe', da: false }, { art: undefined, da: true }, { art: 'seite', da: true }])).toBe(2);
    expect(haltOhneDruck([{ art: 'bereich', da: true }, { art: 'seite', da: true }])).toBe(0);
  });

  it('leaves a swapped page alone: when the page itself went, nothing outside it takes the focus', () => {
    expect(haltOhneDruck([{ art: 'gruppe', da: false }, { art: 'seite', da: false }, { art: 'bereich', da: true }])).toBeUndefined();
    expect(haltOhneDruck([{ art: undefined, da: true }])).toBeUndefined();
    expect(haltOhneDruck([])).toBeUndefined();
  });
});

describe('ohneDruckRetten', () => {
  const lage = { druckLaeuft: false, eigen: false, weg: true, aufSeite: true, aufIhm: false };
  it('moves a focus that fell to the page because its control went or was disabled', () => {
    expect(ohneDruckRetten(lage)).toBe(true);
    expect(ohneDruckRetten({ ...lage, aufSeite: false, aufIhm: true })).toBe(true);
  });

  it('leaves it to the rescue of a press, to a region that handles it, and to a person who moved it away', () => {
    expect(ohneDruckRetten({ ...lage, druckLaeuft: true })).toBe(false);
    expect(ohneDruckRetten({ ...lage, eigen: true })).toBe(false);
    expect(ohneDruckRetten({ ...lage, weg: false })).toBe(false);
    expect(ohneDruckRetten({ ...lage, aufSeite: false })).toBe(false);
  });
});

describe('zielOhneDruck', () => {
  it('gives the focus back to the control when it is usable again, else to the nearest region', () => {
    const kette = [{ art: 'gruppe' as const, da: true }];
    expect(zielOhneDruck(true, kette)).toBe('selbst');
    expect(zielOhneDruck(false, kette)).toBe(0);
    expect(zielOhneDruck(false, [{ art: 'seite' as const, da: false }])).toBeUndefined();
  });
});
