import { describe, expect, it } from 'vitest';
import { scrollVerhalten } from '../../../src/logic/uebungen/bewegung';

describe('scrollVerhalten', () => {
  it('does not animate when reduced motion is asked for', () => {
    expect(scrollVerhalten(true)).toBe('auto');
  });
  it('scrolls smoothly otherwise', () => {
    expect(scrollVerhalten(false)).toBe('smooth');
  });
});
