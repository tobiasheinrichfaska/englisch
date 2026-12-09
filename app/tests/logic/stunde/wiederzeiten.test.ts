import { describe, expect, it } from 'vitest';
import { LANGE_WEG_MS, langeWeg } from '../../../src/logic/stunde/wiederzeiten';

describe('langeWeg', () => {
  it('is false when the page was not hidden', () => {
    expect(langeWeg(undefined, 1e9)).toBe(false);
  });
  it('counts a clock set back as long gone', () => {
    expect(langeWeg(5000, 1000)).toBe(true);
  });
  it('is false for a short pause and true from LANGE_WEG_MS on', () => {
    expect(langeWeg(1000, 1000 + LANGE_WEG_MS - 1)).toBe(false);
    expect(langeWeg(1000, 1000 + LANGE_WEG_MS)).toBe(true);
  });
});
