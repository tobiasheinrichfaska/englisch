import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { abdruecke, andereKarten, schrittFehlt, unterRand } from '../../../src/logic/stunde/passung';
import { verbindungLesen, verbindungText } from '../../../src/logic/stunde/verbindung';
import { datenLesen } from '../../../src/logic/uebungen/typen';

type Roh = { bereiche: { uebungen: { id: string; level: Record<string, unknown>[] }[] }[] };
/** The app's data after `aendern` changed the levels of „Plus“ — another build. */
function andererBau(aendern: (plus: Record<string, unknown>[]) => void) {
  const kopie = structuredClone(roh) as unknown as Roh;
  aendern(kopie.bereiche.flatMap((b) => b.uebungen).find((u) => u.id === 'plus')?.level ?? []);
  return abdruecke(datenLesen(kopie));
}

describe('fingerprints of the exercise data (R96-S1: another build drew other cards from the same seed)', () => {
  const hier = abdruecke(datenLesen(roh));

  it('one per level, small enough for one message, and read back exactly', () => {
    for (const u of datenLesen(roh).bereiche.flatMap((b) => b.uebungen)) expect(hier[u.id]).toHaveLength(4 * u.level.length);
    const text = verbindungText({ t: 'daten', werte: hier });
    expect(text.length).toBeLessThanOrEqual(1200);
    expect(verbindungLesen(text)).toEqual({ t: 'daten', werte: hier });
  });

  it('differs for the changed level only; one more card, another card and another order all count', () => {
    for (const aendern of [
      (k: unknown[]) => void k.pop(),
      (k: unknown[]) => void k.push(k[0]),
      (k: unknown[]) => void k.reverse(),
    ]) {
      const dort = andererBau((plus) => aendern(plus[1]?.karten as unknown[]));
      expect(andereKarten(hier, dort, 'plus', 1)).toBe('anders');
      expect(andereKarten(hier, dort, 'plus', 0)).toBeUndefined();
      expect(andereKarten(hier, dort, 'minus', 1)).toBeUndefined();
    }
  });

  it('the name of a level and the order of the fields in the file change no card', () => {
    const dort = andererBau((plus) => {
      for (const [i, l] of plus.entries()) plus[i] = Object.fromEntries(Object.entries({ ...l, name: 'Neu' }).reverse());
    });
    expect(dort).toEqual(hier);
  });

  it('a changed story line counts (its scenes are a map)', () => {
    const kopie = structuredClone(roh) as unknown as { bereiche: { uebungen: { id: string; level: { szenen?: { karten: { zeilen: { tokens: { en: string }[] }[] }[] }[] }[] }[] }[] };
    const level = kopie.bereiche.flatMap((b) => b.uebungen).find((u) => u.id === 'geschichten')?.level[4];
    const wort = level?.szenen?.at(-1)?.karten[0]?.zeilen[0]?.tokens[0];
    if (!wort) throw new Error('Geschichte 5 fehlt');
    wort.en = 'Changed';
    expect(andereKarten(hier, abdruecke(datenLesen(kopie)), 'geschichten', 4)).toBe('anders');
  });

  it('nothing heard yet says nothing, an older app says „alt“, a missing exercise is another one', () => {
    expect(andereKarten(hier, undefined, 'plus', 0)).toBeUndefined();
    expect(andereKarten(hier, 'alt', 'plus', 0)).toBe('alt');
    expect(andereKarten(hier, {}, 'plus', 0)).toBe('anders');
    expect(andereKarten(hier, {}, 'constructor', 0)).toBeUndefined(); // no exercise on either side
  });

  it('a malformed list is no message', () => {
    for (const x of [{ t: 'daten' }, { t: 'daten', werte: [] }, { t: 'daten', werte: { plus: 'abc' } }, { t: 'daten', werte: { plus: 1 } }, { t: 'daten', werte: { 'a b': 'abcd' } }, { t: 'daten', werte: {}, x: 1 }]) {
      expect(verbindungLesen(JSON.stringify(x))).toBeUndefined();
    }
  });
});

describe('schrittFehlt', () => {
  it('is false for a card this device has', () => {
    expect(schrittFehlt(['a', 'b', 'c'], 0)).toBe(false);
    expect(schrittFehlt(['a', 'b', 'c'], 2)).toBe(false);
  });

  it('is true when the host is further than this device\'s data (other app version)', () => {
    expect(schrittFehlt(['a', 'b', 'c'], 3)).toBe(true);
    expect(schrittFehlt([], 0)).toBe(true);
    expect(schrittFehlt(['a'], -1)).toBe(true);
    expect(schrittFehlt(['a'], Number.NaN)).toBe(true);
  });
});

describe('unterRand', () => {
  it('never goes below the old padding and adds the safe area', () => {
    expect(unterRand(16)).toBe('max(16px, env(safe-area-inset-bottom))');
    expect(unterRand(40)).toBe('max(40px, env(safe-area-inset-bottom))');
  });
});
