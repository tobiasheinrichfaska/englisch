import { describe, expect, it } from 'vitest';
import { feldfarbe } from '../../../src/ui/navigation/farben';

describe('feldfarbe', () => {
  // color-mix() is Safari 16.2; below it the declaration is dropped and a field shows no colour (browser floor 15.4).
  it('darkens by computing, without color-mix', () => {
    expect(feldfarbe('#e0481f', 0)).toBe('#e0481f');
    expect(feldfarbe('#e0481f', 1)).toBe('#bc3c1a');
    expect(feldfarbe('#ffffff', 2)).toBe('#b3b3b3');
    for (const i of [0, 1, 2, 3, 4]) expect(feldfarbe('#2563c9', i)).not.toContain('color-mix');
  });
});
