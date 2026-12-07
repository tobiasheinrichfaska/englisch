import { describe, expect, it } from 'vitest';
import { SCHRITT_SPERRE_MS, schrittErlaubt } from '../../../src/logic/navigation/entprellen';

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
});
