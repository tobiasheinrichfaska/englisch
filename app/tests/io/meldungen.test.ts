import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = new Map<string, string>();
let voll = false; // the browser refuses to write
let horcher = new EventTarget();

beforeEach(() => {
  vi.resetModules();
  voll = false;
  horcher = new EventTarget();
  const setItem = (k: string, v: string) => {
    if (voll) throw new Error('QuotaExceededError');
    m.set(k, v);
  };
  vi.stubGlobal(
    'window',
    Object.assign(horcher, { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem, removeItem: (k: string) => void m.delete(k) } }),
  );
  vi.stubGlobal('document', new EventTarget());
});
afterEach(() => {
  vi.unstubAllGlobals();
  m.clear();
});

const MELDUNG = { text: 'It is a cat.', datei: '', wo: 'Lesen', von: 'dieses Gerät', zeit: 1 };

describe('io/meldungen', () => {
  // Regression: the list was read once and the whole copy written back, so two tabs deleted each other's reports.
  it('a new report joins what another tab stored in the meantime', async () => {
    const io = await import('../../src/io/meldungen');
    io.meldungSpeichern(MELDUNG);
    const fremd = { ...MELDUNG, text: 'It is a dog.', zeit: 2, anzahl: 1 };
    m.set('englisch-meldungen', JSON.stringify([fremd, ...JSON.parse(m.get('englisch-meldungen') ?? '[]')]));
    expect(io.meldungenLaden().map((x) => x.text)).toEqual(['It is a dog.', 'It is a cat.']);
    io.meldungSpeichern({ ...MELDUNG, text: 'It is a hen.', zeit: 3 });
    expect(JSON.parse(m.get('englisch-meldungen') ?? '[]').map((x: { text: string }) => x.text)).toEqual(['It is a hen.', 'It is a dog.', 'It is a cat.']);
  });

  it('with storage refused the list lives as long as the page', async () => {
    const io = await import('../../src/io/meldungen');
    voll = true;
    io.meldungSpeichern(MELDUNG);
    io.meldungSpeichern({ ...MELDUNG, text: 'It is a dog.', zeit: 2 });
    expect(io.meldungenLaden().map((x) => x.text)).toEqual(['It is a dog.', 'It is a cat.']);
    expect(m.size).toBe(0);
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
    horcher.dispatchEvent(Object.assign(new Event('storage'), { key: 'englisch-meldungen' })); // another tab
    expect(f).toHaveBeenCalledTimes(3);
    stop();
    io.meldungenLeeren();
    horcher.dispatchEvent(Object.assign(new Event('storage'), { key: 'englisch-meldungen' }));
    expect(f).toHaveBeenCalledTimes(3);
  });
});
