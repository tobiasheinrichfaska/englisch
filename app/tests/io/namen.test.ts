import { afterEach, describe, expect, it, vi } from 'vitest';
import { geschichteLaden, geschichteSchreiber, geschichteSpeichern } from '../../src/io/geschichte';
import { geschichteOhneKinder, namenLaden, namenSpeichern, namenVomLehrergeraet } from '../../src/io/namen';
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
    namenSpeichern(['Ada', 'Ben']);
    m.set('englisch-geschichte', '{"figuren":["Ada"],"eintraege":[]}');
    namenSpeichern(['Ada']);
    expect(m.has('englisch-geschichte')).toBe(true);
    expect(namenSpeichern([])).toBe(true);
    expect(m.has('englisch-namen')).toBe(false);
    expect(m.has('englisch-geschichte')).toBe(false);
  });
});

describe('the teacher\'s device takes the last child off this iPad (R103-U1)', () => {
  const zeile = (von: string) => ({ art: 'rede', figur: 'Rex', text: 'Woof!', von }) as const;
  const geschichte = () => geschichteSpeichern({ figuren: ['Rex'], eintraege: [zeile('Mia')] });

  for (const ohne of [false, true]) {
    describe(ohne ? 'storage off' : 'storage on', () => {
      it('the names go, the story waits for the child to come back', () => {
        gesperrt = ohne;
        namenSpeichern(['Mia']);
        geschichte();
        namenVomLehrergeraet([]);
        expect(namenLaden()).toEqual([]);
        expect(geschichteSchreiber()).toEqual(['Mia']);
        namenVomLehrergeraet(['Tom', 'Mia']);
        expect(geschichteSchreiber()).toEqual(['Mia']);
      });

      it('other children do not get it', () => {
        gesperrt = ohne;
        namenSpeichern(['Mia']);
        geschichte();
        namenVomLehrergeraet([]);
        namenVomLehrergeraet(['Tom']);
        expect(namenLaden()).toEqual(['Tom']);
        expect(geschichteLaden(['Rex'])).toEqual({ figuren: [], eintraege: [] });
        geschichte();
        namenVomLehrergeraet([]);
        namenSpeichern(['Zoe']); // typed here, e.g. in a second window outside the lesson
        expect(geschichteSchreiber()).toEqual([]);
      });

      it('once the lesson is over for an iPad without names it goes; with names it stays', () => {
        gesperrt = ohne;
        namenSpeichern(['Mia']);
        geschichte();
        geschichteOhneKinder();
        expect(geschichteSchreiber()).toEqual(['Mia']);
        namenVomLehrergeraet([]);
        geschichteOhneKinder();
        expect(geschichteSchreiber()).toEqual([]);
      });
    });
  }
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
