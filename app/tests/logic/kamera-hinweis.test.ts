import { describe, expect, it } from 'vitest';
import { kameraHinweis } from '../../src/logic/netz/kamera-hinweis';

describe('kameraHinweis', () => {
  it('names the reason and the way without the camera', () => {
    expect(kameraHinweis('Die Kamera ist hier nicht erlaubt.')).toBe(
      'Die Kamera ist hier nicht erlaubt. Die Antwort des iPads kann dann als Text eingefügt werden.',
    );
  });
  it('says nothing when the camera works', () => {
    expect(kameraHinweis()).toBeUndefined();
  });
});
