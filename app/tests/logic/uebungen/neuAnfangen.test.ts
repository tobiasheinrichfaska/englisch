import { describe, expect, it } from 'vitest';
import { neuAnfangenFragen } from '../../../src/logic/uebungen/seite';

describe('neuAnfangenFragen (the question before the Level button resets a round)', () => {
  it('does not ask on the first step when nothing was touched', () => {
    expect(neuAnfangenFragen(0)).toBe(false);
  });
  it('asks once a later step is reached', () => {
    expect(neuAnfangenFragen(1)).toBe(true);
    expect(neuAnfangenFragen(7)).toBe(true);
  });
  it('asks on the first step when the child already chose or uncovered something', () => {
    expect(neuAnfangenFragen(0, true)).toBe(true);
  });
});
