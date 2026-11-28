import { describe, expect, it } from 'vitest';
import { namenNachgefuehrt } from '../../../src/logic/uebungen/runde';

describe('namenNachgefuehrt (the names an iPad shows during and after a lesson)', () => {
  it('keeps the stored names while the host has not answered yet', () => {
    expect(namenNachgefuehrt([], undefined, ['Mia'])).toBeUndefined();
  });
  it('regression: back in a lesson whose host took all children off this iPad, the old list goes too', () => {
    expect(namenNachgefuehrt([], undefined, [])).toEqual({ zuletzt: '', lokal: [] });
    expect(namenNachgefuehrt([], '', [])).toBeUndefined(); // once: no render loop
  });
  it('takes over what the host holds', () => {
    expect(namenNachgefuehrt(['Mia'], undefined)).toEqual({ zuletzt: 'Mia', lokal: ['Mia'] });
    expect(namenNachgefuehrt(['Mia'], 'Mia')).toBeUndefined();
  });
  it('regression: removing the last child leaves an empty list, not the old name', () => {
    expect(namenNachgefuehrt([], 'Mia')).toEqual({ zuletzt: '', lokal: [] });
  });
  it('after the lesson the names stay, and the next lesson starts fresh', () => {
    expect(namenNachgefuehrt(undefined, 'Mia')).toEqual({ zuletzt: undefined });
    expect(namenNachgefuehrt(undefined, undefined)).toBeUndefined();
  });
});
