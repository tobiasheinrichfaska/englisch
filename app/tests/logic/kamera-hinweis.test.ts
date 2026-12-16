import { describe, expect, it } from 'vitest';
import { kameraHinweis } from '../../src/logic/netz/kamera-hinweis';

// The first invitation clears the hint unless told to keep it; otherwise the camera reason never showed.
describe('kameraHinweis', () => {
  it('keeps the reason next to the first invitation when the camera is not usable', () => {
    const r = kameraHinweis('Die Kamera ist hier nicht erlaubt.');
    expect(r.hinweis).toBe('Die Kamera ist hier nicht erlaubt. Die Antwort des iPads kann dann als Text eingefügt werden.');
    expect(r.hinweisBehalten).toBe(true);
  });
  it('shows nothing and clears nothing special when the camera works', () => {
    expect(kameraHinweis()).toEqual({ hinweisBehalten: false });
  });
});
