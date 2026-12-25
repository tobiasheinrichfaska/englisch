import { afterEach, describe, expect, it, vi } from 'vitest';
import { beiFremderAenderung, jsonLesen, lesen, loeschen, schreiben } from '../../src/io/speicher';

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

describe('beiFremderAenderung (another tab changed an entry)', () => {
  it('hears the entry, a cleared storage and the page shown again, nothing else, and nothing after the stop', () => {
    const fenster = new EventTarget();
    const seite = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    vi.stubGlobal('window', fenster);
    vi.stubGlobal('document', seite);
    const f = vi.fn();
    const stop = beiFremderAenderung('a', f);
    const fremd = (key: string | null) => fenster.dispatchEvent(Object.assign(new Event('storage'), { key }));
    const sichtbar = () => seite.dispatchEvent(new Event('visibilitychange'));
    fremd('b');
    sichtbar(); // hidden: nobody looks
    expect(f).not.toHaveBeenCalled();
    fremd('a');
    fremd(null);
    expect(f).toHaveBeenCalledTimes(2);
    seite.visibilityState = 'visible';
    sichtbar();
    fenster.dispatchEvent(new Event('pageshow'));
    expect(f).toHaveBeenCalledTimes(4);
    stop();
    fremd('a');
    sichtbar();
    fenster.dispatchEvent(new Event('pageshow'));
    expect(f).toHaveBeenCalledTimes(4);
  });
});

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
