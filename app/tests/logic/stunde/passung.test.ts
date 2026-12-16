import { describe, expect, it } from 'vitest';
import { schrittFehlt, unterRand } from '../../../src/logic/stunde/passung';

describe('schrittFehlt', () => {
  it('is false for a card this device has', () => {
    expect(schrittFehlt(['a', 'b', 'c'], 0)).toBe(false);
    expect(schrittFehlt(['a', 'b', 'c'], 2)).toBe(false);
  });

  it('is true when the host is further than this device\'s data (other app version)', () => {
    expect(schrittFehlt(['a', 'b', 'c'], 3)).toBe(true);
    expect(schrittFehlt([], 0)).toBe(true);
    expect(schrittFehlt(['a'], -1)).toBe(true);
    expect(schrittFehlt(['a'], Number.NaN)).toBe(true);
  });
});

describe('unterRand', () => {
  it('never goes below the old padding and adds the safe area', () => {
    expect(unterRand(16)).toBe('max(16px, env(safe-area-inset-bottom))');
    expect(unterRand(40)).toBe('max(40px, env(safe-area-inset-bottom))');
  });
});
