import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonLesen, lesen, loeschen, schreiben } from '../../src/io/speicher';

function speicher(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as unknown as Storage;
}

function mitFenster(localStorage: unknown): void {
  vi.stubGlobal('window', {
    get localStorage() {
      if (localStorage instanceof Error) throw localStorage;
      return localStorage;
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('speicher', () => {
  it('works normally', () => {
    mitFenster(speicher());
    expect(lesen('a')).toBeNull();
    expect(schreiben('a', '{"x":1}')).toBe(true);
    expect(lesen('a')).toBe('{"x":1}');
    expect(jsonLesen('a')).toEqual({ x: 1 });
    expect(loeschen('a')).toBe(true);
    expect(lesen('a')).toBeNull();
    expect(jsonLesen('a')).toBeUndefined();
  });

  it('reads broken JSON as nothing', () => {
    mitFenster(speicher());
    schreiben('a', '{kaputt');
    expect(jsonLesen('a')).toBeUndefined();
  });

  it('carries on when the storage throws', () => {
    const wirft = () => {
      throw new Error('blockiert');
    };
    mitFenster({ getItem: wirft, setItem: wirft, removeItem: wirft });
    expect(lesen('a')).toBeNull();
    expect(jsonLesen('a')).toBeUndefined();
    expect(schreiben('a', 'x')).toBe(false);
    expect(loeschen('a')).toBe(false);
  });

  it('carries on when the storage itself throws on access or is missing', () => {
    mitFenster(new Error('SecurityError'));
    expect(lesen('a')).toBeNull();
    expect(schreiben('a', 'x')).toBe(false);
    expect(loeschen('a')).toBe(false);
    mitFenster(undefined);
    expect(lesen('a')).toBeNull();
    expect(schreiben('a', 'x')).toBe(false);
    expect(loeschen('a')).toBe(false);
  });
});
