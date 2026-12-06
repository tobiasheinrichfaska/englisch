import { describe, expect, it } from 'vitest';
import { tippWirkt, type FussLage, type Tipp } from '../../../src/logic/fokus/tipp';

const vorher: FussLage = { karte: 2, vorgelesen: false, leser: undefined };
const tipp = (knopf: Tipp['knopf']): Tipp => ({ knopf, bis: 1000, vorher });

describe('tippWirkt', () => {
  it('accepts the change the tapped button causes', () => {
    expect(tippWirkt(tipp('weiter'), { ...vorher, karte: 3 }, 10)).toBe(true);
    expect(tippWirkt(tipp('zurueck'), { ...vorher, karte: 1 }, 10)).toBe(true);
    expect(tippWirkt(tipp('vorgelesen'), { ...vorher, vorgelesen: true }, 10)).toBe(true);
    expect(tippWirkt(tipp('schnappen'), { ...vorher, leser: 'k1' }, 10)).toBe(true);
  });

  it('rejects a change that is none of the tap (refused tap, another device)', () => {
    expect(tippWirkt(tipp('weiter'), vorher, 10)).toBe(false);
    expect(tippWirkt(tipp('vorgelesen'), { ...vorher, karte: 3 }, 10)).toBe(false);
    expect(tippWirkt(tipp('vorgelesen'), { ...vorher, leser: 'k1' }, 10)).toBe(false);
    expect(tippWirkt(tipp('schnappen'), { ...vorher, karte: 3, vorgelesen: true }, 10)).toBe(false);
    expect(tippWirkt(tipp('schnappen'), { ...vorher, leser: undefined }, 10)).toBe(false);
  });

  it('rejects an expired tap', () => {
    expect(tippWirkt(tipp('weiter'), { ...vorher, karte: 3 }, 1001)).toBe(false);
  });
});
