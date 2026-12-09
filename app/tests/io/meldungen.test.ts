import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = new Map<string, string>();
const GET = vi.fn((k: string) => m.get(k) ?? null);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', {
    localStorage: { getItem: GET, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  m.clear();
  GET.mockClear();
});

const MELDUNG = { text: 'It is a cat.', datei: '', wo: 'Lesen', von: 'dieses Gerät', zeit: 1 };

describe('io/meldungen', () => {
  it('reads storage once and then serves the list from memory', async () => {
    const io = await import('../../src/io/meldungen');
    io.meldungenLaden();
    io.meldungenLaden();
    expect(GET).toHaveBeenCalledTimes(1);
  });

  it('a saved report is visible at once, without reading storage again', async () => {
    const io = await import('../../src/io/meldungen');
    io.meldungSpeichern(MELDUNG);
    GET.mockClear();
    expect(io.meldungenLaden().map((x) => x.text)).toEqual(['It is a cat.']);
    expect(GET).not.toHaveBeenCalled();
    expect(JSON.parse(m.get('englisch-meldungen') ?? '[]')).toHaveLength(1);
  });

  it('tells listeners after every change, and not after they stopped', async () => {
    const io = await import('../../src/io/meldungen');
    const f = vi.fn();
    const stop = io.beiMeldungen(f);
    io.meldungSpeichern(MELDUNG);
    expect(f).toHaveBeenCalledTimes(1);
    io.meldungenLeeren();
    expect(f).toHaveBeenCalledTimes(2);
    expect(io.meldungenLaden()).toEqual([]);
    stop();
    io.meldungenLeeren();
    expect(f).toHaveBeenCalledTimes(2);
  });
});
