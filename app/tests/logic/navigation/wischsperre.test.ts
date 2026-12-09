import { describe, expect, it } from 'vitest';
import { wischGesperrt } from '../../../src/logic/navigation/wischsperre';

describe('wischGesperrt', () => {
  it('blocks the page swipe while a draft is typed', () => {
    expect(wischGesperrt('The dog is')).toBe(true);
    expect(wischGesperrt('  x ')).toBe(true);
  });
  it('lets an empty or blank draft swipe', () => {
    expect(wischGesperrt('')).toBe(false);
    expect(wischGesperrt(' \n\t')).toBe(false);
  });
});
