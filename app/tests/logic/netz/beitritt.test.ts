import { describe, expect, it, vi } from 'vitest';
import { KEINE_ANTWORT, einmalLesen, nachFehlschlag, nurAktuell } from '../../../src/logic/netz/beitritt';

describe('the camera reads an answer', () => {
  it('a code that was looked at is not looked at again', async () => {
    const gelesen = new Set<string>();
    const ansehen = vi.fn(async () => true);
    await einmalLesen(gelesen, 'A', ansehen);
    await einmalLesen(gelesen, 'A', ansehen);
    expect(ansehen).toHaveBeenCalledTimes(1);
  });

  it('the next camera frame does not look again while the first look still runs', async () => {
    const gelesen = new Set<string>();
    const ansehen = vi.fn(async () => true);
    await Promise.all([einmalLesen(gelesen, 'A', ansehen), einmalLesen(gelesen, 'A', ansehen)]);
    expect(ansehen).toHaveBeenCalledTimes(1);
  });

  it('regression: a code shown while no invitation was open (connecting) is read later', async () => {
    const gelesen = new Set<string>();
    let offen = false;
    const angesehen: string[] = [];
    const ansehen = async (text: string) => {
      if (!offen) return false;
      angesehen.push(text);
      return true;
    };
    await einmalLesen(gelesen, 'B', ansehen);
    offen = true;
    await einmalLesen(gelesen, 'B', ansehen);
    expect(angesehen).toEqual(['B']);
  });

  it('regression: after a refused or failed answer the message names the next step on the iPad', () => {
    expect(KEINE_ANTWORT).toMatch(/Noch einmal scannen.*neuen Einladungscode/);
    const text = nachFehlschlag('Die Verbindung kam nicht zustande (20 s).');
    expect(text.startsWith('Die Verbindung kam nicht zustande (20 s). ')).toBe(true);
    expect(text).toMatch(/Noch einmal scannen.*neuen Einladungscode/);
  });
});

describe('„Noch einmal scannen“ gives an attempt up (regression)', () => {
  const kanal = () => ({ schliessen: vi.fn() });

  it('the running attempt gets its channel, and its errors', async () => {
    const k = kanal();
    expect(await nurAktuell(() => true, Promise.resolve(k))).toBe(k);
    expect(k.schliessen).not.toHaveBeenCalled();
    await expect(nurAktuell(() => true, Promise.reject(new Error('zu spät')))).rejects.toThrow('zu spät');
  });

  it('a channel that still comes for a given-up attempt is closed, not joined', async () => {
    const k = kanal();
    expect(await nurAktuell(() => false, Promise.resolve(k))).toBeUndefined();
    expect(k.schliessen).toHaveBeenCalledTimes(1);
  });

  it('the late timeout of a given-up attempt stays quiet', async () => {
    let gilt = true;
    let ablaufen: (e: Error) => void = () => undefined;
    const lauf = nurAktuell(() => gilt, new Promise<ReturnType<typeof kanal>>((_, fehler) => (ablaufen = fehler)));
    gilt = false;
    ablaufen(new Error('2 Minuten'));
    await expect(lauf).resolves.toBeUndefined();
  });
});
