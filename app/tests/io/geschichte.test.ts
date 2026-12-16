import { afterEach, describe, expect, it, vi } from 'vitest';
import { geschichteSpeichern } from '../../src/io/geschichte';

const m = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  },
});
afterEach(() => m.clear());

const EINTRAG = { art: 'beschreibung', text: 'It is sunny.', von: 'Kind 1' } as const;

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
