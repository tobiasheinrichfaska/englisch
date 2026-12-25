import { describe, expect, it } from 'vitest';
import { namenZusammen } from '../../../src/logic/uebungen/runde';

// Regression: a tab wrote its whole old list back, and children removed in another tab returned.
describe('namenZusammen (names changed while another tab changed them too)', () => {
  it('takes the change as it is when nothing else changed', () => {
    const neu = ['Tom'];
    expect(namenZusammen(['Mia', 'Tom'], ['Mia', 'Tom'], neu)).toBe(neu);
  });
  it('an added name joins the list stored now; removed children stay away', () => {
    expect(namenZusammen(['Lea'], ['Mia', 'Tom'], ['Mia', 'Tom', 'Ben'])).toEqual(['Lea', 'Ben']);
  });
  it('a removed name goes, the other tab\'s names stay', () => {
    expect(namenZusammen(['Mia', 'Tom', 'Lea'], ['Mia', 'Tom'], ['Tom'])).toEqual(['Tom', 'Lea']);
    expect(namenZusammen(['Mia', 'Lea'], ['Mia'], [])).toEqual(['Lea']);
  });
  it('the same name typed in both tabs is there once', () => {
    expect(namenZusammen(['Mia', 'lea'], ['Mia'], ['Mia', 'Lea'])).toEqual(['Mia', 'lea']);
  });
});
