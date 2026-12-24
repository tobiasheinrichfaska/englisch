// A lesson stored before a publication may hold a task the new exercise data no longer have (regression R88-T1):
// restored as it was, the host and every up-to-date iPad showed „Bitte die Seite neu laden“, and a reload
// brought the same task back.
import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { ablaufAus } from '../../../src/logic/stunde/ablauf';
import { geraetDazu, kindNeu, stundeNeu, uebungStarten, waehlen, weiter, type Ergebnis, type LaufendeUebung, type Stand } from '../../../src/logic/stunde/stunde';
import { aufgabePasst, passendeAufgaben, sicherungLesen, sicherungText } from '../../../src/logic/stunde/wieder';
import { datenLesen } from '../../../src/logic/uebungen/typen';

const ablauf = ablaufAus(datenLesen(roh));
const JETZT = 1_800_000_000_000;

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
}

/** Host, two iPads with a child each. */
function stunde(): Stand {
  let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's1abc'));
  s = ok(geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  s = ok(geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
  s = ok(kindNeu(s, 'Mia', 'ipad-1'));
  return ok(kindNeu(s, 'Tom', 'ipad-2'));
}

/** As the host reads it back after a reload. */
function gesichert(s: Stand): Stand {
  const r = sicherungLesen(JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT })), JETZT);
  if (!r) throw new Error('nicht gelesen');
  return r.stand;
}

function bisKarte(s: Stand, karte: number): Stand {
  for (let i = 0; i < karte; i++) s = ok(weiter(s, 'haupt', undefined, ablauf));
  return s;
}

describe('a restored task is checked against this device’s exercise data (regression R88-T1)', () => {
  it('a task of an exercise this version does not have ends; names, devices and seats stay', () => {
    const vorher = bisKarte(ok(uebungStarten(stunde(), 'gibt-es-nicht', 26, 7, { kinder: ['k1'] })), 3);
    const { stand, beendet } = passendeAufgaben(gesichert(vorher), ablauf);
    expect(beendet.map((u) => u.aufgabe)).toEqual(['a1']);
    expect(stand.aufgaben).toEqual([]);
    expect(stand.kinder).toEqual(vorher.kinder);
    expect(stand.geraete).toEqual(vorher.geraete);
    expect(stand.sitzt).toEqual(vorher.sitzt);
    expect(stand.kennung).toBe(vorher.kennung);
  });

  it('a level that has fewer steps now ends (card 300 of 400, the level has 26 now)', () => {
    const vorher = bisKarte(ok(uebungStarten(stunde(), 'geschichten', 400, 7, { kinder: ['k1'] })), 300);
    expect(passendeAufgaben(gesichert(vorher), ablauf).stand.aufgaben).toEqual([]);
  });

  it('a level number past the exercise’s levels ends', () => {
    const vorher = ok(uebungStarten(stunde(), 'geschichten', 26, 7, { level: 49, kinder: ['k1'] }));
    expect(passendeAufgaben(gesichert(vorher), ablauf).beendet).toHaveLength(1);
  });

  it('a fitting task stays as it was, also one that is done, and nothing else changes', () => {
    const n = ablauf('geschichten', 0, 7, [])?.length ?? 0;
    const vorher = bisKarte(ok(uebungStarten(stunde(), 'geschichten', n, 7, { kinder: ['k1'] })), 3);
    const s = gesichert(vorher);
    const r = passendeAufgaben(s, ablauf);
    expect(r.stand).toBe(s);
    expect(r.beendet).toEqual([]);
    const fertig = gesichert(bisKarte(vorher, n - 3));
    expect(fertig.aufgaben[0]?.karte).toBe(n);
    expect(passendeAufgaben(fertig, ablauf).stand).toBe(fertig);
  });

  it('a story with a choice made fits; one whose choices or step count no longer match does not', () => {
    const erst = ablauf('geschichten', 3, 1, []) ?? [];
    let s = ok(uebungStarten(stunde(), 'geschichten', erst.length, 1, { level: 3, kinder: ['k1'] }));
    s = bisKarte(s, erst.length - 1);
    s = ok(waehlen(s, 'haupt', erst.length - 1, 0, ablauf));
    const u = s.aufgaben[0] as LaufendeUebung;
    expect(u.wahlen).toEqual([0]);
    expect(aufgabePasst(u, ablauf)).toBe(true);
    expect(passendeAufgaben(gesichert(s), ablauf).beendet).toEqual([]);
    // the option chosen is gone in the new data: the story stops at that choice, one step short
    expect(aufgabePasst({ ...u, wahlen: [5] }, ablauf)).toBe(false);
    // more choices than the story has
    expect(aufgabePasst({ ...u, wahlen: [0, 0] }, ablauf)).toBe(false);
    expect(aufgabePasst({ ...u, karten: u.karten + 1 }, ablauf)).toBe(false);
  });

  it('of two tasks only the one that does not fit ends; the other keeps its id and card', () => {
    const n = ablauf('geschichten', 0, 7, [])?.length ?? 0;
    let s = ok(uebungStarten(stunde(), 'gibt-es-nicht', 26, 7, { kinder: ['k1'] }));
    s = ok(uebungStarten(s, 'geschichten', n, 7, { kinder: ['k2'] }));
    s = ok(weiter(s, 'haupt', undefined, ablauf, 'a2'));
    const { stand } = passendeAufgaben(gesichert(s), ablauf);
    expect(stand.aufgaben.map((u) => [u.aufgabe, u.karte])).toEqual([['a2', 1]]);
  });
});
