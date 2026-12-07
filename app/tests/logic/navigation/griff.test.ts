import { describe, expect, it } from 'vitest';
import { darfGreifen, istGriffFinger } from '../../../src/logic/navigation/rad';

describe('wheel grip with several fingers', () => {
  it('a second finger cannot take a wheel while one is held', () => {
    expect(darfGreifen(null)).toBe(true);
    expect(darfGreifen({ id: 1 })).toBe(false);
  });

  it('only the holding finger moves, releases or cancels the grip', () => {
    expect(istGriffFinger({ id: 1 }, 1)).toBe(true);
    expect(istGriffFinger({ id: 1 }, 2)).toBe(false);
    expect(istGriffFinger(null, 1)).toBe(false);
  });
});
