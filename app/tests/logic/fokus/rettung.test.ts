import { describe, expect, it } from 'vitest';
import { FRIST_MS, fokusEntscheid, naechsteFreie, type FokusLage } from '../../../src/logic/fokus/rettung';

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
    expect(naechsteFreie([true, false, true, true], 1)).toBe(2);
    expect(naechsteFreie([true, true, true], 0)).toBe(1);
  });

  it('falls back to the nearest free one before it, then to nothing', () => {
    expect(naechsteFreie([true, false, true, false], 3)).toBe(2);
    expect(naechsteFreie([false, false], 1)).toBeUndefined();
    expect(naechsteFreie([], 0)).toBeUndefined();
  });

  it('takes the first free control when the pressed one is gone', () => {
    expect(naechsteFreie([false, true, true], -1)).toBe(1);
  });
});

describe('naechsteFreie', () => {
  it('takes the next free control after the pressed one', () => {
    expect(naechsteFreie([true, false, true, true], 1)).toBe(2);
    expect(naechsteFreie([true, true, true], 0)).toBe(1);
  });

  it('falls back to the nearest free one before it, then to nothing', () => {
    expect(naechsteFreie([true, false, true, false], 3)).toBe(2);
    expect(naechsteFreie([false, false], 1)).toBeUndefined();
    expect(naechsteFreie([], 0)).toBeUndefined();
  });

  it('takes the first free control when the pressed one is gone', () => {
    expect(naechsteFreie([false, true, true], -1)).toBe(1);
  });
});

describe('naechsteFreie with nurDanach', () => {
  it('never goes back to a control before the pressed one that stayed in place', () => {
    expect(naechsteFreie([true, false], 1, true)).toBeUndefined();
    expect(naechsteFreie([true, false, true], 1, true)).toBe(2);
  });
});
