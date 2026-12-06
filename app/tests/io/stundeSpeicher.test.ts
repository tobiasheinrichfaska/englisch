import { afterEach, describe, expect, it, vi } from 'vitest';
import { ausweisLaden, rueckwegLaden, sicherungLaden } from '../../src/io/stundeSpeicher';
import { MAX_ALTER_MS } from '../../src/logic/stunde/wieder';

const m = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  },
});
afterEach(() => m.clear());

const JETZT = 1_800_000_000_000;
const AUSWEIS = { kennung: 'abcdefgh', ich: 'ijklmnop', name: 'iPad 2', gastgeber: 'qrstuvwx', zeit: JETZT };

describe('reading removes what is expired or broken (children keep no names on the device)', () => {
  it('deletes an expired or broken lesson backup', () => {
    m.set('englisch-stunde-gastgeber', JSON.stringify({ stand: {}, zaehler: 0, zeit: JETZT - MAX_ALTER_MS - 1 }));
    expect(sicherungLaden(JETZT)).toBeUndefined();
    expect(m.has('englisch-stunde-gastgeber')).toBe(false);
    m.set('englisch-stunde-gastgeber', '{kaputt');
    expect(sicherungLaden(JETZT)).toBeUndefined();
    expect(m.has('englisch-stunde-gastgeber')).toBe(false);
  });

  it('deletes an expired device place, keeps a fresh one', () => {
    m.set('englisch-stunde-geraet', JSON.stringify({ ...AUSWEIS, zeit: JETZT - MAX_ALTER_MS - 1 }));
    expect(ausweisLaden(JETZT)).toBeUndefined();
    expect(m.has('englisch-stunde-geraet')).toBe(false);
    m.set('englisch-stunde-geraet', JSON.stringify(AUSWEIS));
    expect(ausweisLaden(JETZT)).toEqual(AUSWEIS);
    expect(m.has('englisch-stunde-geraet')).toBe(true);
  });

  it('deletes an expired way back', () => {
    m.set('englisch-stunde-rueckweg', JSON.stringify({ kennung: 'abcdefgh', code: 'x', zeit: JETZT - MAX_ALTER_MS - 1 }));
    expect(rueckwegLaden(JETZT)).toBeUndefined();
    expect(m.has('englisch-stunde-rueckweg')).toBe(false);
  });
});
