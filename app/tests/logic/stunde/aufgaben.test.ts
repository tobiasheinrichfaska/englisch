// Several tasks side by side for several groups, the order of a task changed and single cards given to another
// child, and „Schnappen“ (the first tap takes the card; everyone gets one per round).
import { describe, expect, it } from 'vitest';
import { MAX_NAME, MAX_TEILNEHMER } from '../../../src/logic/uebungen/runde';
import {
  MAX_AUFGABEN,
  MAX_GERAETE,
  MAX_KARTEN,
  MAX_SEED,
  MAX_VERGEBEN,
  NUR_LEHRERGERAET,
  KEINE_AUFGABE,
  RUECKBLICK,
  VORAUS,
  WELCHE_AUFGABE,
  aufgabeMitId,
  aufgabeName,
  aufgabeVon,
  ausgewaehlt,
  darfBlaettern,
  dran,
  duBistDran,
  geraetDazu,
  geraetWeg,
  geraeteDerAufgabe,
  imAuftrag,
  karteVergeben,
  kinderAn,
  kinderDerAufgabe,
  kindNeu,
  kindSetzen,
  kindVerlaesst,
  kindWeg,
  leserBei,
  naechsteReihe,
  namenAmGeraet,
  neueAufgabeId,
  reiheAendern,
  schnappen,
  schnappenDarf,
  stundeNeu,
  uebungBeenden,
  uebungStarten,
  vorgelesen,
  waehlen,
  weiter,
  zurueck,
  type Ergebnis,
  type Geraet,
  type Kind,
  type Stand,
} from '../../../src/logic/stunde/stunde';
import {
  MAX_ANFRAGE,
  MAX_STAND,
  abgelehntText,
  anfrageLesen,
  anfrageText,
  anwenden,
  gastgeberEmpfaengt,
  geraetEmpfaengt,
  hostNachrichtLesen,
  standText,
  type Anfrage,
} from '../../../src/logic/stunde/nachrichten';

const H: Geraet = { id: 'laptop', name: 'Laptop' };
const A: Geraet = { id: 'ipad-1', name: 'iPad 1' };
const B: Geraet = { id: 'ipad-2', name: 'iPad 2' };
const C: Geraet = { id: 'ipad-3', name: 'iPad 3' };

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(`abgelehnt: ${r.fehler}`);
  return r.stand;
}

function nein(r: Ergebnis): string {
  if (r.ok) throw new Error('nicht abgelehnt');
  return r.fehler;
}

/** iPad 1: Mia, Ben · iPad 2: Tom, Lea · iPad 3: Ida. */
function beispiel(): Stand {
  let s = ok(stundeNeu(H, 'stunde-1'));
  for (const g of [A, B, C]) s = ok(geraetDazu(s, g));
  for (const [name, g] of [['Mia', A], ['Tom', B], ['Ben', A], ['Lea', B], ['Ida', C]] as const) s = ok(kindNeu(s, name, g.id));
  return s;
}

const kid = (s: Stand, name: string): string => {
  const k = s.kinder.find((x) => x.name === name);
  if (!k) throw new Error(`${name} fehlt`);
  return k.id;
};
const ids = (s: Stand, ...namen: string[]) => namen.map((n) => kid(s, n));
const namen = (kinder: readonly Kind[]) => kinder.map((k) => k.name);
/** Who reads the cards `von`…`bis` of a task as it stands now. */
const leser = (s: Stand, aufgabe: string, von: number, bis: number) =>
  Array.from({ length: bis - von + 1 }, (_, i) => leserBei(s, von + i, aufgabe)?.name);
const an = (s: Stand, aufgabe: string) => {
  const u = aufgabeMitId(s, aufgabe);
  if (!u) throw new Error(`${aufgabe} läuft nicht`);
  return u;
};
/** The host turns `n` cards of a task on. */
function vor(s: Stand, aufgabe: string, n: number): Stand {
  let x = s;
  for (let i = 0; i < n; i++) x = ok(weiter(x, H.id, undefined, undefined, aufgabe));
  return x;
}

/** Task a1 for iPad 1 (Mia, Ben), task a2 for iPad 2 (Tom, Lea). */
function zweiAufgaben(): Stand {
  const s = beispiel();
  const eins = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ids(s, 'Mia', 'Ben') }));
  return ok(uebungStarten(eins, 'plus', 10, 9, { kinder: ids(s, 'Tom', 'Lea'), level: 2 }));
}

/** „Schnappen“ for Mia, Ben (iPad 1) and Tom (iPad 2). */
function schnapp(s = beispiel(), zuhoeren = false): Stand {
  return ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ids(s, 'Mia', 'Tom', 'Ben'), modus: 'schnappen', zuhoeren }));
}

describe('Parallele Aufgaben', () => {
  it('two tasks side by side: each iPad shows its own, the host steers both', () => {
    const s = zweiAufgaben();
    expect(s.aufgaben.map((u) => [u.aufgabe, u.id, u.level])).toEqual([['a1', 'zoo', 0], ['a2', 'plus', 2]]);
    expect(aufgabeVon(s, A.id)?.aufgabe).toBe('a1');
    expect(aufgabeVon(s, B.id)?.aufgabe).toBe('a2');
    expect(aufgabeVon(s, C.id)).toBeUndefined(); // iPad 3 works on as normal
    expect(aufgabeVon(s, H.id)).toBeUndefined(); // the host is in no task — it steers all
    expect([H, A, B, C].map((g) => imAuftrag(s, g.id))).toEqual([true, true, true, false]);
    expect(geraeteDerAufgabe(s, 'a1')).toEqual([A]);
    expect(geraeteDerAufgabe(s, 'a2')).toEqual([B]);
    expect(dran(s, 'a1')).toEqual({ kind: { id: kid(s, 'Mia'), name: 'Mia' }, geraet: A });
    expect(dran(s, 'a2')).toEqual({ kind: { id: kid(s, 'Tom'), name: 'Tom' }, geraet: B });
    // Each iPad is dran in its own task at the same time.
    expect([A, B, C].map((g) => duBistDran(s, g.id))).toEqual([true, true, false]);
    expect(aufgabeName('a2')).toBe('Aufgabe 2');
  });

  it('an iPad takes part in one task at most: a chosen child at a busy iPad refuses the start', () => {
    const s = zweiAufgaben();
    expect(nein(uebungStarten(s, 'gefuehle', 5, 1, { kinder: ids(s, 'Ida', 'Tom') }))).toBe('iPad 2 macht schon Aufgabe 2.');
    expect(nein(uebungStarten(s, 'gefuehle', 5, 1, { kinder: ids(s, 'Ben') }))).toBe('iPad 1 macht schon Aufgabe 1.');
    // A child seated at a busy iPad during its task is not in the order — the iPad is busy all the same.
    const mitMax = ok(kindNeu(s, 'Max', A.id));
    expect(nein(uebungStarten(mitMax, 'gefuehle', 5, 1, { kinder: ids(mitMax, 'Max') }))).toBe('iPad 1 macht schon Aufgabe 1.');
    const drei = ok(uebungStarten(s, 'gefuehle', 5, 1, { kinder: ids(s, 'Ida') }));
    expect(drei.aufgaben.map((u) => u.aufgabe)).toEqual(['a1', 'a2', 'a3']);
    expect(aufgabeVon(drei, C.id)?.aufgabe).toBe('a3');
  });

  it('chosen for a further task: only the children at free iPads', () => {
    const s = zweiAufgaben();
    expect(ausgewaehlt(s, new Set())).toEqual(ids(s, 'Ida'));
    expect(ausgewaehlt(s, new Set([kid(s, 'Ida')]))).toEqual([]);
    expect(ausgewaehlt(ok(uebungBeenden(s, 'a2')), new Set()).length).toBe(3); // Tom, Lea, Ida
  });

  it('a request applies to the task its iPad is in — the host names the task when several run', () => {
    const s = zweiAufgaben();
    const t = ok(weiter(s, A.id, 0)); // Mia's iPad turns its own task
    expect([an(t, 'a1').karte, an(t, 'a2').karte]).toEqual([1, 0]);
    // iPad 1 cannot turn the other task — the rights are per task.
    expect(nein(weiter(s, A.id, 0, undefined, 'a2'))).toBe('Gerade ist Tom dran – Blättern dürfen nur das Gerät von Tom und das Lehrergerät.');
    expect(nein(anwenden(s, { typ: 'weiter', aufgabe: 'a2', karte: 0 }, A.id))).toMatch(/^Gerade ist Tom dran/);
    expect(an(ok(anwenden(s, { typ: 'weiter', aufgabe: 'a2', karte: 0 }, B.id)), 'a2').karte).toBe(1);
    // The host: which one?
    expect(nein(weiter(s, H.id))).toBe(WELCHE_AUFGABE);
    expect(an(ok(weiter(s, H.id, undefined, undefined, 'a2')), 'a2').karte).toBe(1);
    expect(an(ok(anwenden(t, { typ: 'zurueck', aufgabe: 'a1', karte: 1 }, H.id)), 'a1').karte).toBe(0);
    expect(nein(anwenden(s, { typ: 'weiter', aufgabe: 'a7', karte: 0 }, H.id))).toBe(KEINE_AUFGABE);
    expect(darfBlaettern(s, H.id, 'a1') && darfBlaettern(s, H.id, 'a2')).toBe(true);
    expect([darfBlaettern(s, A.id), darfBlaettern(s, A.id, 'a2'), darfBlaettern(s, B.id)]).toEqual([true, false, true]);
  });

  it('„Erst zuhören“, „Vorgelesen ✓“ and the cards stay with their task', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia'), zuhoeren: true }));
    s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ids(s0, 'Tom'), zuhoeren: true }));
    s = ok(vorgelesen(s, A.id, 0));
    expect([an(s, 'a1').vorgelesen, an(s, 'a2').vorgelesen]).toEqual([true, false]);
    expect(nein(weiter(s, B.id, 0))).toBe('Erst „Vorgelesen ✓“ tippen.');
    expect(an(ok(weiter(s, A.id, 0)), 'a1').karte).toBe(1);
  });

  it('ending one task: the others run on; its iPads are free; its id comes again for the next one', () => {
    const s = zweiAufgaben();
    expect(nein(uebungBeenden(s))).toBe(WELCHE_AUFGABE);
    expect(nein(uebungBeenden(s, 'a9'))).toBe(KEINE_AUFGABE);
    const t = ok(uebungBeenden(vor(s, 'a2', 3), 'a1'));
    expect(t.aufgaben.map((u) => u.aufgabe)).toEqual(['a2']);
    expect(an(t, 'a2').karte).toBe(3);
    expect([A, B].map((g) => imAuftrag(t, g.id))).toEqual([false, true]);
    expect(neueAufgabeId(t)).toBe('a1');
    expect(ok(uebungStarten(t, 'zoo', 5, 1, { kinder: ids(t, 'Ida') })).aufgaben.map((u) => u.aufgabe)).toEqual(['a2', 'a1']);
    expect(ok(uebungBeenden(t)).aufgaben).toEqual([]); // the only one may go unnamed
  });

  it('„Noch einmal“ / „Nächstes Level“: a task replaced keeps its id and place', () => {
    const s = vor(zweiAufgaben(), 'a1', 26);
    const t = ok(uebungStarten(s, 'zoo', 26, 99, { kinder: an(s, 'a1').reihe, level: 1, ersetzt: 'a1' }));
    expect(t.aufgaben.map((u) => [u.aufgabe, u.level, u.karte, u.seed])).toEqual([['a1', 1, 0, 99], ['a2', 2, 0, 9]]);
    // Replacing a1 cannot take a child of a2.
    expect(nein(uebungStarten(s, 'zoo', 26, 99, { kinder: ids(s, 'Mia', 'Tom'), ersetzt: 'a1' }))).toBe('iPad 2 macht schon Aufgabe 2.');
  });

  it('a child of one task cannot sit down at an iPad that does another; at a free iPad it takes that iPad along', () => {
    const s = zweiAufgaben();
    expect(nein(kindSetzen(s, kid(s, 'Ben'), B.id))).toBe('iPad 2 macht schon Aufgabe 2 – Ben gehört zu Aufgabe 1.');
    const t = ok(kindSetzen(s, kid(s, 'Ben'), C.id));
    expect(aufgabeVon(t, C.id)?.aufgabe).toBe('a1');
    expect(geraeteDerAufgabe(t, 'a1')).toEqual([A, C]);
    // A child of no task may sit anywhere (it joins the next task there).
    expect(kinderAn(ok(kindSetzen(s, kid(s, 'Ida'), B.id)), B.id).map((k) => k.name)).toEqual(['Tom', 'Lea', 'Ida']);
    // An iPad bringing the name of a child of another task without a device: refused as a whole.
    const ohneBen = ok(kindVerlaesst(s, kid(s, 'Ben')));
    expect(nein(namenAmGeraet(ohneBen, B.id, ['Tom', 'Lea', 'Ben']))).toBe('iPad 2 macht schon Aufgabe 2 – Ben gehört zu Aufgabe 1.');
  });

  it('never more tasks than iPads can be; a new child never takes the id of one a task still names', () => {
    let s = ok(stundeNeu(H, 'viele'));
    for (let i = 1; i < MAX_GERAETE; i++) {
      s = ok(geraetDazu(s, { id: `g${i}`, name: `iPad ${i}` }));
      s = ok(kindNeu(s, `Kind ${i}`, `g${i}`));
      s = ok(uebungStarten(s, 'zoo', 3, i, { kinder: [kid(s, `Kind ${i}`)] }));
    }
    expect(s.aufgaben).toHaveLength(MAX_AUFGABEN);
    expect(s.aufgaben.at(-1)?.aufgabe).toBe(`a${MAX_AUFGABEN}`);
    // The last iPad goes (its task stays, without a device) and a new one comes: no 20th task.
    const mitOle = ok(kindNeu(ok(geraetDazu(ok(geraetWeg(s, `g${MAX_GERAETE - 1}`)), { id: 'neu', name: 'Neu' })), 'Ole', 'neu'));
    expect(nein(uebungStarten(mitOle, 'zoo', 3, 1, { kinder: [kid(mitOle, 'Ole')] }))).toBe(`Mehr als ${MAX_AUFGABEN} Aufgaben auf einmal gehen nicht.`);
    expect(ok(uebungStarten(mitOle, 'zoo', 3, 1, { kinder: [kid(mitOle, 'Ole')], ersetzt: `a${MAX_AUFGABEN}` })).aufgaben).toHaveLength(MAX_AUFGABEN);
    // Kind 19 taken out: its id still stands in a19's order — the next child gets a fresh id.
    const ohne = ok(kindWeg(s, kid(s, `Kind ${MAX_GERAETE - 1}`)));
    expect(ok(kindNeu(ohne, 'Ole')).kinder.at(-1)?.id).toBe(`k${MAX_GERAETE}`);
  });
});

describe('Reihenfolge ändern (from the next card on)', () => {
  /** Mia (iPad 1), Tom (iPad 2), Ben (iPad 1) in turn. */
  const reihum = () => {
    const s = beispiel();
    return ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ids(s, 'Mia', 'Tom', 'Ben') }));
  };

  it('the order shown is the one from the next card on; moving a child up lets it read sooner', () => {
    const s = vor(reihum(), 'a1', 1); // Tom reads card 1
    expect(leser(s, 'a1', 0, 5)).toEqual(['Mia', 'Tom', 'Ben', 'Mia', 'Tom', 'Ben']);
    expect(namen(naechsteReihe(s))).toEqual(['Ben', 'Mia', 'Tom']);
    const t = ok(reiheAendern(s, ids(s, 'Mia', 'Ben', 'Tom'), 'a1')); // Mia ↑
    expect(leser(t, 'a1', 0, 6)).toEqual(['Mia', 'Tom', 'Mia', 'Ben', 'Tom', 'Mia', 'Ben']);
    expect(namen(naechsteReihe(t))).toEqual(['Mia', 'Ben', 'Tom']);
    expect(dran(t)?.kind.name).toBe('Tom'); // the current reader stays
    // The cards read so far are locked: going back shows who really read them.
    expect(dran(ok(zurueck(t, H.id)))?.kind.name).toBe('Mia');
    expect(an(t, 'a1').vergeben).toEqual({ 0: kid(s, 'Mia'), 1: kid(s, 'Tom') });
    expect(t.version).toBe(s.version + 1);
  });

  it('from the next card on, again and again; the same order changes nothing', () => {
    let s = vor(reihum(), 'a1', 2); // Ben reads card 2
    expect(ok(reiheAendern(s, naechsteReihe(s).map((k) => k.id)))).toBe(s);
    s = ok(reiheAendern(s, ids(s, 'Ben', 'Tom', 'Mia')));
    expect(leser(s, 'a1', 0, 5)).toEqual(['Mia', 'Tom', 'Ben', 'Ben', 'Tom', 'Mia']);
    s = vor(s, 'a1', 1);
    s = ok(reiheAendern(s, ids(s, 'Mia', 'Tom', 'Ben')));
    expect(leser(s, 'a1', 0, 6)).toEqual(['Mia', 'Tom', 'Ben', 'Ben', 'Mia', 'Tom', 'Ben']);
  });

  it('a child taken out is no longer in the order; the order holds the children that are left', () => {
    let s = vor(reihum(), 'a1', 1);
    s = ok(kindWeg(s, kid(s, 'Ben')));
    expect(namen(naechsteReihe(s))).toEqual(['Mia', 'Tom']);
    expect(nein(reiheAendern(s, ids(beispiel(), 'Mia', 'Tom', 'Ben')))).toBe('Die Reihenfolge passt nicht zu den Kindern der Aufgabe.');
    const t = ok(reiheAendern(s, ids(s, 'Tom', 'Mia')));
    expect(an(t, 'a1').reihe).toHaveLength(2);
    expect(hostNachrichtLesen(standText(t))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: t } });
  });

  it('refused: not exactly the children of the task, „Schnappen“, a done task, an iPad', () => {
    const s = reihum();
    const grund = 'Die Reihenfolge passt nicht zu den Kindern der Aufgabe.';
    expect(nein(reiheAendern(s, ids(s, 'Mia', 'Tom')))).toBe(grund);
    expect(nein(reiheAendern(s, ids(s, 'Mia', 'Tom', 'Tom')))).toBe(grund);
    expect(nein(reiheAendern(s, ids(s, 'Mia', 'Tom', 'Lea')))).toBe(grund);
    expect(nein(reiheAendern(s, [...ids(s, 'Mia', 'Tom', 'Ben'), 'k99']))).toBe(grund);
    expect(nein(reiheAendern(schnapp(), ids(s, 'Mia', 'Tom', 'Ben')))).toBe('Beim Schnappen gibt es keine Reihenfolge.');
    expect(nein(reiheAendern(vor(s, 'a1', 26), ids(s, 'Mia', 'Tom', 'Ben')))).toBe('Die Übung ist schon geschafft.');
    expect(nein(reiheAendern(s, ids(s, 'Mia', 'Tom', 'Ben'), 'a2'))).toBe(KEINE_AUFGABE);
    const anfrage: Anfrage = { typ: 'reihe', aufgabe: 'a1', reihe: ids(s, 'Ben', 'Mia', 'Tom') };
    expect(nein(anwenden(s, anfrage, A.id))).toBe(NUR_LEHRERGERAET);
    expect(namen(naechsteReihe(ok(anwenden(s, anfrage, H.id))))).toEqual(['Ben', 'Mia', 'Tom']);
  });
});

describe('Karte vergeben (the teacher gives a card to another child)', () => {
  const reihum = () => {
    const s = beispiel();
    return ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ids(s, 'Mia', 'Tom', 'Ben'), zuhoeren: true }));
  };

  it('the current card to another child: it reads now, on its iPad; the order goes on as before', () => {
    let s = vor(reihum(), 'a1', 1); // Tom at iPad 2
    s = ok(vorgelesen(s, H.id));
    const t = ok(karteVergeben(s, 1, kid(s, 'Ben')));
    expect(dran(t)).toEqual({ kind: { id: kid(s, 'Ben'), name: 'Ben' }, geraet: A });
    expect(an(t, 'a1').vorgelesen).toBe(false); // the new reader reads it anew
    expect([A, B].map((g) => duBistDran(t, g.id))).toEqual([true, false]);
    expect(nein(weiter(t, B.id, 1))).toMatch(/^Gerade ist Ben dran/);
    expect(leser(t, 'a1', 0, 4)).toEqual(['Mia', 'Ben', 'Ben', 'Mia', 'Tom']);
  });

  it('a later card; back to the order with `null`; the same reader again changes nothing', () => {
    const s = reihum();
    const t = ok(karteVergeben(s, 3, kid(s, 'Tom')));
    expect(leser(t, 'a1', 0, 4)).toEqual(['Mia', 'Tom', 'Ben', 'Tom', 'Tom']);
    expect(an(t, 'a1').vorgelesen).toBe(false);
    expect(ok(karteVergeben(t, 3, kid(s, 'Tom')))).toBe(t);
    expect(leser(ok(karteVergeben(t, 3, null)), 'a1', 0, 4)).toEqual(['Mia', 'Tom', 'Ben', 'Mia', 'Tom']);
    expect(ok(karteVergeben(s, 3, null))).toBe(s);
    // Assigning the current card to its reader keeps „Vorgelesen ✓“.
    const gelesen = ok(vorgelesen(s, H.id));
    expect(an(ok(karteVergeben(gelesen, 0, kid(s, 'Mia'))), 'a1').vorgelesen).toBe(true);
  });

  it('refused: a card gone by, a card that does not exist or is too far ahead, a child of no or another task, an iPad', () => {
    const s = vor(reihum(), 'a1', 2);
    expect(nein(karteVergeben(s, 1, kid(s, 'Mia')))).toBe('Diese Karte ist schon vorbei.');
    expect(nein(karteVergeben(s, 26, kid(s, 'Mia')))).toBe('Diese Karte gibt es nicht.');
    expect(nein(karteVergeben(s, 2 + VORAUS + 1, kid(s, 'Mia')))).toBe(`Höchstens ${VORAUS} Karten im Voraus.`);
    expect(karteVergeben(s, 2 + VORAUS, kid(s, 'Mia')).ok).toBe(true);
    expect(nein(karteVergeben(s, 2, kid(s, 'Lea')))).toBe('„Lea“ macht bei dieser Aufgabe nicht mit.');
    expect(nein(karteVergeben(s, 2, 'k99'))).toBe('Dieses Kind gibt es in der Stunde nicht.');
    expect(nein(karteVergeben(s, 2, kid(s, 'Mia'), 'a3'))).toBe(KEINE_AUFGABE);
    const anfrage: Anfrage = { typ: 'vergeben', aufgabe: 'a1', karte: 2, kind: kid(s, 'Mia') };
    expect(nein(anwenden(s, anfrage, A.id))).toBe(NUR_LEHRERGERAET);
    expect(dran(ok(anwenden(s, anfrage, H.id)))?.kind.name).toBe('Mia');
  });

  it('a card given to a child without a device: nobody has it, the host turns on', () => {
    const s = ok(kindVerlaesst(ok(karteVergeben(reihum(), 0, kid(beispiel(), 'Ben'))), kid(beispiel(), 'Ben')));
    expect(leserBei(s, 0)?.name).toBe('Ben');
    expect(dran(s)).toBeUndefined();
    expect(nein(weiter(s, A.id, 0))).toBe('Blättern darf gerade nur das Lehrergerät.');
    expect(an(ok(weiter(s, H.id, 0)), 'a1').karte).toBe(1);
  });

  it('the state stays small: hand-set readers are kept near the current card only', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', MAX_KARTEN, 1, { kinder: ids(s0, 'Mia', 'Tom', 'Ben') }));
    for (let k = 0; k <= VORAUS; k++) s = ok(karteVergeben(s, k, kid(s0, 'Ben')));
    expect(Object.keys(an(s, 'a1').vergeben)).toHaveLength(VORAUS + 1);
    s = vor(s, 'a1', 100);
    for (let k = 100; k <= 100 + VORAUS; k++) s = ok(karteVergeben(s, k, kid(s0, 'Tom')));
    s = ok(reiheAendern(s, ids(s0, 'Tom', 'Ben', 'Mia'))); // locks the cards 60–100
    const karten = Object.keys(an(s, 'a1').vergeben).map(Number);
    expect(Math.min(...karten)).toBe(100 - RUECKBLICK);
    expect(Math.max(...karten)).toBe(100 + VORAUS);
    expect(karten).toHaveLength(MAX_VERGEBEN);
    // Going far back drops what lies too far ahead.
    let t = s;
    for (let i = 0; i < 30; i++) t = ok(zurueck(t, H.id));
    expect(Math.max(...Object.keys(an(t, 'a1').vergeben).map(Number))).toBe(70 + VORAUS);
  });

  it('a choice made anew drops the readers given for the cards of the other way', () => {
    const geschichte = (_id: string, _level: number, _seed: number, wahlen: readonly number[]) => [
      { art: 'karte' as const },
      { art: 'wahl' as const, optionen: 2, ...(wahlen[0] !== undefined ? { gewaehlt: wahlen[0] } : {}) },
      ...(wahlen[0] === undefined ? [] : [{ art: 'karte' as const }, { art: 'karte' as const }]),
    ];
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'geschichten', 2, 1, { kinder: ids(s0, 'Mia', 'Tom') }));
    s = ok(weiter(s, H.id));
    s = ok(anwenden(s, { typ: 'waehlen', aufgabe: 'a1', karte: 1, option: 0 }, H.id, geschichte));
    s = ok(karteVergeben(ok(karteVergeben(s, 1, kid(s0, 'Mia'))), 3, kid(s0, 'Mia')));
    expect(Object.keys(an(s, 'a1').vergeben)).toEqual(['1', '3']);
    s = ok(anwenden(s, { typ: 'waehlen', aufgabe: 'a1', karte: 1, option: 1 }, H.id, geschichte));
    expect(an(s, 'a1').vergeben).toEqual({ 1: kid(s0, 'Mia') });
  });

  it('regression: tapping the chosen answer again keeps the later answers and readers', () => {
    const geschichte = (_id: string, _level: number, _seed: number, wahlen: readonly number[]) => [
      { art: 'wahl' as const, optionen: 2, ...(wahlen[0] !== undefined ? { gewaehlt: wahlen[0] } : {}) },
      { art: 'wahl' as const, optionen: 2, ...(wahlen[1] !== undefined ? { gewaehlt: wahlen[1] } : {}) },
      { art: 'karte' as const },
    ];
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'geschichten', 2, 1, { kinder: ids(s0, 'Mia', 'Tom') }));
    s = ok(anwenden(s, { typ: 'waehlen', aufgabe: 'a1', karte: 0, option: 0 }, H.id, geschichte));
    s = ok(weiter(s, H.id));
    s = ok(anwenden(s, { typ: 'waehlen', aufgabe: 'a1', karte: 1, option: 1 }, H.id, geschichte));
    s = ok(karteVergeben(s, 2, kid(s0, 'Mia')));
    s = ok(zurueck(s, H.id));
    s = ok(anwenden(s, { typ: 'waehlen', aufgabe: 'a1', karte: 0, option: 0 }, H.id, geschichte));
    expect(an(s, 'a1').wahlen).toEqual([0, 1]);
    expect(an(s, 'a1').vergeben).toEqual({ 2: kid(s0, 'Mia') });
  });
});

describe('a child taken out while it holds a card (regression)', () => {
  it('Reihum: the card goes back to the order and is read anew', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Ben'), zuhoeren: true }));
    s = ok(vorgelesen(ok(karteVergeben(s, 0, kid(s0, 'Ben'))), H.id));
    const u = ok(kindWeg(s, kid(s0, 'Ben')));
    expect(an(u, 'a1').vergeben).toEqual({});
    expect(leserBei(u, 0)?.name).toBe('Mia');
    expect(an(u, 'a1').vorgelesen).toBe(false);
  });

  it('Schnappen: the card is open again for the others', () => {
    const s0 = beispiel();
    const tom = ok(schnappen(schnapp(), B.id, kid(s0, 'Tom'), 0));
    const u = ok(kindWeg(tom, kid(s0, 'Tom')));
    expect(namen(schnappenDarf(u))).toEqual(['Mia', 'Ben']);
  });

  it('Schnappen: the one who holds the current card leaves — it is read out anew', () => {
    const s0 = beispiel();
    let s = ok(schnappen(schnapp(beispiel(), true), B.id, kid(s0, 'Tom'), 0));
    s = ok(vorgelesen(s, H.id));
    expect(an(s, 'a1').vorgelesen).toBe(true);
    // Another child leaving does not touch it …
    expect(an(ok(kindWeg(s, kid(s0, 'Mia'))), 'a1').vorgelesen).toBe(true);
    // … the reader leaving does.
    expect(an(ok(kindWeg(s, kid(s0, 'Tom'))), 'a1').vorgelesen).toBe(false);
  });
});

describe('„Vorgelesen“ on a finished task', () => {
  it('is refused', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', 2, 1, { kinder: ids(s0, 'Mia', 'Tom'), zuhoeren: true }));
    s = ok(weiter(ok(vorgelesen(s, H.id)), H.id, 0));
    s = ok(weiter(ok(vorgelesen(s, H.id)), H.id, 1));
    expect(an(s, 'a1').karte).toBe(2);
    expect(nein(vorgelesen(s, H.id))).toBe('Die Übung ist schon geschafft.');
  });
});

describe('Reihum: a child taken out in the middle of a card (regression)', () => {
  const s0 = beispiel();
  const k = (name: string) => kid(s0, name);
  // Mia → Tom → Ben with „Erst zuhören“: card 1 is Tom's and read out.
  const mitten = (): Stand => {
    const s = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Ben'), zuhoeren: true }));
    return ok(vorgelesen(ok(weiter(s, H.id, 0)), H.id));
  };
  const leser = (s: Stand, ...karten: number[]) => karten.map((n) => leserBei(s, n)?.name);

  it('another child: the reader keeps the card, its successor follows', () => {
    for (const [weg, rest] of [['Mia', ['Tom', 'Ben', 'Tom']], ['Ben', ['Tom', 'Mia', 'Tom']]] as const) {
      const t = ok(kindWeg(mitten(), k(weg)));
      expect(leser(t, 1, 2, 3)).toEqual(rest);
      expect(an(t, 'a1').vorgelesen).toBe(true);
    }
  });

  it('cards before stay with who read them', () => {
    let s = mitten();
    for (const karte of [1, 2]) s = ok(weiter(s, H.id, karte)); // card 3: Mia again
    expect(leser(ok(kindWeg(s, k('Tom'))), 0, 2, 3)).toEqual(['Mia', 'Ben', 'Mia']);
    expect(leser(ok(kindWeg(mitten(), k('Ben'))), 0)).toEqual(['Mia']);
  });

  it('the reader itself: its successor takes over and reads anew', () => {
    const t = ok(kindWeg(mitten(), k('Tom')));
    expect(leser(t, 0, 1, 2, 3)).toEqual(['Mia', 'Ben', 'Mia', 'Ben']);
    expect(an(t, 'a1').vorgelesen).toBe(false);
    expect(hostNachrichtLesen(standText(t)).ok).toBe(true);
  });

  it('a card given by hand: nobody is skipped when the child whose place it took leaves', () => {
    const t = ok(kindWeg(ok(karteVergeben(mitten(), 1, k('Mia'))), k('Tom')));
    expect(leser(t, 1, 2, 3)).toEqual(['Mia', 'Ben', 'Mia']);
  });

  // Mia → Tom → Ben → Lea, on card `karte`.
  const viere = (karte = 0): Stand => {
    let s = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Lea', 'Ben') }));
    for (let i = 0; i < karte; i += 1) s = ok(weiter(s, H.id, i));
    return s;
  };
  const kasten = (s: Stand) => naechsteReihe(s).map((x) => x.name);

  it('the order was set anew on this card: its first child takes over, not the last (R101-S1)', () => {
    for (const karte of [0, 5]) {
      const s = viere(karte);
      const jetzt = leser(s, karte)[0] as string;
      const [a, b, c] = kasten(s).filter((n) => n !== jetzt) as [string, string, string];
      const neu = ok(reiheAendern(s, [k(a), k(b), k(jetzt), k(c)]));
      expect(hostNachrichtLesen(standText(neu)).ok).toBe(true);
      for (const t of [neu, ok(zurueck(ok(weiter(neu, H.id)), H.id))]) {
        const u = ok(kindWeg(t, k(jetzt)));
        expect(leser(u, karte, karte + 1, karte + 2, karte + 3)).toEqual([a, b, c, a]);
        expect(kasten(u)).toEqual([b, c, a]);
      }
      // Another child leaves first, then the reader: the same rule.
      const zwei = ok(kindWeg(ok(kindWeg(neu, k(c))), k(jetzt)));
      expect(leser(zwei, karte, karte + 1, karte + 2)).toEqual([a, b, a]);
    }
  });

  it('a card given by hand, then the child whose turn it was leaves, then the reader: the first of the order takes over', () => {
    const s = ok(kindWeg(ok(karteVergeben(viere(), 0, k('Ben'))), k('Mia')));
    expect(kasten(s)).toEqual(['Tom', 'Ben', 'Lea']);
    const t = ok(kindWeg(s, k('Ben')));
    expect(leser(t, 0, 1, 2)).toEqual(['Tom', 'Lea', 'Tom']);
  });

  it('a card given by hand goes back to the child whose turn it was, also after another child left', () => {
    let s = ok(kindWeg(viere(), k('Ben')));
    s = ok(kindWeg(ok(karteVergeben(s, 0, k('Tom'))), k('Tom')));
    expect(leser(s, 0, 1, 2)).toEqual(['Mia', 'Lea', 'Mia']);
  });

  it('gone back behind a new order: the turns go on as they were, only without the child that leaves (R102-S1)', () => {
    // Mia, Tom, Ben, Lea; on card 2 (Ben) the order from card 3 on becomes Lea, Mia, Ben, Tom.
    const neu = ok(reiheAendern(viere(2), [k('Lea'), k('Mia'), k('Ben'), k('Tom')]));
    const zurueckAuf = (karte: number) => {
      let s = neu;
      while (an(s, 'a1').karte > karte) s = ok(zurueck(s, H.id));
      return s;
    };
    const karten = [0, 1, 2, 3, 4, 5, 6, 7];
    for (const karte of [2, 1, 0]) {
      const s = zurueckAuf(karte);
      for (const weg of ['Mia', 'Tom', 'Ben', 'Lea']) {
        const vorher = leser(s, ...karten.slice(karte));
        const nachher = vorher.filter((n) => n !== weg);
        const t = ok(kindWeg(s, k(weg)));
        expect(leser(t, ...karten.slice(karte, karte + nachher.length))).toEqual(nachher);
        expect(kasten(t)).toEqual([...new Set(leser(t, ...[1, 2, 3, 4, 5, 6].map((i) => karte + i)))]);
        expect(hostNachrichtLesen(standText(t)).ok).toBe(true);
      }
    }
  });

  it('two children taken out one after the other, the second after going back (R102-S1)', () => {
    let s = ok(kindWeg(viere(3), k('Mia'))); // Mia, Tom, Ben read; Lea reads card 3
    expect(leser(s, 3, 4, 5, 6)).toEqual(['Lea', 'Tom', 'Ben', 'Lea']);
    s = ok(zurueck(ok(zurueck(s, H.id)), H.id)); // Tom reads card 1 again
    expect(leser(ok(kindWeg(s, k('Tom'))), 1, 2, 3, 4)).toEqual(['Ben', 'Lea', 'Ben', 'Lea']);
  });

  it('a later card given by hand stays with its child; the child whose turn it took leaves: nobody else loses a turn', () => {
    // Mia, Tom, Ben, Lea: card 2 (Ben's) goes to Mia, then Ben leaves.
    const s = ok(kindWeg(ok(karteVergeben(viere(), 2, k('Mia'))), k('Ben')));
    expect(leser(s, 0, 1, 2, 3, 4, 5)).toEqual(['Mia', 'Tom', 'Mia', 'Lea', 'Mia', 'Tom']);
    // Another child leaves: the card stays given, and it is still Ben's turn it took, not Lea's.
    const t = ok(kindWeg(ok(karteVergeben(viere(), 2, k('Mia'))), k('Tom')));
    expect(leser(t, 0, 1, 2, 3, 4, 5)).toEqual(['Mia', 'Lea', 'Mia', 'Mia', 'Ben', 'Lea']);
    expect(kasten(t)).toEqual(['Lea', 'Mia', 'Ben']);
    // Its child leaves: the card goes back to the order.
    const v = ok(kindWeg(ok(karteVergeben(viere(), 2, k('Mia'))), k('Mia')));
    expect(leser(v, 0, 1, 2, 3)).toEqual(['Tom', 'Ben', 'Lea', 'Tom']);
  });

  it('gone back behind a new order: the order shown is who reads next, and a change of it counts from the next card on', () => {
    const neu = ok(reiheAendern(viere(2), [k('Lea'), k('Mia'), k('Ben'), k('Tom')]));
    const s = ok(zurueck(ok(zurueck(neu, H.id)), H.id)); // Mia again; then Tom and Ben, who read these cards
    expect(kasten(s)).toEqual(['Tom', 'Ben', 'Lea', 'Mia']);
    const t = ok(reiheAendern(s, [k('Ben'), k('Tom'), k('Lea'), k('Mia')]));
    expect(kasten(t)).toEqual(['Ben', 'Tom', 'Lea', 'Mia']);
    expect(leser(t, 0, 1, 2, 3, 4, 5)).toEqual(['Mia', 'Ben', 'Tom', 'Lea', 'Mia', 'Ben']);
  });

  it('gone back behind a new order, then a new choice: the order shown goes on from the next card', () => {
    const wahl = (_u: string, _l: number, _s: number, w: readonly number[]) => [
      { art: 'karte' as const },
      { art: 'wahl' as const, optionen: 2, ...(w[0] === undefined ? {} : { gewaehlt: w[0] }) },
      ...(w[0] === undefined ? [] : Array.from({ length: 6 }, () => ({ art: 'karte' as const }))),
    ];
    let s = ok(uebungStarten(s0, 'geschichten', 2, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Lea', 'Ben') }));
    s = ok(waehlen(ok(weiter(s, H.id)), H.id, 1, 0, wahl));
    s = ok(weiter(ok(weiter(s, H.id)), H.id));
    s = ok(reiheAendern(s, [k('Lea'), k('Mia'), k('Tom'), k('Ben')])); // Lea reads card 3
    s = ok(zurueck(ok(zurueck(s, H.id)), H.id));
    expect(leser(s, 1, 2, 3, 4, 5)).toEqual(['Tom', 'Ben', 'Lea', 'Lea', 'Mia']);
    expect(kasten(s)).toEqual(['Ben', 'Lea', 'Mia', 'Tom']);
    s = ok(waehlen(s, H.id, 1, 1, wahl));
    expect(leser(s, 0, 1, 2, 3, 4, 5)).toEqual(['Mia', 'Tom', 'Ben', 'Lea', 'Mia', 'Tom']);
  });

  it('a new choice after going back shortens the steps: the order counts from the next card on again', () => {
    const wahl = (_u: string, _l: number, _s: number, w: readonly number[]) => [
      { art: 'wahl' as const, optionen: 2, ...(w[0] === undefined ? {} : { gewaehlt: w[0] }) },
      ...Array.from({ length: w[0] === 1 ? 1 : 6 }, () => ({ art: 'karte' as const })),
    ];
    let s = ok(uebungStarten(s0, 'geschichten', 7, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Ben') }));
    s = ok(waehlen(s, H.id, 0, 0, wahl));
    for (let i = 0; i < 4; i += 1) s = ok(weiter(s, H.id));
    s = ok(reiheAendern(s, naechsteReihe(s).map((x) => x.id).reverse()));
    for (let i = 0; i < 4; i += 1) s = ok(zurueck(s, H.id));
    s = ok(waehlen(s, H.id, 0, 1, wahl));
    expect(an(s, 'a1').karten).toBe(2);
    expect(hostNachrichtLesen(standText(s)).ok).toBe(true);
  });

  it('all of them taken out: the order is never empty, every device takes the state', () => {
    let s = mitten();
    for (const name of ['Tom', 'Mia', 'Ben']) {
      s = ok(kindWeg(s, k(name)));
      expect(hostNachrichtLesen(standText(s)).ok).toBe(true);
    }
    expect(an(s, 'a1').reihe.length).toBeGreaterThan(0);
    expect(leserBei(s, 1)).toBeUndefined();
  });
});

describe('Schnappen', () => {
  it('at the start nobody has the card: all of the task may grab it, only the host may turn', () => {
    const s = schnapp();
    expect(an(s, 'a1').modus).toBe('schnappen');
    expect(leserBei(s, 0)).toBeUndefined();
    expect(dran(s)).toBeUndefined();
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom', 'Ben']);
    expect([A, B, C].map((g) => imAuftrag(s, g.id))).toEqual([true, true, false]);
    expect([H, A, B].map((g) => darfBlaettern(s, g.id))).toEqual([true, false, false]);
    expect(nein(weiter(s, A.id, 0))).toBe('Blättern darf gerade nur das Lehrergerät.');
    expect(namen(naechsteReihe(s))).toEqual([]); // no order to change
  });

  it('the first grab wins; a late one is refused, the same child again changes nothing', () => {
    const s = schnapp();
    const tom = ok(schnappen(s, B.id, kid(s, 'Tom'), 0));
    expect(dran(tom)).toEqual({ kind: { id: kid(s, 'Tom'), name: 'Tom' }, geraet: B });
    expect(nein(schnappen(tom, A.id, kid(s, 'Mia'), 0))).toBe('Zu spät – Tom ist schon dran.');
    expect(ok(schnappen(tom, B.id, kid(s, 'Tom'), 0))).toBe(tom);
    expect(schnappenDarf(tom)).toEqual([]);
    // Now Tom's iPad reads: „Weiter“ there, as in a round.
    expect(darfBlaettern(tom, B.id)).toBe(true);
    expect(an(ok(weiter(tom, B.id, 0)), 'a1').karte).toBe(1);
  });

  it('who read waits until everyone had a card; the last one gets it by itself; then a new round', () => {
    let s = ok(weiter(ok(schnappen(schnapp(), B.id, kid(beispiel(), 'Tom'), 0)), B.id, 0)); // card 1
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Ben']);
    expect(nein(schnappen(s, B.id, kid(s, 'Tom'), 1))).toBe('Tom war in dieser Runde schon dran – erst sind die anderen dran.');
    s = ok(schnappen(s, A.id, kid(s, 'Ben'), 1));
    s = ok(weiter(s, A.id, 1)); // card 2: only Mia has not read — she has it at once
    expect(leserBei(s, 2)?.name).toBe('Mia');
    expect(schnappenDarf(s)).toEqual([]);
    expect(duBistDran(s, A.id)).toBe(true);
    s = ok(weiter(s, A.id, 2)); // card 3: a new round
    expect(leserBei(s, 3)).toBeUndefined();
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom', 'Ben']);
  });

  it('a card nobody grabbed: the host skips it — it counts for nobody', () => {
    let s = ok(weiter(schnapp(), H.id, 0)); // card 0 skipped
    expect(leserBei(s, 0)).toBeUndefined();
    s = ok(schnappen(s, A.id, kid(s, 'Mia'), 1));
    s = ok(weiter(ok(weiter(s, H.id, 1)), H.id, 2)); // card 2 skipped too
    expect(namen(schnappenDarf(s))).toEqual(['Tom', 'Ben']);
  });

  it('the teacher can always give the card to anyone of the task — over the round; `null` opens it again', () => {
    let s = ok(weiter(ok(schnappen(schnapp(), B.id, kid(beispiel(), 'Tom'), 0)), H.id, 0));
    s = ok(karteVergeben(s, 1, kid(s, 'Tom'))); // Tom again, though he read in this round
    expect(dran(s)?.kind.name).toBe('Tom');
    s = ok(weiter(s, B.id, 1));
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Ben']); // Tom read twice, the others not yet
    // Given ahead: card 3 for Ben — card 2 stays open, and when card 3 comes Ben reads it.
    s = ok(karteVergeben(s, 3, kid(s, 'Ben')));
    expect(leserBei(s, 3)?.name).toBe('Ben');
    s = ok(karteVergeben(s, 2, kid(s, 'Mia')));
    expect(leserBei(ok(karteVergeben(s, 2, null)), 2)).toBeUndefined();
  });

  it('refused: from another iPad, a child of no or another task, a card gone by, a round task, a done one', () => {
    const s = schnapp();
    expect(nein(schnappen(s, B.id, kid(s, 'Mia'), 0))).toBe('„Mia“ sitzt nicht an diesem Gerät.');
    expect(nein(schnappen(s, H.id, kid(s, 'Mia'), 0))).toBe('„Mia“ sitzt nicht an diesem Gerät.');
    expect(nein(schnappen(s, B.id, kid(s, 'Lea'), 0))).toBe('„Lea“ macht bei dieser Aufgabe nicht mit.');
    expect(nein(schnappen(s, B.id, 'k99', 0))).toBe('Dieses Kind gibt es in der Stunde nicht.');
    expect(nein(schnappen(ok(weiter(s, H.id, 0)), A.id, kid(s, 'Mia'), 0))).toBe('Die Karte hat schon gewechselt.');
    expect(nein(schnappen(vor(s, 'a1', 26), A.id, kid(s, 'Mia'), 26))).toBe('Die Übung ist schon geschafft.');
    const s0 = beispiel();
    const rund = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia', 'Tom') }));
    expect(nein(schnappen(rund, A.id, kid(s0, 'Mia'), 0))).toBe('Bei dieser Aufgabe ist man reihum dran.');
    // An iPad of another task may not grab here.
    const zwei = ok(uebungStarten(s, 'plus', 10, 1, { kinder: ids(s0, 'Ida') }));
    expect(nein(anwenden(zwei, { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: kid(s0, 'Ida') }, C.id))).toBe('„Ida“ macht bei dieser Aufgabe nicht mit.');
  });

  it('children taken out or without a device do not count: nobody waits for them', () => {
    let s = ok(kindVerlaesst(schnapp(), kid(beispiel(), 'Ben'))); // Mia, Tom left to count
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom']);
    s = ok(weiter(ok(schnappen(s, B.id, kid(s, 'Tom'), 0)), B.id, 0));
    expect(leserBei(s, 1)?.name).toBe('Mia'); // the last of the round, by itself
    s = ok(weiter(s, A.id, 1));
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom']);
    // Ben back at iPad 1: Mia and Tom finished their round, a new one begins with all three (regression:
    // a round once ended stays ended — counted from its first card, not from a window that moves).
    s = ok(kindSetzen(s, kid(s, 'Ben'), A.id));
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom', 'Ben']);
    s = ok(weiter(ok(schnappen(s, A.id, kid(s, 'Ben'), 2)), A.id, 2));
    expect(namen(schnappenDarf(s))).toEqual(['Mia', 'Tom']);
    // Mia taken out of the lesson: Tom is the only one left who has not read — the open card is his by itself.
    s = ok(kindWeg(s, kid(s, 'Mia')));
    expect(leserBei(s, 3)?.name).toBe('Tom');
  });

  it('a task of one child: it has every card by itself', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', 5, 1, { kinder: ids(s0, 'Ida'), modus: 'schnappen' }));
    for (let k = 0; k < 5; k++) {
      expect(dran(s)?.kind.name).toBe('Ida');
      s = ok(weiter(s, C.id, k));
    }
    expect(an(s, 'a1').karte).toBe(5);
  });

  it('with „Erst zuhören“: grabbed, the reader reads out first — „Vorgelesen ✓“ as in a round', () => {
    let s = schnapp(beispiel(), true);
    expect(nein(vorgelesen(s, A.id, 0))).toBe('„Vorgelesen“ tippen darf gerade nur das Lehrergerät.');
    s = ok(schnappen(s, A.id, kid(s, 'Ben'), 0));
    expect(nein(weiter(s, A.id, 0))).toBe('Erst „Vorgelesen ✓“ tippen.');
    expect(nein(vorgelesen(s, B.id, 0))).toMatch(/^Gerade ist Ben dran/);
    s = ok(vorgelesen(s, A.id, 0));
    expect(an(ok(weiter(s, A.id, 0)), 'a1')).toMatchObject({ karte: 1, vorgelesen: false });
  });

  it('two tasks: grabbing in one leaves the other as it was', () => {
    const s0 = beispiel();
    let s = ok(uebungStarten(s0, 'zoo', 5, 1, { kinder: ids(s0, 'Mia', 'Ben'), modus: 'schnappen' }));
    s = ok(uebungStarten(s, 'zoo', 5, 1, { kinder: ids(s0, 'Tom', 'Lea'), modus: 'schnappen' }));
    s = ok(anwenden(s, { typ: 'schnappen', aufgabe: 'a2', karte: 0, kind: kid(s0, 'Lea') }, B.id));
    expect([leserBei(s, 0, 'a1'), leserBei(s, 0, 'a2')?.name]).toEqual([undefined, 'Lea']);
    expect(nein(anwenden(s, { typ: 'schnappen', aufgabe: 'a2', karte: 0, kind: kid(s0, 'Mia') }, A.id))).toBe('Zu spät – Lea ist schon dran.');
  });
});

describe('Nachrichten mit Aufgabe (read strictly)', () => {
  const fehler = (text: string) => {
    const r = anfrageLesen(text);
    return r.ok ? 'gelesen' : r.fehler;
  };
  const NEU: readonly Anfrage[] = [
    { typ: 'weiter', aufgabe: 'a2', karte: 0 },
    { typ: 'zurueck', aufgabe: 'a19', karte: 3 },
    { typ: 'vorgelesen', aufgabe: 'a1', karte: 2 },
    { typ: 'waehlen', aufgabe: 'a1', karte: 4, option: 1 },
    { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: 'k3' },
    { typ: 'reihe', aufgabe: 'a1', reihe: ['k3', 'k1', 'k2'] },
    { typ: 'vergeben', aufgabe: 'a1', karte: 5, kind: 'k2' },
    { typ: 'vergeben', aufgabe: 'a1', karte: 5, kind: null },
  ];

  it('the requests about a task read back exactly as they were sent', () => {
    for (const a of NEU) expect(anfrageLesen(anfrageText(a))).toEqual({ ok: true, nachricht: a });
  });

  it('a task id, a child id or an order that breaks a rule is refused with the field', () => {
    const falsch: [string, Record<string, unknown>][] = [
      ['aufgabe', { typ: 'weiter', karte: 0 }],
      ['aufgabe', { typ: 'weiter', aufgabe: 'a0', karte: 0 }],
      ['aufgabe', { typ: 'weiter', aufgabe: 'a100', karte: 0 }],
      ['aufgabe', { typ: 'weiter', aufgabe: 'A1', karte: 0 }],
      ['aufgabe', { typ: 'weiter', aufgabe: 1, karte: 0 }],
      ['aufgabe', { typ: 'reihe', aufgabe: '__proto__', reihe: [] }],
      ['kind', { typ: 'schnappen', aufgabe: 'a1', karte: 0 }],
      ['kind', { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: null }],
      ['kind', { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: 'Mia' }],
      ['kind', { typ: 'vergeben', aufgabe: 'a1', karte: 0 }],
      ['kind', { typ: 'vergeben', aufgabe: 'a1', karte: 0, kind: 'k0' }],
      ['karte', { typ: 'vergeben', aufgabe: 'a1', karte: -1, kind: 'k1' }],
      ['reihe', { typ: 'reihe', aufgabe: 'a1' }],
      ['reihe', { typ: 'reihe', aufgabe: 'a1', reihe: 'k1' }],
      ['reihe', { typ: 'reihe', aufgabe: 'a1', reihe: ['k1', 'Mia'] }],
      ['reihe', { typ: 'reihe', aufgabe: 'a1', reihe: Array.from({ length: MAX_TEILNEHMER + 1 }, (_, i) => `k${i + 1}`) }],
    ];
    for (const [feld, o] of falsch) expect(fehler(JSON.stringify(o))).toBe(`Feld „${feld}“ fehlt oder stimmt nicht.`);
    expect(fehler('{"typ":"schnappen","aufgabe":"a1","karte":0,"kind":"k1","geraet":"ipad-1"}')).toBe('Unbekanntes Feld „geraet“.');
    expect(fehler('{"typ":"aufgabeStarten","aufgabe":"a1"}')).toBe('Unbekannte Anfrage.'); // starting is the host's alone
    expect(anfrageText({ typ: 'reihe', aufgabe: 'a19', reihe: Array.from({ length: MAX_TEILNEHMER }, (_, i) => `k${999970 + i}`) }).length * 2).toBeLessThanOrEqual(MAX_ANFRAGE);
  });

  it('a state with several tasks reads back exactly — also with grabs, a new order and cards given', () => {
    let s = zweiAufgaben();
    s = ok(reiheAendern(vor(s, 'a1', 3), ids(s, 'Ben', 'Mia'), 'a1'));
    s = ok(karteVergeben(s, 5, kid(s, 'Ben'), 'a1'));
    s = ok(uebungStarten(s, 'zoo', 5, 1, { kinder: ids(s, 'Ida'), modus: 'schnappen', zuhoeren: true }));
    expect(s.aufgaben).toHaveLength(3);
    expect(hostNachrichtLesen(standText(s))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
  });

  it('a state that breaks a rule of the tasks is refused as a whole, with the rule', () => {
    const s = zweiAufgaben();
    const [a1, a2] = s.aufgaben;
    if (!a1 || !a2) throw new Error('zwei Aufgaben fehlen');
    const r = (stand: unknown) => {
      const x = hostNachrichtLesen(JSON.stringify({ typ: 'stand', stand }));
      return x.ok ? 'gelesen' : x.fehler;
    };
    const kaputt: [string, unknown][] = [
      ['Aufgaben fehlen oder sind zu viele.', { ...s, aufgaben: {} }],
      ['Aufgaben fehlen oder sind zu viele.', { ...s, aufgaben: Array.from({ length: MAX_AUFGABEN + 1 }, () => a1) }],
      ['Eine Aufgabe steht doppelt da.', { ...s, aufgaben: [a1, { ...a2, aufgabe: 'a1' }] }],
      ['Ein Kind steht in zwei Aufgaben.', { ...s, aufgaben: [a1, { ...a2, reihe: [...a2.reihe, kid(s, 'Mia')] }] }],
      // Ben (task 1) seated at iPad 2, which does task 2: iPad 2 in both.
      ['Ein Gerät ist in zwei Aufgaben.', { ...s, sitzt: { ...s.sitzt, [kid(s, 'Ben')]: B.id } }],
      ['Kennung der Aufgabe ungültig.', { ...s, aufgaben: [{ ...a1, aufgabe: 'b1' }] }],
      ['Kennung der Aufgabe ungültig.', { ...s, aufgaben: [{ ...a1, aufgabe: 'a0' }] }],
      ['Art der Aufgabe ungültig.', { ...s, aufgaben: [{ ...a1, modus: 'unbekannt' }] }],
      ['Übung ungültig.', { ...s, aufgaben: [{ ...a1, modus: undefined }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: [] }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: { x: 'k1' } }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: { '01': 'k1' } }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: { 26: 'k1' } }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: { 2: 'Mia' } }] }],
      ['Vergebene Karten ungültig.', { ...s, aufgaben: [{ ...a1, vergeben: { 2: null } }] }],
      [
        'Vergebene Karten ungültig.',
        { ...s, aufgaben: [{ ...a1, karten: 500, vergeben: Object.fromEntries(Array.from({ length: MAX_VERGEBEN + 1 }, (_, i) => [i, 'k1'])) }] },
      ],
    ];
    for (const [grund, stand] of kaputt) expect(r(stand)).toBe(`Stand ungültig: ${grund}`);
    const proto = standText(s).replace('"vergeben":{}', '"vergeben":{"__proto__":"k1"}');
    expect(r(JSON.parse(proto).stand)).toBe('Stand ungültig: Vergebene Karten ungültig.');
    expect(r({ ...s, aufgaben: [{ ...a1, karten: 500, vergeben: Object.fromEntries(Array.from({ length: MAX_VERGEBEN }, (_, i) => [i, 'k1'])) }] })).toBe('gelesen');
  });

  it('the largest state with as many tasks as can run fits twice into a message', () => {
    const name = (i: number, zeichen: string) => `${zeichen.repeat(MAX_NAME - 1)}${String.fromCodePoint(0x1f400 + i)}`;
    const gid = (i: number) => `${'g'.repeat(62)}${String(i).padStart(2, '0')}`;
    let s = ok(stundeNeu({ id: gid(0), name: name(0, '\\') }, 'k'.repeat(64)));
    for (let i = 1; i < MAX_GERAETE; i++) s = ok(geraetDazu(s, { id: gid(i), name: name(i, '\\') }));
    for (let i = 0; i < MAX_TEILNEHMER; i++) s = ok(kindNeu(s, name(i, '"'), gid(1 + (i % (MAX_GERAETE - 1)))));
    for (let i = 1; i < MAX_GERAETE; i++) {
      const kinder = kinderAn(s, gid(i)).map((k) => k.id);
      // One child: „Schnappen“ (it has every card by itself, each one kept); two: „Reihum“ (a new order locks the cards).
      const modus = kinder.length === 1 ? 'schnappen' : 'reihum';
      s = ok(uebungStarten(s, 'u'.repeat(64), MAX_KARTEN, MAX_SEED, { kinder, level: 50, zuhoeren: true, modus }));
    }
    expect(s.aufgaben).toHaveLength(MAX_AUFGABEN);
    // Every task 60 cards on, with readers kept as far back and given as far ahead as they can be.
    for (const u of s.aufgaben) {
      for (let i = 0; i < RUECKBLICK + VORAUS; i++) s = ok(weiter(s, gid(0), undefined, undefined, u.aufgabe));
      const kinder = kinderDerAufgabe(s, u.aufgabe);
      for (let k = 0; k <= VORAUS; k++) s = ok(karteVergeben(s, RUECKBLICK + VORAUS + k, (kinder[k % kinder.length] as Kind).id, u.aufgabe));
      if (u.modus === 'reihum') s = ok(reiheAendern(s, [...naechsteReihe(s, u.aufgabe)].reverse().map((k) => k.id), u.aufgabe));
    }
    for (const u of s.aufgaben) expect(Object.keys(u.vergeben).length).toBe(MAX_VERGEBEN);
    const text = standText(s);
    expect(text.length * 2).toBeLessThanOrEqual(MAX_STAND);
    expect(hostNachrichtLesen(text)).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
  });

  it('in the room: two tasks, two iPads — each asks for its own task, the host answers all, a late grab only its sender', () => {
    let host = schnapp(beispiel());
    host = ok(uebungStarten(host, 'plus', 10, 3, { kinder: ids(host, 'Ida') }));
    const bei = new Map<string, Stand | undefined>([[A.id, host], [B.id, host], [C.id, host]]);
    const meldungen: string[] = [];
    const zustellen = (von: string, a: Anfrage) => {
      const antwort = gastgeberEmpfaengt(host, anfrageText(a), von);
      host = antwort.stand;
      for (const text of antwort.senden) {
        for (const [ich, bisher] of bei) {
          const e = geraetEmpfaengt(bisher, text, H.id, ich);
          if (e.art === 'stand') bei.set(ich, e.stand);
          if (e.art === 'abgelehnt') meldungen.push(`${ich}: ${e.fehler}`);
        }
      }
    };
    // Tom (iPad 2) and Ben (iPad 1) grab card 0 of a1 at once — Tom's comes first.
    zustellen(B.id, { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: kid(host, 'Tom') });
    zustellen(A.id, { typ: 'schnappen', aufgabe: 'a1', karte: 0, kind: kid(host, 'Ben') });
    expect(meldungen).toEqual(['ipad-1: Zu spät – Tom ist schon dran.']);
    for (const x of bei.values()) expect(x).toEqual(host);
    // iPad 3 does its own task meanwhile.
    zustellen(C.id, { typ: 'weiter', aufgabe: 'a2', karte: 0 });
    expect([an(host, 'a1').karte, an(host, 'a2').karte]).toEqual([0, 1]);
    // An iPad cannot turn the other task.
    zustellen(C.id, { typ: 'weiter', aufgabe: 'a1', karte: 0 });
    expect(meldungen.at(-1)).toBe('ipad-3: Gerade ist Tom dran – Blättern dürfen nur das Gerät von Tom und das Lehrergerät.');
    expect(gastgeberEmpfaengt(host, anfrageText({ typ: 'vergeben', aufgabe: 'a1', karte: 0, kind: null }), A.id).senden).toEqual([
      abgelehntText(A.id, NUR_LEHRERGERAET),
    ]);
  });
});

describe('Schnappen bleibt gerecht – auch nach Karte 40', () => {
  for (const kinder of [2, 3]) {
    it(`${kinder} Kinder, die immer zuerst schnappen wollen: in jeder Runde liest jedes genau einmal`, () => {
      let s = ok(stundeNeu({ id: 'laptop', name: 'Laptop' }, 'stunde-1'));
      for (const g of [{ id: 'ipad-1', name: 'iPad 1' }, { id: 'ipad-2', name: 'iPad 2' }]) s = ok(geraetDazu(s, g));
      for (const [name, g] of [['Mia', 'ipad-1'], ['Tom', 'ipad-2'], ['Ben', 'ipad-1']].slice(0, kinder) as [string, string][]) {
        s = ok(kindNeu(s, name, g));
      }
      s = ok(uebungStarten(s, 'g8', 90, 1, { kinder: s.kinder.map((k) => k.id), modus: 'schnappen' }));
      const wer: string[] = [];
      for (let k = 0; k < 90; k += 1) {
        let leser = leserBei(s, k, 'a1');
        if (!leser) {
          const darf = schnappenDarf(s, 'a1');
          const kind = darf[0]; // the greediest of those who may
          if (!kind) throw new Error(`Karte ${k}: niemand darf schnappen`);
          s = ok(schnappen(s, s.sitzt[kind.id] ?? '', kind.id, k, 'a1'));
          leser = leserBei(s, k, 'a1');
        }
        wer.push(leser?.name ?? '?');
        s = ok(weiter(s, 'laptop', k, undefined, 'a1'));
      }
      for (let i = 0; i + kinder <= 90; i += kinder) expect(new Set(wer.slice(i, i + kinder)).size, `Karten ${i}–${i + kinder - 1}: ${wer.slice(i, i + kinder).join(', ')}`).toBe(kinder);
      expect(Object.keys(aufgabeMitId(s, 'a1')?.vergeben ?? {}).length).toBeLessThanOrEqual(MAX_VERGEBEN);
    });
  }
});

describe('Ein Tipp unterwegs zählt nicht für ein anderes Kind', () => {
  it('Mia tippt, während das Lehrergerät die Karte Ben gibt (beide an iPad 1): ihr Tipp wird abgelehnt', () => {
    const s0 = beispiel();
    const s = ok(uebungStarten(s0, 'zoo', 26, 7, { kinder: ids(s0, 'Mia', 'Tom', 'Ben'), zuhoeren: true }));
    const mia = kid(s, 'Mia');
    const t = ok(karteVergeben(s, 0, kid(s, 'Ben')));
    for (const typ of ['vorgelesen', 'weiter'] as const) {
      expect(gastgeberEmpfaengt(t, anfrageText({ typ, aufgabe: 'a1', karte: 0, leser: mia }), A.id).senden).toEqual([
        abgelehntText(A.id, 'Diese Karte hat jetzt Ben.'),
      ]);
    }
    // Ben's own tap and one without `leser` (older pages) still count.
    expect(an(gastgeberEmpfaengt(t, anfrageText({ typ: 'vorgelesen', aufgabe: 'a1', karte: 0, leser: kid(s, 'Ben') }), A.id).stand, 'a1').vorgelesen).toBe(true);
    expect(an(gastgeberEmpfaengt(t, anfrageText({ typ: 'vorgelesen', aufgabe: 'a1', karte: 0 }), A.id).stand, 'a1').vorgelesen).toBe(true);
    expect(anfrageLesen(JSON.stringify({ typ: 'weiter', aufgabe: 'a1', karte: 0, leser: 5 })).ok).toBe(false);
    expect(anfrageLesen(JSON.stringify({ typ: 'weiter', aufgabe: 'a1', karte: 0, leser: null })).ok).toBe(true);
  });
});

describe('Schnappen: begrenzt, und Zurück behält die Leser', () => {
  const lang = () => {
    const s0 = beispiel();
    return ok(uebungStarten(s0, 'g7', 90, 1, { kinder: ids(s0, 'Mia', 'Tom', 'Ben'), modus: 'schnappen' }));
  };
  it('liest einer nie, gibt das Lehrergerät die Karten den anderen: höchstens MAX_VERGEBEN, jedes iPad nimmt den Stand', () => {
    let s = lang();
    for (let k = 0; k < 85; k += 1) {
      s = ok(karteVergeben(s, k, kid(s, k % 2 === 0 ? 'Mia' : 'Tom')));
      s = ok(weiter(s, H.id, k));
      expect(Object.keys(an(s, 'a1').vergeben).length).toBeLessThanOrEqual(MAX_VERGEBEN);
    }
    expect(geraetEmpfaengt(undefined, standText(s), H.id, A.id).art).toBe('stand');
    // Ben, the one who has not read in this round, has the open card by itself; the round is never older than
    // RUECKBLICK cards.
    expect(leserBei(s, 85, 'a1')?.name).toBe('Ben');
    expect(85 - an(s, 'a1').rundeAb).toBeLessThanOrEqual(RUECKBLICK);
  });
  it('„◀ Zurück“ nach einer Runde: die Karten zeigen weiter, wer sie gelesen hat', () => {
    let s = lang();
    for (const [k, name] of [[0, 'Mia'], [1, 'Tom'], [2, 'Ben']] as const) {
      s = ok(weiter(ok(schnappen(s, s.sitzt[kid(s, name)] ?? '', kid(s, name), k)), H.id, k));
    }
    s = ok(zurueck(s, H.id, 3));
    expect(leserBei(s, 2, 'a1')?.name).toBe('Ben');
    s = ok(zurueck(s, H.id, 2));
    expect(leserBei(s, 1, 'a1')?.name).toBe('Tom');
    // The round that is over stays over (it began anew at the current card), and every iPad takes the state.
    expect(an(s, 'a1').rundeAb).toBe(3);
    expect(geraetEmpfaengt(undefined, standText(s), H.id, A.id).art).toBe('stand');
  });
  it('„◀ Zurück“ und „Weiter ▶“ über den Anfang einer Runde: es dürfen dieselben Kinder schnappen wie vorher', () => {
    let s = lang();
    for (const [k, name] of [[0, 'Mia'], [1, 'Tom'], [2, 'Ben']] as const) {
      s = ok(weiter(ok(schnappen(s, s.sitzt[kid(s, name)] ?? '', kid(s, name), k)), H.id, k));
    }
    const hinUndHer = (n: number) => {
      for (let i = 0; i < n; i += 1) s = ok(zurueck(s, H.id));
      for (let i = 0; i < n; i += 1) s = ok(weiter(s, H.id));
      return schnappenDarf(s, 'a1').map((k) => k.name);
    };
    // A new round: all three. Regression: Ben „war in dieser Runde schon dran“.
    expect(hinUndHer(1)).toEqual(['Mia', 'Tom', 'Ben']);
    // Mia has read in the new round: the two others. Regression: Tom got the card by himself, Ben could not grab it.
    s = ok(weiter(ok(schnappen(s, s.sitzt[kid(s, 'Mia')] ?? '', kid(s, 'Mia'), 3)), H.id, 3));
    expect(hinUndHer(3)).toEqual(['Tom', 'Ben']);
    expect(leserBei(s, 4, 'a1')).toBeUndefined();
  });
  it('weiter zurück, als die Leser behalten werden: an den wieder offenen Karten liest keiner zweimal hintereinander', () => {
    let s = lang();
    const lesen = () => {
      const kind = schnappenDarf(s, 'a1')[0]; // the greediest of those who may
      if (kind) s = ok(schnappen(s, s.sitzt[kind.id] ?? '', kind.id));
      const name = leserBei(s, an(s, 'a1').karte, 'a1')?.name;
      s = ok(weiter(s, H.id));
      return name;
    };
    for (let k = 0; k < 30; k += 1) lesen();
    for (let k = 0; k < 30; k += 1) s = ok(zurueck(s, H.id));
    for (let k = 0; k <= VORAUS; k += 1) s = ok(weiter(s, H.id));
    expect(leserBei(s, VORAUS + 1, 'a1')).toBeUndefined();
    expect([lesen(), lesen(), lesen()]).toEqual(['Mia', 'Tom', 'Ben']);
  });
});
