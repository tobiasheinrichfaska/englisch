import { afterEach, describe, expect, it, vi } from 'vitest';
import { namenSpeichern } from '../../src/io/namen';

const m = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  },
});
afterEach(() => m.clear());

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
