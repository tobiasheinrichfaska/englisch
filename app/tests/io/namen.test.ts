import { afterEach, describe, expect, it, vi } from 'vitest';
import { geschichteLaden, geschichteSpeichern } from '../../src/io/geschichte';
import { namenLaden, namenSpeichern } from '../../src/io/namen';
import { namenNachgefuehrt } from '../../src/logic/uebungen/runde';

const m = new Map<string, string>();
let gesperrt = false; // Safari „Alle Cookies blockieren“: every access throws
const pruefen = () => {
  if (gesperrt) throw new Error('SecurityError');
};
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => (pruefen(), m.get(k) ?? null),
    setItem: (k: string, v: string) => (pruefen(), void m.set(k, v)),
    removeItem: (k: string) => (pruefen(), void m.delete(k)),
  },
});
afterEach(() => {
  gesperrt = false;
  namenSpeichern([]);
  m.clear();
});

describe('namenSpeichern and the shared story', () => {
  it('keeps the story while names remain, deletes it with the last name', () => {
    m.set('englisch-geschichte', '{"figuren":["Ada"],"eintraege":[]}');
    namenSpeichern(['Ada', 'Ben']);
    namenSpeichern(['Ada']);
    expect(m.has('englisch-geschichte')).toBe(true);
    expect(namenSpeichern([])).toBe(true);
    expect(m.has('englisch-namen')).toBe(false);
    expect(m.has('englisch-geschichte')).toBe(false);
  });
});

describe('names without storage', () => {
  // Regression: joining a lesson sent namenLaden() (empty with storage blocked) to the teacher's device, and the
  // host's first, still empty list then wiped the names typed on the iPad.
  it('live as long as the page and are what joining a lesson sends', () => {
    gesperrt = true;
    expect(namenSpeichern(['Mia', 'Tom'])).toBe(false);
    expect(namenLaden()).toEqual(['Mia', 'Tom']);
    // The host's first state shows no children at this iPad yet: the names stay.
    expect(namenNachgefuehrt([], undefined, namenLaden())).toBeUndefined();
  });

  it('are gone with the last name, and the story with them', () => {
    gesperrt = true;
    namenSpeichern(['Mia']);
    geschichteSpeichern({ figuren: ['Rex'], eintraege: [] });
    namenSpeichern([]);
    expect(namenLaden()).toEqual([]);
    expect(geschichteLaden(['Rex']).figuren).toEqual([]);
  });

  it('prefer the page copy over older stored names when only writing fails, until a save works again', () => {
    namenSpeichern(['Mia']);
    const setze = window.localStorage.setItem;
    window.localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    try {
      expect(namenSpeichern(['Mia', 'Tom'])).toBe(false);
      expect(namenLaden()).toEqual(['Mia', 'Tom']);
    } finally {
      window.localStorage.setItem = setze;
    }
    expect(namenSpeichern(['Ben'])).toBe(true);
    expect(namenLaden()).toEqual(['Ben']);
  });
});
