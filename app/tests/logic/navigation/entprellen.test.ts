import { describe, expect, it } from 'vitest';
import {
  SCHRITT_SPERRE_MS,
  schrittErlaubt,
  schrittVersuch,
  wiederholteTaste,
  type Stempel,
} from '../../../src/logic/navigation/entprellen';

describe('schrittErlaubt', () => {
  it('allows the first change', () => {
    expect(schrittErlaubt(null, 0)).toBe(true);
  });
  it('refuses a second tap right after the first (double tap)', () => {
    expect(schrittErlaubt(1000, 1000)).toBe(false);
    expect(schrittErlaubt(1000, 1000 + SCHRITT_SPERRE_MS - 1)).toBe(false);
  });
  it('allows the next change once the window is over', () => {
    expect(schrittErlaubt(1000, 1000 + SCHRITT_SPERRE_MS)).toBe(true);
    expect(schrittErlaubt(1000, 5000)).toBe(true);
  });
  it('does not block for good when the clock went backwards', () => {
    expect(schrittErlaubt(5000, 100)).toBe(true);
  });
  // Pinned: 0 would let a double tap skip a step again; far more would swallow real taps (one per card, > 1 s apart).
  it('uses a window of 350 ms by default', () => {
    expect(SCHRITT_SPERRE_MS).toBe(350);
    expect(schrittErlaubt(0, 349)).toBe(false);
    expect(schrittErlaubt(0, 350)).toBe(true);
  });
});

describe('schrittVersuch', () => {
  it('a stamp shared by two rounds refuses the first step of the round mounted after a level jump', () => {
    const stempel: Stempel = { letzte: null };
    // The jump to the next level stamps (no check); the new round's first step 120 ms later is refused.
    expect(schrittVersuch(stempel, false, 1000)).toBe(true);
    expect(schrittVersuch(stempel, true, 1120)).toBe(false);
    expect(schrittVersuch(stempel, true, 1000 + SCHRITT_SPERRE_MS)).toBe(true);
  });
  it('a refused change does not move the stamp', () => {
    const stempel: Stempel = { letzte: 1000 };
    expect(schrittVersuch(stempel, true, 1100)).toBe(false);
    expect(stempel.letzte).toBe(1000);
  });
  it('a stamp of its own never blocks another one', () => {
    const a: Stempel = { letzte: 1000 };
    const b: Stempel = { letzte: null };
    expect(schrittVersuch(a, false, 1000)).toBe(true);
    expect(schrittVersuch(b, true, 1001)).toBe(true);
  });
});

describe('wiederholteTaste', () => {
  it('drops the repeats of Enter and Space only', () => {
    expect(wiederholteTaste({ repeat: true, key: 'Enter' })).toBe(true);
    expect(wiederholteTaste({ repeat: true, key: ' ' })).toBe(true);
    expect(wiederholteTaste({ repeat: false, key: 'Enter' })).toBe(false);
    expect(wiederholteTaste({ repeat: true, key: 'ArrowRight' })).toBe(false);
  });
});
