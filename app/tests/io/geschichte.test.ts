import { afterEach, describe, expect, it, vi } from 'vitest';
import { geschichteLaden, geschichteNurAufDerSeite, geschichteSchreiber, geschichteSpeichern, geschichteVergessen } from '../../src/io/geschichte';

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
  geschichteVergessen();
  m.clear();
});

const EINTRAG = { art: 'beschreibung', text: 'It is sunny.', von: 'Kind 1' } as const;

describe('geschichteSchreiber', () => {
  it('names who wrote lines, once each; nobody without a line or with a broken entry', () => {
    geschichteSpeichern({ figuren: ['Tom'], eintraege: [EINTRAG, { ...EINTRAG, von: 'Mia' }, EINTRAG] });
    expect(geschichteSchreiber()).toEqual(['Kind 1', 'Mia']);
    geschichteSpeichern({ figuren: ['Tom'], eintraege: [] });
    expect(geschichteSchreiber()).toEqual([]);
    for (const kaputt of ['{', 'null', '{"eintraege":5}', '{"eintraege":[null,{"von":7}]}']) {
      m.set('englisch-geschichte', kaputt);
      expect(geschichteSchreiber(), kaputt).toEqual([]);
    }
  });
});

describe('geschichteSpeichern', () => {
  it('deletes the stored story when it has neither characters nor lines', () => {
    m.set('englisch-geschichte', 'alt');
    expect(geschichteSpeichern({ figuren: [], eintraege: [] })).toBe(true);
    expect(m.has('englisch-geschichte')).toBe(false);
  });

  it('keeps a story that has only characters', () => {
    geschichteSpeichern({ figuren: ['Tom'], eintraege: [] });
    expect(JSON.parse(m.get('englisch-geschichte') ?? 'null')).toEqual({ figuren: ['Tom'], eintraege: [] });
  });

  it('keeps a story that has only lines', () => {
    geschichteSpeichern({ figuren: [], eintraege: [EINTRAG] });
    expect(JSON.parse(m.get('englisch-geschichte') ?? 'null')).toEqual({ figuren: [], eintraege: [EINTRAG] });
  });
});

describe('story without storage', () => {
  // Regression: a level tap remounts the writing round, which loaded the story again from the blocked storage and lost it.
  it('lives as long as the page when the browser keeps nothing', () => {
    gesperrt = true;
    expect(geschichteSpeichern({ figuren: ['Tom'], eintraege: [EINTRAG] })).toBe(false);
    expect(geschichteLaden(['Tom', 'Mia'])).toEqual({ figuren: ['Tom'], eintraege: [EINTRAG] });
    expect(geschichteNurAufDerSeite()).toBe(true);
  });

  it('is gone after „Neue Geschichte“ (forgetting) also without storage', () => {
    gesperrt = true;
    geschichteSpeichern({ figuren: [], eintraege: [EINTRAG] });
    geschichteVergessen();
    expect(geschichteLaden(['Tom'])).toEqual({ figuren: [], eintraege: [] });
    expect(geschichteNurAufDerSeite()).toBe(false);
  });

  it('prefers the page copy over an older stored story when only writing fails (storage full)', () => {
    geschichteSpeichern({ figuren: [], eintraege: [EINTRAG] });
    const voll = window.localStorage.setItem;
    window.localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    try {
      const zwei = [EINTRAG, { ...EINTRAG, text: 'It rains.' }];
      expect(geschichteSpeichern({ figuren: [], eintraege: zwei })).toBe(false);
      expect(geschichteLaden([]).eintraege).toEqual(zwei);
    } finally {
      window.localStorage.setItem = voll;
    }
    // Storage works again: the next save goes there and the page copy is dropped.
    expect(geschichteSpeichern({ figuren: [], eintraege: [EINTRAG] })).toBe(true);
    expect(geschichteNurAufDerSeite()).toBe(false);
    expect(geschichteLaden([]).eintraege).toEqual([EINTRAG]);
  });
});
