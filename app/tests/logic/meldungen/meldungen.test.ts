import { describe, expect, it } from 'vitest';
import { EIGENES, SPERRE_MS, abstandErreicht, gesperrt, kopierStand, MAX_JE_GERAET,MAX_MELDUNGEN, meldungDazu, meldungLesen, meldungenLesen, meldungenText, type Meldung } from '../../../src/logic/meldungen/meldungen';

const DATEI = `${'a'.repeat(40)}.mp3`;
const m = (text: string, mehr: Partial<Meldung> = {}): Meldung => ({
  text,
  datei: DATEI,
  wo: 'Rechnen › Plus · Level 1',
  von: 'iPad 2',
  zeit: 1_700_000_000_000,
  anzahl: 1,
  ...mehr,
});

describe('Klingt falsch? – Meldungen', () => {
  it('liest eine Meldung streng', () => {
    expect(meldungLesen(m('five'))).toEqual(m('five'));
    expect(meldungLesen({ ...m('five'), datei: '' })?.datei).toBe('');
    for (const falsch of [
      null,
      [],
      'five',
      { ...m('five'), extra: 1 },
      { ...m('five'), text: '' },
      { ...m('five'), text: '  ' },
      { ...m('five'), text: 'x'.repeat(301) },
      { ...m('five'), text: 'fi\u0000ve' },
      { ...m('five'), datei: 'abc.mp3' },
      { ...m('five'), datei: '../x.mp3' },
      { ...m('five'), von: '' },
      { ...m('five'), wo: 'x'.repeat(121) },
      { ...m('five'), zeit: -1 },
      { ...m('five'), zeit: 1.5 },
      { ...m('five'), anzahl: 0 },
      { ...m('five'), anzahl: 1000 },
    ]) {
      expect(meldungLesen(falsch)).toBeUndefined();
    }
  });

  it('liest die gespeicherte Liste: Ungültiges fällt weg, neueste zuerst', () => {
    expect(meldungenLesen('kaputt')).toEqual([]);
    const liste = meldungenLesen([m('a', { zeit: 1 }), { kaputt: true }, m('b', { zeit: 3 }), m('c', { zeit: 2 })]);
    expect(liste.map((x) => x.text)).toEqual(['b', 'c', 'a']);
  });

  it('zählt denselben Text vom selben Gerät hoch statt einer zweiten Zeile', () => {
    let liste = meldungDazu([], m('five'));
    liste = meldungDazu(liste, m('nine', { zeit: 5 }));
    liste = meldungDazu(liste, m('five', { zeit: 9 }));
    expect(liste.map((x) => [x.text, x.anzahl, x.zeit])).toEqual([
      ['five', 2, 9],
      ['nine', 1, 5],
    ]);
    // Another device: its own line.
    expect(meldungDazu(liste, m('five', { von: 'iPad 3' }))).toHaveLength(3);
    // Sent on from an iPad with its count: added up.
    expect(meldungDazu(liste, m('five', { anzahl: 3 }))[0]?.anzahl).toBe(5);
  });

  it('hält höchstens MAX_MELDUNGEN, die ältesten fallen weg; Ungültiges ändert nichts', () => {
    let liste: Meldung[] = [];
    for (let i = 0; i < MAX_MELDUNGEN + 5; i += 1) liste = meldungDazu(liste, m(`text ${i}`, { von: EIGENES, zeit: i }));
    expect(liste).toHaveLength(MAX_MELDUNGEN);
    expect(liste[0]?.text).toBe(`text ${MAX_MELDUNGEN + 4}`);
    expect(meldungDazu(liste, m(''))).toEqual(liste);
  });

  it('gibt die Liste als einen Text zum Kopieren', () => {
    const text = meldungenText([m('five', { anzahl: 2 }), m('nine', { datei: '', wo: '' })]);
    const zeilen = text.split('\n');
    expect(zeilen[0]).toBe('Gemeldete Aussprachen – englisch (2)');
    expect(zeilen[1]).toMatch(new RegExp(`^„five“ · Datei ${DATEI} · Rechnen › Plus · Level 1 · iPad 2 · 2× · \\d\\d\\.\\d\\d\\. \\d\\d:\\d\\d$`));
    expect(zeilen[2]).toMatch(/^„nine“ · Datei unbekannt · Ort unbekannt · iPad 2 · /);
  });

  it('ein iPad drängt die anderen nicht hinaus: höchstens MAX_JE_GERAET Zeilen je Gerät, die eigenen zuletzt', () => {
    // Regression: 200 reports from one iPad pushed the teacher's own out.
    let liste = meldungDazu([], m('eigenes', { von: EIGENES, zeit: 1 }));
    for (let i = 0; i < 250; i += 1) liste = meldungDazu(liste, m(`flut ${i}`, { von: 'iPad 1', zeit: 10 + i }));
    expect(liste.filter((x) => x.von === 'iPad 1')).toHaveLength(MAX_JE_GERAET);
    expect(liste.some((x) => x.von === EIGENES)).toBe(true);
    // Beyond MAX_MELDUNGEN the iPads' oldest go first, this device's own stay.
    let voll: Meldung[] = [];
    for (let i = 0; i < MAX_MELDUNGEN; i += 1) voll = meldungDazu(voll, m(`eigen ${i}`, { von: EIGENES, zeit: i }));
    voll = meldungDazu(voll, m('vom iPad', { von: 'iPad 2', zeit: 999 }));
    expect(voll).toHaveLength(MAX_MELDUNGEN);
    expect(voll[0]?.von).toBe('iPad 2'); // the line just added stays; the oldest own one went
    for (let i = 0; i < MAX_JE_GERAET; i += 1) voll = meldungDazu(voll, m(`iPad3 ${i}`, { von: 'iPad 3', zeit: 2000 + i }));
    expect(voll.filter((x) => x.von === 'iPad 2')).toHaveLength(0); // the oldest iPad line went, not an own one
  });
});

describe('kopierStand (regression)', () => {
  it('says „copied“ only while the copied text is still the whole list; a refusal is said', () => {
    expect(kopierStand('a', undefined)).toBe('offen');
    expect(kopierStand('a', { text: 'a', ok: true })).toBe('kopiert');
    expect(kopierStand('a\nb', { text: 'a', ok: true })).toBe('offen');
    expect(kopierStand('a', { text: 'a', ok: false })).toBe('von-hand');
  });
});

describe('gesperrt', () => {
  it('locks for one second after a tap, then frees', () => {
    expect(SPERRE_MS).toBe(1000);
    expect(gesperrt(-Infinity, 5000)).toBe(false);
    expect(gesperrt(5000, 5999)).toBe(true);
    expect(gesperrt(5000, 6000)).toBe(false);
  });
});

describe('clock set back (negative difference)', () => {
  it('does not lock or drop reports after a backwards jump', () => {
    expect(gesperrt(5000, 4000)).toBe(false);
    expect(abstandErreicht(5000, 4000, 1000)).toBe(true);
    expect(abstandErreicht(5000, 5999, 1000)).toBe(false);
    expect(abstandErreicht(5000, 6000, 1000)).toBe(true);
  });
});
