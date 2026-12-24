import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelLaden, levelSpeichern } from '../../src/io/level';

const m = new Map<string, string>();
let gesperrt = false; // Safari „Alle Cookies blockieren“: every access throws
let schreibenGesperrt = false; // storage full: reading works, writing throws
const pruefen = () => {
  if (gesperrt) throw new Error('SecurityError');
};
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => (pruefen(), m.get(k) ?? null),
    setItem: (k: string, v: string) => {
      pruefen();
      if (schreibenGesperrt) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k: string) => (pruefen(), void m.delete(k)),
  },
});
afterEach(() => {
  gesperrt = false;
  schreibenGesperrt = false;
  levelSpeichern('zuruecksetzen', 0); // a working save drops the page copy
  m.clear();
});

describe('levelSpeichern', () => {
  it('keeps each exercise its level in the storage', () => {
    levelSpeichern('plus', 2);
    levelSpeichern('zeitformen', 1);
    expect(levelLaden('plus', 5)).toBe(2);
    expect(levelLaden('zeitformen', 5)).toBe(1);
    expect(JSON.parse(m.get('englisch-level') ?? '{}')).toMatchObject({ plus: 2, zeitformen: 1 });
  });

  // Regression: with storage blocked the level fell back to level 1 when the exercise was opened again.
  it('keeps the levels as long as the page when the browser keeps nothing', () => {
    gesperrt = true;
    levelSpeichern('plus', 2);
    levelSpeichern('zeitformen', 1);
    expect(levelLaden('plus', 5)).toBe(2);
    expect(levelLaden('zeitformen', 5)).toBe(1);
  });

  it('prefers the page copy over older stored levels when only writing fails, until a save works again', () => {
    levelSpeichern('plus', 1);
    schreibenGesperrt = true;
    levelSpeichern('plus', 3);
    expect(levelLaden('plus', 5)).toBe(3);
    schreibenGesperrt = false;
    levelSpeichern('zeitformen', 2);
    expect(JSON.parse(m.get('englisch-level') ?? '{}')).toMatchObject({ plus: 3, zeitformen: 2 });
    expect(levelLaden('plus', 5)).toBe(3);
  });
});
