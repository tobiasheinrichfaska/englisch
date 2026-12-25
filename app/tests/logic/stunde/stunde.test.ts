import { describe, expect, it } from 'vitest';
import { MAX_NAME, MAX_TEILNEHMER, zufall } from '../../../src/logic/uebungen/runde';
import {
  AM_LEHRERGERAET,
  FALSCHE_ZEICHEN,
  KEINE_AUFGABE,
  KEINE_UEBUNG,
  MAX_GERAETE,
  MAX_KARTEN,
  MAX_SEED,
  NUR_LEHRERGERAET,
  UNBEKANNTES_GERAET,
  UNBEKANNTES_KIND,
  MAX_VERGEBEN,
  aufgabeMitId,
  aufgabeVon,
  abgewaehltBereinigt,
  ausgewaehlt,
  darfBlaettern,
  dran,
  dranBei,
  duBistDran,
  gastgeber,
  geraetDazu,
  geraetMitId,
  geraetVon,
  geraetWeg,
  imAuftrag,
  istGastgeber,
  kindMitId,
  kindNeu,
  kindSetzen,
  kindUmbenennen,
  kindVerlaesst,
  kindWeg,
  kinderAn,
  kinderDerAufgabe,
  geraeteDerAufgabe,
  leserBei,
  freierName,
  namenAmGeraet,
  ohneGeraet,
  reiheFuer,
  schnappenDarf,
  stundeNeu,
  uebungBeenden,
  uebungStarten,
  vorgelesen,
  waehlen,
  weiter,
  zurueck,
  type Ablauf,
  type Ergebnis,
  type Geraet,
  type Kind,
  type Stand,
} from '../../../src/logic/stunde/stunde';
import {
  MAX_ANFRAGE,
  MAX_STAND,
  NICHT_IN_DER_STUNDE,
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

const neu = (): Stand => ok(stundeNeu(H, 'stunde-1'));

/** Laptop (the teacher's device), iPad 1, iPad 2 — Mia and Ben at iPad 1, Tom at iPad 2, Lea without a device. */
function beispiel(): Stand {
  let s = ok(geraetDazu(ok(geraetDazu(neu(), A)), B));
  s = ok(kindNeu(s, 'Mia', A.id));
  s = ok(kindNeu(s, 'Tom', B.id));
  s = ok(kindNeu(s, 'Ben', A.id));
  return ok(kindNeu(s, 'Lea'));
}

const kid = (s: Stand, name: string): string => {
  const k = s.kinder.find((x) => x.name === name);
  if (!k) throw new Error(`${name} fehlt`);
  return k.id;
};
const namen = (kinder: readonly Kind[]) => kinder.map((k) => k.name);
const namenVon = (s: Stand, ids: readonly string[]) => ids.map((id) => kindMitId(s, id)?.name);
/** Every child that sits at an iPad. */
const alle = (s: Stand) => s.kinder.filter((k) => geraetVon(s, k.id)).map((k) => k.id);
/** Who reads the cards `von`…`bis` as the order stands now. */
const leser = (s: Stand, von: number, bis: number) =>
  Array.from({ length: bis - von + 1 }, (_, i) => dranBei(s, von + i)?.kind.name);
const gestartet = (s: Stand) => ok(uebungStarten(s, 'zoo', 26, 7, { kinder: alle(s) }));
/** The host turns `n` cards on. */
function vor(s: Stand, n: number): Stand {
  let x = s;
  for (let i = 0; i < n; i++) x = ok(weiter(x, H.id));
  return x;
}

/** Frozen all the way down: any function that changed its input would throw. */
function eingefroren<T>(x: T): T {
  if (typeof x === 'object' && x !== null) {
    for (const v of Object.values(x)) eingefroren(v);
    Object.freeze(x);
  }
  return x;
}

const ALLE: readonly Anfrage[] = [
  { typ: 'hallo', name: 'iPad 3' },
  { typ: 'namen', namen: ['Ida', 'Max'] },
  { typ: 'kindNeu', name: 'Ida', geraet: 'ipad-1' },
  { typ: 'kindUmbenennen', kind: 'k1', name: 'Mila' },
  { typ: 'kindSetzen', kind: 'k4', geraet: 'ipad-2' },
  { typ: 'kindVerlaesst', kind: 'k1' },
  { typ: 'kindWeg', kind: 'k4' },
  { typ: 'weiter', aufgabe: 'a1', karte: 0 },
  { typ: 'zurueck', aufgabe: 'a1', karte: 3 },
  { typ: 'vorgelesen', aufgabe: 'a1', karte: 2 },
  { typ: 'waehlen', aufgabe: 'a1', karte: 4, option: 1 },
];
const NUR_VOM_LEHRERGERAET: readonly Anfrage[] = ALLE.filter((a) =>
  ['kindNeu', 'kindUmbenennen', 'kindSetzen', 'kindVerlaesst', 'kindWeg'].includes(a.typ),
);

describe('Stunde eröffnen', () => {
  it('the host opens the lesson: first device, version 1, no children, no exercise', () => {
    const s = ok(stundeNeu({ id: 'laptop', name: '  Laptop   Pult ' }, 'abc-123'));
    expect(s).toEqual({
      kennung: 'abc-123',
      version: 1,
      geraete: [{ id: 'laptop', name: 'Laptop Pult' }],
      kinder: [],
      sitzt: {},
      aufgaben: [],
    });
    expect(gastgeber(s)).toEqual({ id: 'laptop', name: 'Laptop Pult' });
    expect(istGastgeber(s, 'laptop')).toBe(true);
    expect(istGastgeber(s, 'ipad-1')).toBe(false);
  });

  it('refuses a lesson without a plain lesson id, device id or device name', () => {
    for (const kennung of ['', 'a b', 'x'.repeat(65), 'stunde/1']) {
      expect(nein(stundeNeu(H, kennung))).toBe('Die Stunde braucht eine gültige Kennung.');
    }
    expect(stundeNeu(H, 'x'.repeat(64)).ok).toBe(true);
    expect(nein(stundeNeu({ id: 'lap top', name: 'Laptop' }, 'k'))).toBe('Ungültige Gerätekennung.');
    expect(nein(stundeNeu({ id: 'laptop', name: '   ' }, 'k'))).toBe('Bitte einen Namen für das Gerät eintippen.');
  });
});

describe('Geräte', () => {
  it('a device joins at the end; the same device again changes nothing; a new name renames it in place', () => {
    const s1 = ok(geraetDazu(neu(), A));
    expect(s1.geraete).toEqual([H, A]);
    expect(s1.version).toBe(2);
    expect(ok(geraetDazu(s1, A))).toBe(s1);
    expect(ok(geraetDazu(s1, { id: A.id, name: '  iPad   1 ' }))).toBe(s1);
    const s2 = ok(geraetDazu(ok(geraetDazu(s1, B)), { id: A.id, name: 'Tisch 3' }));
    expect(s2.geraete).toEqual([H, { id: A.id, name: 'Tisch 3' }, B]);
    expect(s2.version).toBe(4);
  });

  it('device names: trimmed, 1–20 characters, nothing invisible, never twice (any case, the host’s too)', () => {
    const s = ok(geraetDazu(neu(), A));
    expect(ok(geraetDazu(s, { id: 'x', name: '  Tisch \u{A0}  4 ' })).geraete[2]).toEqual({ id: 'x', name: 'Tisch 4' });
    expect(nein(geraetDazu(s, { id: 'x', name: ' ' }))).toBe('Bitte einen Namen für das Gerät eintippen.');
    expect(nein(geraetDazu(s, { id: 'x', name: 'x'.repeat(MAX_NAME + 1) }))).toBe(
      'Höchstens 20 Zeichen für den Gerätenamen.',
    );
    expect(geraetDazu(s, { id: 'x', name: 'x'.repeat(MAX_NAME) }).ok).toBe(true);
    expect(geraetDazu(s, { id: 'x', name: '🦊'.repeat(MAX_NAME) }).ok).toBe(true); // characters, not UTF-16 units
    expect(nein(geraetDazu(s, { id: 'x', name: 'iPad\u0007' }))).toBe(FALSCHE_ZEICHEN);
    expect(nein(geraetDazu(s, { id: 'x', name: 'iPad \ud800' }))).toBe(FALSCHE_ZEICHEN);
    expect(nein(geraetDazu(s, { id: 'x', name: 'IPAD 1' }))).toBe(
      'Ein Gerät „IPAD 1“ gibt es schon – bitte einen anderen Namen.',
    );
    expect(nein(geraetDazu(s, { id: 'x', name: 'laptop' }))).toBe(
      'Ein Gerät „laptop“ gibt es schon – bitte einen anderen Namen.',
    );
  });

  it('device ids are short and plain; at most MAX_GERAETE devices, a known one may still say hallo', () => {
    const s = neu();
    for (const id of ['', 'ipad 1', 'x'.repeat(65), '../etc', 'iPäd', '__proto__!']) {
      expect(nein(geraetDazu(s, { id, name: 'Neu' }))).toBe('Ungültige Gerätekennung.');
    }
    let voll = s;
    for (let i = 1; i < MAX_GERAETE; i++) voll = ok(geraetDazu(voll, { id: `g${i}`, name: `Gerät ${i}` }));
    expect(voll.geraete).toHaveLength(MAX_GERAETE);
    expect(nein(geraetDazu(voll, { id: 'zuviel', name: 'Noch eins' }))).toBe(`Mehr als ${MAX_GERAETE} Geräte gehen nicht.`);
    expect(ok(geraetDazu(voll, { id: 'g1', name: 'Gerät 1' }))).toBe(voll);
    expect(ok(geraetDazu(voll, { id: 'g1', name: 'Tisch 1' })).geraete[1]).toEqual({ id: 'g1', name: 'Tisch 1' });
  });

  it('a device leaves: its children are without a device, the others keep their seats; the host stays', () => {
    const s = beispiel();
    const w = ok(geraetWeg(s, A.id));
    expect(w.geraete).toEqual([H, B]);
    expect(namen(ohneGeraet(w))).toEqual(['Mia', 'Ben', 'Lea']);
    expect(namen(kinderAn(w, B.id))).toEqual(['Tom']);
    expect(w.version).toBe(s.version + 1);
    expect(nein(geraetWeg(s, H.id))).toBe('Das Lehrergerät bleibt bis zum Ende in der Stunde.');
    expect(nein(geraetWeg(s, 'ipad-9'))).toBe(UNBEKANNTES_GERAET);
    expect(nein(geraetWeg(w, A.id))).toBe(UNBEKANNTES_GERAET);
    // It may come back, at the end; its names come again with „namen“.
    const wieder = ok(geraetDazu(w, A));
    expect(wieder.geraete).toEqual([H, B, A]);
    expect(kinderAn(wieder, A.id)).toEqual([]);
    expect(namen(kinderAn(ok(namenAmGeraet(wieder, A.id, ['Mia', 'Ben'])), A.id))).toEqual(['Mia', 'Ben']);
  });
});

describe('Kinder (the teacher’s device holds the one record of who sits where)', () => {
  it('children get ids in order and trimmed names; they sit at an iPad at once or stay without one', () => {
    const s = beispiel();
    expect(s.kinder).toEqual([
      { id: 'k1', name: 'Mia' },
      { id: 'k2', name: 'Tom' },
      { id: 'k3', name: 'Ben' },
      { id: 'k4', name: 'Lea' },
    ]);
    expect(s.sitzt).toEqual({ k1: 'ipad-1', k2: 'ipad-2', k3: 'ipad-1' });
    expect(s.version).toBe(7);
    expect(ok(kindNeu(s, '  Tom   Lee ')).kinder.at(-1)).toEqual({ id: 'k5', name: 'Tom Lee' });
  });

  it('child names follow the rules of a round on one device; unknown devices and the teacher’s device are refused', () => {
    const s = beispiel();
    expect(nein(kindNeu(s, '   '))).toBe('Bitte einen Namen eintippen.');
    expect(nein(kindNeu(s, 'mia'))).toBe('„mia“ ist schon dabei.');
    expect(nein(kindNeu(s, 'x'.repeat(MAX_NAME + 1)))).toBe('Höchstens 20 Zeichen – ein Vorname oder Spitzname reicht.');
    expect(kindNeu(s, 'x'.repeat(MAX_NAME)).ok).toBe(true);
    expect(nein(kindNeu(s, 'Ida\u0000'))).toBe(FALSCHE_ZEICHEN);
    expect(nein(kindNeu(s, '\udc00Ida'))).toBe(FALSCHE_ZEICHEN);
    expect(nein(kindNeu(s, 'Ida', 'ipad-9'))).toBe(UNBEKANNTES_GERAET);
    expect(nein(kindNeu(s, 'Ida', H.id))).toBe(AM_LEHRERGERAET);
    let voll = neu();
    for (let i = 0; i < MAX_TEILNEHMER; i++) voll = ok(kindNeu(voll, `Kind ${i}`));
    expect(nein(kindNeu(voll, 'Noch eins'))).toBe(`Mehr als ${MAX_TEILNEHMER} Personen gehen nicht.`);
  });

  it('the host seats a child at an iPad — one without a device, or straight from another iPad', () => {
    const s = beispiel();
    const lea = kid(s, 'Lea');
    const t = ok(kindSetzen(s, lea, B.id));
    expect(namen(kinderAn(t, B.id))).toEqual(['Tom', 'Lea']);
    expect(ohneGeraet(t)).toEqual([]);
    expect(geraetVon(t, lea)).toEqual(B);
    expect(t.version).toBe(s.version + 1);
    const umgesetzt = ok(kindSetzen(t, kid(t, 'Mia'), B.id));
    expect(namen(kinderAn(umgesetzt, A.id))).toEqual(['Ben']);
    expect(namen(kinderAn(umgesetzt, B.id))).toEqual(['Mia', 'Tom', 'Lea']); // in the order they were registered
    expect(ok(kindSetzen(t, lea, B.id))).toBe(t); // already there: nothing changes
    expect(nein(kindSetzen(s, 'k99', B.id))).toBe(UNBEKANNTES_KIND);
    expect(nein(kindSetzen(s, lea, 'ipad-9'))).toBe(UNBEKANNTES_GERAET);
    expect(nein(kindSetzen(s, lea, H.id))).toBe(AM_LEHRERGERAET);
  });

  it('„Verlässt das Gerät“: the child is without a device until the host seats it again', () => {
    const s = beispiel();
    const tom = kid(s, 'Tom');
    const t = ok(kindVerlaesst(s, tom));
    expect(namen(ohneGeraet(t))).toEqual(['Tom', 'Lea']);
    expect(geraetVon(t, tom)).toBeUndefined();
    expect(kinderAn(t, B.id)).toEqual([]);
    expect(nein(kindVerlaesst(t, tom))).toBe('„Tom“ sitzt gerade an keinem Gerät.');
    expect(nein(kindVerlaesst(s, 'k99'))).toBe(UNBEKANNTES_KIND);
    expect(namen(kinderAn(ok(kindSetzen(t, tom, A.id)), A.id))).toEqual(['Mia', 'Tom', 'Ben']);
  });

  it('the host renames a child by the same rules; the same name in another case is fine', () => {
    const s = beispiel();
    const tom = kid(s, 'Tom');
    const t = ok(kindUmbenennen(s, tom, '  Tommy   B ')); // inner spaces collapse to „Tommy B“
    expect(kindMitId(t, tom)).toEqual({ id: tom, name: 'Tommy B' });
    expect(geraetVon(t, tom)).toEqual(B); // the seat stays
    expect(t.version).toBe(s.version + 1);
    expect(ok(kindUmbenennen(s, tom, 'TOM')).kinder[1]).toEqual({ id: tom, name: 'TOM' });
    expect(ok(kindUmbenennen(s, tom, ' Tom '))).toBe(s);
    expect(nein(kindUmbenennen(s, tom, 'mia'))).toBe('„mia“ ist schon dabei.');
    expect(nein(kindUmbenennen(s, tom, ''))).toBe('Bitte einen Namen eintippen.');
    expect(nein(kindUmbenennen(s, tom, 'x'.repeat(MAX_NAME + 1)))).toBe('Höchstens 20 Zeichen – ein Vorname oder Spitzname reicht.');
    expect(nein(kindUmbenennen(s, tom, 'T\u0007m'))).toBe(FALSCHE_ZEICHEN);
    expect(nein(kindUmbenennen(s, 'k99', 'Ida'))).toBe(UNBEKANNTES_KIND);
  });

  it('the host takes a child out of the lesson: gone from the list and from its seat', () => {
    const s = beispiel();
    const t = ok(kindWeg(s, kid(s, 'Mia')));
    expect(namen(t.kinder)).toEqual(['Tom', 'Ben', 'Lea']);
    expect(t.sitzt).toEqual({ k2: 'ipad-2', k3: 'ipad-1' });
    expect(t.version).toBe(s.version + 1);
    expect(nein(kindWeg(t, 'k1'))).toBe(UNBEKANNTES_KIND);
    expect(ok(kindWeg(s, kid(s, 'Lea'))).sitzt).toEqual(s.sitzt);
    // A new child never gets the id of one taken out while a higher one is left.
    expect(ok(kindNeu(t, 'Ida')).kinder.at(-1)?.id).toBe('k5');
  });

  it('who sits where: at a device · without a device; nobody at the teacher’s device', () => {
    const s = beispiel();
    expect(namen(kinderAn(s, A.id))).toEqual(['Mia', 'Ben']);
    expect(kinderAn(s, H.id)).toEqual([]);
    expect(kinderAn(s, 'ipad-9')).toEqual([]);
    expect(namen(ohneGeraet(s))).toEqual(['Lea']);
    expect(kindMitId(s, 'k4')?.name).toBe('Lea');
    expect(geraetMitId(s, B.id)).toEqual(B);
    for (const fremd of ['__proto__', 'constructor', 'toString', 'k99']) expect(geraetVon(s, fremd)).toBeUndefined();
  });

  it('ids that look like names on Object.prototype stay plain data', () => {
    let s = ok(geraetDazu(neu(), { id: '__proto__', name: 'Proto' }));
    s = ok(geraetDazu(s, { id: 'constructor', name: 'Konstruktor' }));
    s = ok(kindNeu(s, 'Mia', '__proto__'));
    s = ok(kindNeu(s, 'Tom', 'constructor'));
    expect(geraetVon(s, 'k1')?.name).toBe('Proto');
    expect(namen(kinderAn(s, 'constructor'))).toEqual(['Tom']);
    expect(hostNachrichtLesen(standText(s))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
  });
});

describe('Namen eines iPads (it brings its stored names; the host takes them over)', () => {
  it('a new iPad brings its names: they sit at it, in its order, as one change', () => {
    const s = ok(geraetDazu(beispiel(), C));
    const t = ok(namenAmGeraet(s, C.id, ['  Ida ', 'Max']));
    expect(namen(kinderAn(t, C.id))).toEqual(['Ida', 'Max']);
    expect(t.kinder.slice(-2)).toEqual([
      { id: 'k5', name: 'Ida' },
      { id: 'k6', name: 'Max' },
    ]);
    expect(t.version).toBe(s.version + 1);
  });

  it('the names already there change nothing — in any case; a name twice in the list counts once', () => {
    const s = beispiel();
    expect(ok(namenAmGeraet(s, A.id, ['Mia', 'Ben']))).toBe(s);
    expect(ok(namenAmGeraet(s, A.id, ['ben', 'MIA', 'Mia']))).toBe(s);
    const t = ok(namenAmGeraet(ok(geraetDazu(s, C)), C.id, ['Ida', 'ida', 'IDA']));
    expect(namen(kinderAn(t, C.id))).toEqual(['Ida']);
  });

  it('a child without a device sits down at the iPad that brings its name', () => {
    const s = ok(geraetDazu(beispiel(), C));
    const t = ok(namenAmGeraet(s, C.id, ['lea']));
    expect(geraetVon(t, kid(t, 'Lea'))).toEqual(C);
    expect(t.kinder).toHaveLength(4);
  });

  it('a full lesson refuses a duplicate name from a device instead of searching for a free one forever', () => {
    let s = ok(geraetDazu(neu(), A));
    s = ok(geraetDazu(s, B));
    for (let i = 1; i <= MAX_TEILNEHMER; i += 1) s = ok(kindNeu(s, i === 1 ? 'Mia' : `K${i}`, A.id));
    expect(s.kinder).toHaveLength(MAX_TEILNEHMER);
    expect(nein(namenAmGeraet(s, B.id, ['Mia']))).toContain(`${MAX_TEILNEHMER}`);
    expect(freierName(s, 'Mia', B)).toBeUndefined();
  });

  it('a long clashing name is shortened so the addition fits, never split inside an emoji or accent', () => {
    const ende = ' (iPad 2)';
    for (const lang of ['Maximilian-Josef', 'Maximilian-Josefine!', 'q\u0301'.repeat(10), '👨‍👩‍👧'.repeat(4), 'a'.repeat(20)]) {
      let s = ok(geraetDazu(beispiel(), C));
      s = ok(kindNeu(s, lang, A.id));
      const frei = freierName(s, lang, B);
      expect(frei).toBeDefined();
      expect([...(frei ?? '')].length).toBeLessThanOrEqual(20);
      expect(frei).toMatch(/ \(iPad 2\)$/);
      expect(frei?.endsWith(ende)).toBe(true);
      const basis = (frei ?? '').slice(0, -ende.length);
      expect(lang.startsWith(basis)).toBe(true);
      if (lang.startsWith('q')) expect(basis.endsWith('\u0301')).toBe(true);
      if (lang.startsWith('👨')) expect(basis.length % '👨‍👩‍👧'.length).toBe(0);
      expect(basis).not.toBe('');
    }
  });

  it('two iPads with the same long name: the second child keeps its name in a shortened form, not „Kind n“', () => {
    let s = ok(geraetDazu(beispiel(), C));
    s = ok(namenAmGeraet(s, B.id, ['Maximilian-Josef']));
    s = ok(namenAmGeraet(s, C.id, ['Maximilian-Josef']));
    expect(namen(kinderAn(s, C.id))).toEqual(['Maximilian- (iPad 3)']);
  });

  it('a name another iPad has comes as „Mia (iPad 3)“ for the host to rename — nobody is taken away', () => {
    const s = ok(geraetDazu(beispiel(), C));
    const t = ok(namenAmGeraet(s, C.id, ['Mia', 'Ida']));
    expect(namen(kinderAn(t, C.id))).toEqual(['Mia (iPad 3)', 'Ida']);
    expect(namen(kinderAn(t, A.id))).toEqual(['Mia', 'Ben']);
    expect(ok(namenAmGeraet(t, C.id, ['Mia (iPad 3)', 'Ida']))).toBe(t); // the iPad stores what the host gave it
    // Too long with the device's name: „Kind 5“.
    const lang = ok(geraetDazu(beispiel(), { id: 'tisch', name: 'Tisch am Fenster 12' }));
    expect(namen(kinderAn(ok(namenAmGeraet(lang, 'tisch', ['Mia'])), 'tisch'))).toEqual(['Kind 5']);
  });

  it('regression: with „Kind 3“ typed by hand and every other fallback failing, a joining iPad still gets a free name', () => {
    // the long name sits at another iPad, so the joining one cannot simply take that child
    let s = ok(kindNeu(ok(geraetDazu(neu(), A)), 'Moritzaaaaaaaaaaaaaa', A.id));
    s = ok(kindNeu(s, 'Kind 3'));
    const lang = ok(geraetDazu(s, { id: 'tisch2', name: 'Tisch am Fenster 13' }));
    const t = ok(namenAmGeraet(lang, 'tisch2', ['Moritzaaaaaaaaaaaaaa']));
    expect(namen(kinderAn(t, 'tisch2'))).toEqual(['Kind 4']);
  });

  it('names no longer in the list leave the iPad and, in no task, the lesson (no orphan after a rename)', () => {
    const s = beispiel();
    const t = ok(namenAmGeraet(s, A.id, ['Mia']));
    expect(namen(kinderAn(t, A.id))).toEqual(['Mia']);
    expect(namen(ohneGeraet(t))).toEqual(['Lea']);
    expect(namen(t.kinder)).toEqual(['Mia', 'Tom', 'Lea']);
    const umbenannt = ok(namenAmGeraet(s, A.id, ['Mia', 'Bo']));
    expect(namen(umbenannt.kinder)).toEqual(['Mia', 'Tom', 'Lea', 'Bo']);
    expect(t.version).toBe(s.version + 1);
    const leer = ok(namenAmGeraet(s, A.id, []));
    expect(kinderAn(leer, A.id)).toEqual([]);
    expect(namen(leer.kinder)).not.toContain('Mia');
    expect(namen(leer.kinder)).not.toContain('Ben');
  });

  describe('a full lesson (the leavers go before the new names are added)', () => {
    /** iPad 1 holds only „Anna“, iPad 2 the other MAX_TEILNEHMER - 1 children. */
    function voll(): Stand {
      let s = ok(geraetDazu(ok(geraetDazu(neu(), A)), B));
      s = ok(kindNeu(s, 'Anna', A.id));
      for (let i = 2; i <= MAX_TEILNEHMER; i += 1) s = ok(kindNeu(s, `K${i}`, B.id));
      expect(s.kinder).toHaveLength(MAX_TEILNEHMER);
      return s;
    }

    it('a one-for-one swap on one iPad succeeds, also through the host’s handling of the request', () => {
      const s = voll();
      const t = ok(namenAmGeraet(s, A.id, ['Berta']));
      expect(namen(kinderAn(t, A.id))).toEqual(['Berta']);
      expect(t.kinder).toHaveLength(MAX_TEILNEHMER);
      expect(namen(t.kinder)).not.toContain('Anna');
      const a = anwenden(s, { typ: 'namen', namen: ['Berta'] }, A.id);
      expect(a.ok).toBe(true);
    });

    it('a leaver in a task stays in the lesson and counts: the swap is refused with the cap message, nothing changes', () => {
      const s = voll();
      const imAuftrag = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [kid(s, 'Anna')] }));
      const r = namenAmGeraet(imAuftrag, A.id, ['Berta']);
      expect(nein(r)).toBe(`Mehr als ${MAX_TEILNEHMER} Personen gehen nicht.`);
      expect(namen(imAuftrag.kinder)).toContain('Anna');
      expect(kinderAn(imAuftrag, A.id)).toHaveLength(1);
    });

    it('a genuinely further name is still refused', () => {
      const s = voll();
      expect(nein(namenAmGeraet(s, A.id, ['Anna', 'Berta']))).toBe(`Mehr als ${MAX_TEILNEHMER} Personen gehen nicht.`);
    });

    it('property: whatever list an iPad sends, the lesson never exceeds the cap and its state is readable', () => {
      let z = 12345;
      const zufallZahl = (n: number) => {
        z = (z * 1103515245 + 12345) % 2147483648;
        return z % n;
      };
      const pool = ['Anna', 'Berta', 'K2', 'K3', 'Mia', 'Ben', 'Zoe', 'Ida', 'K30'];
      for (let runde = 0; runde < 200; runde += 1) {
        let s = voll();
        if (zufallZahl(2) === 0) s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [kid(s, 'Anna')] }));
        const liste = Array.from({ length: zufallZahl(4) }, () => pool[zufallZahl(pool.length)] ?? 'Anna');
        const r = namenAmGeraet(s, zufallZahl(2) === 0 ? A.id : B.id, liste);
        const nach = r.ok ? r.stand : s;
        expect(nach.kinder.length).toBeLessThanOrEqual(MAX_TEILNEHMER);
        expect(hostNachrichtLesen(standText(nach)).ok).toBe(true);
      }
    });
  });

  describe('a child id never goes to another child within one change', () => {
    it('a one-for-one swap (the only child renamed on the iPad) gives the new child a fresh id', () => {
      let s = ok(geraetDazu(neu(), A));
      s = ok(kindNeu(s, 'Mia', A.id));
      expect(kid(s, 'Mia')).toBe('k1');
      const t = ok(namenAmGeraet(s, A.id, ['Mie']));
      expect(t.kinder).toEqual([{ id: 'k2', name: 'Mie' }]);
      expect(geraetVon(t, 'k2')).toEqual(A);
    });

    it('the unticked mark of the old child does not carry over to the renamed one', () => {
      let s = ok(geraetDazu(neu(), A));
      s = ok(kindNeu(s, 'Mia', A.id));
      const marke: ReadonlySet<string> = new Set(['k1']);
      const t = ok(namenAmGeraet(s, A.id, ['Mie']));
      const rest = abgewaehltBereinigt(t, marke);
      expect(rest.size).toBe(0);
      expect(ausgewaehlt(t, rest)).toEqual([kid(t, 'Mie')]);
    });

    it('property: no id of a child removed in a call appears among the children added in it; ids stay unique', () => {
      const r = zufall(77);
      const pool = ['Anna', 'Berta', 'Mia', 'Mie', 'Ben', 'Zoe', 'Ida'];
      const wahl = (n: number) => Math.floor(r() * n);
      for (let runde = 0; runde < 300; runde += 1) {
        let s = ok(geraetDazu(ok(geraetDazu(neu(), A)), B));
        for (let schritt = 0; schritt < 8; schritt += 1) {
          const dev = wahl(2) === 0 ? A.id : B.id;
          const liste = Array.from({ length: wahl(4) }, () => pool[wahl(pool.length)] ?? 'Anna');
          if (wahl(4) === 0 && s.kinder.length > 0) {
            const gest = uebungStarten(s, 'zoo', 26, 7, { kinder: [s.kinder[0]?.id ?? 'k1'] });
            if (gest.ok) s = gest.stand;
          }
          const res = namenAmGeraet(s, dev, liste);
          if (!res.ok) continue;
          const gleich = (x: Kind, y: Kind) => x.id === y.id && x.name === y.name;
          const weg = s.kinder.filter((k) => !res.stand.kinder.some((x) => gleich(x, k)));
          const dazu = res.stand.kinder.filter((k) => !s.kinder.some((x) => gleich(x, k)));
          for (const k of dazu) expect(weg.map((x) => x.id)).not.toContain(k.id);
          expect(new Set(res.stand.kinder.map((k) => k.id)).size).toBe(res.stand.kinder.length);
          s = res.stand;
        }
      }
    });
  });

  it('never at the teacher’s device or an unknown one; a name that breaks the rules refuses the whole list', () => {
    const s = ok(geraetDazu(beispiel(), C));
    expect(nein(namenAmGeraet(s, H.id, ['Ida']))).toBe(AM_LEHRERGERAET);
    expect(nein(namenAmGeraet(s, 'ipad-9', ['Ida']))).toBe(UNBEKANNTES_GERAET);
    expect(nein(namenAmGeraet(s, C.id, ['Ida', 'x'.repeat(MAX_NAME + 1)]))).toBe(
      'Höchstens 20 Zeichen – ein Vorname oder Spitzname reicht.',
    );
    expect(nein(namenAmGeraet(s, C.id, ['Ida', 'M\u0000x']))).toBe(FALSCHE_ZEICHEN);
    expect(nein(namenAmGeraet(s, C.id, ['Ida', '   ']))).toBe('Bitte einen Namen eintippen.');
  });
});

describe('Reihenfolge: abwechselnd je Gerät', () => {
  /** iPad 1: Mia, Ben · iPad 2: Tom, Lea · iPad 3: Ida, Max, Ole. */
  function drei(): Stand {
    let s = ok(kindSetzen(ok(geraetDazu(beispiel(), C)), 'k4', B.id));
    for (const name of ['Ida', 'Max', 'Ole']) s = ok(kindNeu(s, name, C.id));
    return s;
  }

  it('alternates between the iPads in the order they joined; at each iPad its children in turn', () => {
    const s = drei();
    expect(namenVon(s, reiheFuer(s, alle(s)))).toEqual(['Mia', 'Tom', 'Ida', 'Ben', 'Lea', 'Max', 'Ole']);
    expect(namenVon(s, reiheFuer(s, [...alle(s)].reverse()))).toEqual(['Mia', 'Tom', 'Ida', 'Ben', 'Lea', 'Max', 'Ole']);
    expect(namenVon(beispiel(), reiheFuer(beispiel(), alle(beispiel())))).toEqual(['Mia', 'Tom', 'Ben']);
  });

  it('only the chosen children: whole iPads or single children', () => {
    const s = drei();
    const ganz = (g: Geraet) => kinderAn(s, g.id).map((k) => k.id);
    expect(namenVon(s, reiheFuer(s, ganz(C)))).toEqual(['Ida', 'Max', 'Ole']);
    expect(namenVon(s, reiheFuer(s, [...ganz(A), ...ganz(C)]))).toEqual(['Mia', 'Ida', 'Ben', 'Max', 'Ole']);
    expect(namenVon(s, reiheFuer(s, [kid(s, 'Ole'), kid(s, 'Ben')]))).toEqual(['Ben', 'Ole']);
  });

  it('chosen for the next task: every child at an iPad (iPad by iPad) except the unticked ones', () => {
    const s = beispiel();
    expect(namenVon(s, ausgewaehlt(s, new Set()))).toEqual(['Mia', 'Ben', 'Tom']); // never Lea: no device
    expect(namenVon(s, ausgewaehlt(s, new Set(['k3', 'k99'])))).toEqual(['Mia', 'Tom']);
    expect(ausgewaehlt(s, new Set(['k1', 'k2', 'k3']))).toEqual([]);
    expect(ausgewaehlt(neu(), new Set())).toEqual([]);
    expect(namenVon(s, reiheFuer(s, ausgewaehlt(s, new Set())))).toEqual(['Mia', 'Tom', 'Ben']);
  });

  it('children without a device and unknown ids drop out; nobody is an empty order', () => {
    const s = beispiel();
    expect(reiheFuer(s, ['k4', 'k99', '__proto__'])).toEqual([]);
    expect(reiheFuer(s, [])).toEqual([]);
    expect(namenVon(s, reiheFuer(s, ['k4', 'k2', 'k2']))).toEqual(['Tom']);
  });
});

describe('Wer ist dran', () => {
  it('the host starts for the chosen children: card 0 for the first of the order, then in turn', () => {
    const s = gestartet(beispiel());
    expect(s.aufgaben).toEqual([
      { aufgabe: 'a1', id: 'zoo', level: 0, karten: 26, seed: 7, karte: 0, reihe: ['k1', 'k2', 'k3'], wahlen: [], zuhoeren: false, vorgelesen: false, modus: 'reihum', vergeben: {}, rundeAb: 0 },
    ]);
    expect(leser(s, 0, 6)).toEqual(['Mia', 'Tom', 'Ben', 'Mia', 'Tom', 'Ben', 'Mia']);
    expect(dran(s)).toEqual({ kind: { id: 'k1', name: 'Mia' }, geraet: A });
    expect([-1, 26, 1.5, Number.NaN].map((k) => dranBei(s, k))).toEqual([undefined, undefined, undefined, undefined]);
    expect(dran(beispiel())).toBeUndefined();
  });

  it('a whole iPad or single children: only they read', () => {
    const s = beispiel();
    const ipad1 = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: kinderAn(s, A.id).map((k) => k.id) }));
    expect(leser(ipad1, 0, 3)).toEqual(['Mia', 'Ben', 'Mia', 'Ben']);
    const nurTom = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [kid(s, 'Tom')] }));
    expect(leser(nurTom, 0, 2)).toEqual(['Tom', 'Tom', 'Tom']);
  });

  it('two children at one iPad each read their own cards; over whole rounds everyone reads equally often', () => {
    const s = gestartet(beispiel());
    const anIpad1 = [0, 1, 2, 3, 4, 5].filter((k) => dranBei(s, k)?.geraet.id === A.id);
    expect(anIpad1).toEqual([0, 2, 3, 5]);
    expect(anIpad1.map((k) => dranBei(s, k)?.kind.name)).toEqual(['Mia', 'Ben', 'Mia', 'Ben']);
    const zaehlen = new Map<string, number>();
    for (let k = 0; k < 24; k++) {
      const name = dranBei(s, k)?.kind.name ?? '–';
      zaehlen.set(name, (zaehlen.get(name) ?? 0) + 1);
    }
    expect(Object.fromEntries(zaehlen)).toEqual({ Mia: 8, Tom: 8, Ben: 8 });
  });

  it('„Du bist dran“ only on the device of the child whose turn it is — elsewhere „Mia liest“', () => {
    const ueberall = (x: Stand) => [H, A, B].map((g) => duBistDran(x, g.id));
    const s = gestartet(beispiel());
    expect(ueberall(s)).toEqual([false, true, false]); // Mia at iPad 1
    expect(ueberall(vor(s, 1))).toEqual([false, false, true]); // Tom at iPad 2
    expect(ueberall(vor(s, 2))).toEqual([false, true, false]); // Ben at iPad 1
    expect(ueberall(beispiel())).toEqual([false, false, false]); // no exercise
  });

  it('only the devices of the task show it — and the teacher’s device, which steers it', () => {
    const s = ok(geraetDazu(beispiel(), C));
    const nurTom = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [kid(s, 'Tom')] }));
    expect([H, A, B, C].map((g) => imAuftrag(nurTom, g.id))).toEqual([true, false, true, false]);
    expect([H, A, B, C].map((g) => imAuftrag(s, g.id))).toEqual([false, false, false, false]); // no task
    const umgezogen = ok(kindSetzen(nurTom, kid(s, 'Tom'), C.id));
    expect([H, A, B, C].map((g) => imAuftrag(umgezogen, g.id))).toEqual([true, false, false, true]);
    expect(imAuftrag(nurTom, 'ipad-9')).toBe(false);
  });

  it('„Noch einmal“ without a child of the task at an iPad does not ask to select one (regression: selecting did not help)', () => {
    const s = beispiel();
    const nurTom = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [kid(s, 'Tom')] }));
    const alt = nurTom.aufgaben[0]?.aufgabe ?? '';
    const ohne = ok(kindWeg(nurTom, kid(s, 'Tom')));
    expect(nein(uebungStarten(ohne, 'zoo', 26, 8, { kinder: [kid(s, 'Tom')], ersetzt: alt }))).toBe(
      'Kein Kind dieser Aufgabe sitzt noch an einem iPad. Bitte die Aufgabe beenden und eine neue zuteilen.',
    );
  });

  it('a start needs a chosen child at an iPad, a known exercise id, 1–500 cards and a 32-bit seed', () => {
    const s = beispiel();
    const kinder = alle(s);
    expect(nein(uebungStarten(s, 'zoo', 26, 1, { kinder: [] }))).toBe('Erst ein Kind an einem iPad auswählen.');
    expect(nein(uebungStarten(s, 'zoo', 26, 1, { kinder: ['k4', 'k99'] }))).toBe('Erst ein Kind an einem iPad auswählen.');
    for (const id of ['', 'im zoo', '../zoo']) expect(nein(uebungStarten(s, id, 26, 1, { kinder }))).toBe('Diese Übung gibt es nicht.');
    for (const n of [0, MAX_KARTEN + 1, 2.5, Number.NaN]) {
      expect(nein(uebungStarten(s, 'zoo', n, 1, { kinder }))).toBe(`Eine Übung hat 1 bis ${MAX_KARTEN} Karten.`);
    }
    for (const seed of [-1, MAX_SEED + 1, 0.5]) {
      expect(nein(uebungStarten(s, 'zoo', 26, seed, { kinder }))).toBe('Ungültiger Startwert für die Karten.');
    }
    expect(uebungStarten(s, 'zoo', MAX_KARTEN, MAX_SEED, { kinder }).ok).toBe(true);
    expect(uebungStarten(s, 'zoo', 1, 0, { kinder }).ok).toBe(true);
  });

  it('starting again in the place of the running task („Noch einmal“) begins with the first child of the new order', () => {
    const l = vor(gestartet(beispiel()), 5);
    // Its iPads do this task: a second one for the same children is refused (one task per iPad).
    expect(nein(uebungStarten(l, 'einmaleins', 10, 42, { kinder: ['k3', 'k2'] }))).toBe('iPad 1 macht schon Aufgabe 1.');
    const s = ok(uebungStarten(l, 'einmaleins', 10, 42, { kinder: ['k3', 'k2'], ersetzt: 'a1' }));
    expect(s.aufgaben).toEqual([
      { aufgabe: 'a1', id: 'einmaleins', level: 0, karten: 10, seed: 42, karte: 0, reihe: ['k3', 'k2'], wahlen: [], zuhoeren: false, vorgelesen: false, modus: 'reihum', vergeben: {}, rundeAb: 0 },
    ]);
    expect(dran(s)?.kind.name).toBe('Ben');
    expect(nein(uebungStarten(l, 'zoo', 1, 1, { kinder: ['k1'], ersetzt: 'a2' }))).toBe(KEINE_AUFGABE);
  });

  it('„Aufgabe beenden“: every device works on as normal; nobody is dran, nothing to turn', () => {
    const s = ok(uebungBeenden(vor(gestartet(beispiel()), 3)));
    expect(s.aufgaben).toEqual([]);
    expect(dran(s)).toBeUndefined();
    expect(darfBlaettern(s, H.id)).toBe(false);
    expect([H, A, B].map((g) => imAuftrag(s, g.id))).toEqual([false, false, false]);
    expect(nein(weiter(s, H.id))).toBe(KEINE_UEBUNG);
    expect(nein(zurueck(s, H.id))).toBe(KEINE_UEBUNG);
    expect(nein(uebungBeenden(s))).toBe(KEINE_UEBUNG);
  });
});

describe('Weiter und zurück', () => {
  const nurMia = 'Gerade ist Mia dran – Blättern dürfen nur das Gerät von Mia und das Lehrergerät.';

  it('the host and the device of the child whose turn it is may turn — no one else', () => {
    const s = gestartet(beispiel()); // Mia at iPad 1
    expect([H, A, B].map((g) => darfBlaettern(s, g.id))).toEqual([true, true, false]);
    expect(nein(weiter(s, B.id))).toBe(nurMia);
    expect(nein(zurueck(s, B.id))).toBe(nurMia);
    expect(nein(weiter(s, 'ipad-9'))).toBe(nurMia);
    const t = ok(weiter(s, A.id)); // Tom at iPad 2
    expect(t.aufgaben[0]?.karte).toBe(1);
    expect(nein(weiter(t, A.id))).toBe(
      'Gerade ist Tom dran – Blättern dürfen nur das Gerät von Tom und das Lehrergerät.',
    );
    expect(ok(zurueck(t, B.id)).aufgaben[0]?.karte).toBe(0);
    expect(ok(weiter(t, H.id)).aufgaben[0]?.karte).toBe(2);
    expect(ok(weiter(vor(s, 2), A.id)).aufgaben[0]?.karte).toBe(3); // Ben's turn: Mia's iPad turns again
  });

  it('two taps for the same card (host and child at once) turn one card, not two', () => {
    const s = vor(gestartet(beispiel()), 1); // card 1: Tom at iPad 2
    const vomHost = ok(weiter(s, H.id, 1));
    expect(vomHost.aufgaben[0]?.karte).toBe(2);
    expect(nein(weiter(vomHost, B.id, 1))).toBe('Die Karte hat schon gewechselt.');
    expect(nein(zurueck(vomHost, H.id, 1))).toBe('Die Karte hat schon gewechselt.');
    expect(ok(zurueck(vomHost, H.id, 2)).aufgaben[0]?.karte).toBe(1);
  });

  it('never before the first card; after the last one the task is done, then only the host goes back', () => {
    const s = ok(uebungStarten(beispiel(), 'gefuehle', 3, 1, { kinder: alle(beispiel()) }));
    expect(nein(zurueck(s, H.id))).toBe('Das ist schon die erste Karte.');
    const fertig = vor(s, 3);
    expect(fertig.aufgaben[0]?.karte).toBe(3);
    expect(dran(fertig)).toBeUndefined();
    expect([H, A, B].map((g) => duBistDran(fertig, g.id))).toEqual([false, false, false]);
    expect([H, A, B].map((g) => imAuftrag(fertig, g.id))).toEqual([true, true, true]); // „Geschafft!“ shows there
    expect(nein(weiter(fertig, H.id))).toBe('Die Übung ist schon geschafft.');
    expect(nein(zurueck(fertig, A.id))).toBe('Blättern darf gerade nur das Lehrergerät.');
    expect(dran(ok(zurueck(fertig, H.id)))?.kind.name).toBe('Ben');
  });
});

describe('Mitten in der Aufgabe (the order is fixed at the start)', () => {
  it('a child seated at an iPad during the task does not join its order', () => {
    const s = vor(gestartet(beispiel()), 4); // card 4: Tom
    const t = ok(kindSetzen(s, kid(s, 'Lea'), B.id));
    expect(t.aufgaben[0]).toBe(s.aufgaben[0]);
    expect(leser(t, 4, 8)).toEqual(['Tom', 'Ben', 'Mia', 'Tom', 'Ben']);
    expect(leser(ok(kindNeu(s, 'Ida', B.id)), 4, 6)).toEqual(['Tom', 'Ben', 'Mia']);
  });

  it('a child of the order moved to another iPad reads there — that iPad now shows the task', () => {
    const s = vor(gestartet(ok(geraetDazu(beispiel(), C))), 1); // card 1: Tom at iPad 2
    const t = ok(kindSetzen(s, kid(s, 'Tom'), C.id));
    expect(dran(t)).toEqual({ kind: { id: 'k2', name: 'Tom' }, geraet: C });
    expect([A, B, C].map((g) => imAuftrag(t, g.id))).toEqual([true, false, true]);
    expect(nein(weiter(t, B.id))).toMatch(/^Gerade ist Tom dran/);
    expect(ok(weiter(t, C.id)).aufgaben[0]?.karte).toBe(2);
  });

  it('a child taken out of the lesson drops out of the order', () => {
    const s = vor(gestartet(beispiel()), 2); // card 2: Ben
    const t = ok(kindWeg(s, kid(s, 'Tom')));
    expect(dran(t)?.kind.name).toBe('Ben'); // who is reading keeps the card
    expect(leser(t, 0, 3)).toEqual(['Mia', 'Mia', 'Ben', 'Mia']); // card 0 stays Mia's; after Ben its successor
    expect(hostNachrichtLesen(standText(t))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: t } });
  });

  it('a reader without a device: nobody has that card, only the host turns; seated again, it reads', () => {
    const s = vor(gestartet(beispiel()), 1); // Tom at iPad 2
    const ohneTom = ok(kindVerlaesst(s, kid(s, 'Tom')));
    expect(dran(ohneTom)).toBeUndefined();
    expect([H, A, B].map((g) => duBistDran(ohneTom, g.id))).toEqual([false, false, false]);
    expect(darfBlaettern(ohneTom, B.id)).toBe(false);
    expect(nein(weiter(ohneTom, B.id))).toBe('Blättern darf gerade nur das Lehrergerät.');
    expect(leser(ohneTom, 1, 3)).toEqual([undefined, 'Ben', 'Mia']);
    expect(imAuftrag(ohneTom, B.id)).toBe(false);
    expect(dran(ok(kindSetzen(ohneTom, kid(s, 'Tom'), A.id)))).toEqual({ kind: { id: 'k2', name: 'Tom' }, geraet: A });
  });

  it('the reader’s iPad leaves: its children wait without a device, the others read on', () => {
    const s = vor(gestartet(beispiel()), 2); // Ben at iPad 1
    const t = ok(geraetWeg(s, A.id));
    expect(dran(t)).toBeUndefined();
    expect(leser(t, 2, 4)).toEqual([undefined, undefined, 'Tom']);
    expect(ok(weiter(t, H.id)).aufgaben[0]?.karte).toBe(3);
  });

  it('changes outside the order do not touch the running task', () => {
    const s = vor(gestartet(beispiel()), 2);
    const mitC = ok(geraetDazu(s, C));
    for (const t of [ok(kindNeu(s, 'Ida')), mitC, ok(geraetWeg(mitC, C.id)), ok(kindUmbenennen(s, 'k1', 'Mila'))]) {
      expect(t.aufgaben[0]).toBe(s.aufgaben[0]);
    }
    expect(dran(ok(kindUmbenennen(s, 'k3', 'Benni')))?.kind.name).toBe('Benni');
  });
});

describe('Version', () => {
  it('every change is one version more; refusals and changes to nothing keep the state; inputs stay as they were', () => {
    const s = eingefroren(beispiel());
    const vorher = structuredClone(s);
    const aenderungen = [
      geraetDazu(s, C),
      geraetWeg(s, B.id),
      kindNeu(s, 'Ida'),
      kindSetzen(s, 'k4', A.id),
      kindVerlaesst(s, 'k1'),
      kindUmbenennen(s, 'k1', 'Mila'),
      kindWeg(s, 'k4'),
      namenAmGeraet(s, A.id, ['Mia', 'Ben', 'Ida', 'Max']),
      uebungStarten(s, 'zoo', 26, 1, { kinder: alle(s) }),
    ];
    for (const r of aenderungen) expect(ok(r).version).toBe(s.version + 1);
    const l = eingefroren(gestartet(s));
    for (const r of [weiter(l, H.id), uebungBeenden(l), kindVerlaesst(l, 'k3'), kindWeg(l, 'k2')]) {
      expect(ok(r).version).toBe(l.version + 1);
    }
    const hinUndZurueck = ok(zurueck(ok(weiter(l, H.id)), H.id));
    expect(hinUndZurueck.aufgaben[0]?.karte).toBe(0);
    expect(hinUndZurueck.version).toBe(l.version + 2); // the same card, yet newer: devices take it
    expect(ok(geraetDazu(s, A))).toBe(s);
    expect(ok(kindSetzen(s, 'k1', A.id))).toBe(s);
    expect(ok(kindUmbenennen(s, 'k1', 'Mia'))).toBe(s);
    expect(ok(namenAmGeraet(s, A.id, ['Mia', 'Ben']))).toBe(s);
    expect(nein(kindNeu(s, 'Mia'))).toBe('„Mia“ ist schon dabei.');
    expect(s).toEqual(vorher);
  });
});

describe('Stand: the start of a round (rundeAb)', () => {
  it('must be a whole number from 0 to the number of cards — else the state is refused', () => {
    const roh = JSON.parse(standText(gestartet(beispiel()))) as { stand: { aufgaben: { karten: number; rundeAb: unknown }[] } };
    const lauf = roh.stand.aufgaben[0];
    if (!lauf) throw new Error('setup');
    const lesen = (rundeAb: unknown) => {
      lauf.rundeAb = rundeAb;
      return hostNachrichtLesen(JSON.stringify(roh)).ok;
    };
    expect(lesen(0)).toBe(true);
    expect(lesen(lauf.karten)).toBe(true);
    for (const schlecht of [-1, lauf.karten + 1, 1.5, '0', null]) expect(lesen(schlecht)).toBe(false);
  });
});

describe('Anfragen (device → host)', () => {
  const fehler = (text: string) => {
    const r = anfrageLesen(text);
    return r.ok ? 'gelesen' : r.fehler;
  };

  it('every request reads back exactly as it was sent', () => {
    for (const a of ALLE) expect(anfrageLesen(anfrageText(a))).toEqual({ ok: true, nachricht: a });
    const leer: Anfrage = { typ: 'namen', namen: [] };
    expect(anfrageLesen(anfrageText(leer))).toEqual({ ok: true, nachricht: leer });
  });

  it('garbage, other shapes and oversized texts are refused with the reason', () => {
    for (const t of ['', 'garbage', '{', '{"typ":"hallo"', "{'typ':'hallo'}"]) {
      expect(fehler(t)).toBe('Nachricht nicht lesbar (kein JSON).');
    }
    for (const t of ['[]', 'null', '42', '"hallo"', 'true', '[{"typ":"hallo","name":"x"}]']) {
      expect(fehler(t)).toBe('Nachricht ist kein Objekt.');
    }
    expect(fehler('x'.repeat(MAX_ANFRAGE + 1))).toBe(
      `Nachricht zu groß (${MAX_ANFRAGE + 1} Zeichen, höchstens ${MAX_ANFRAGE}).`,
    );
    expect(fehler(anfrageText({ typ: 'hallo', name: 'x'.repeat(MAX_ANFRAGE) }))).toMatch(/^Nachricht zu groß/);
  });

  it('only the known requests — no exercise start, no state, no old „kindAnGeraet“, nothing from Object.prototype', () => {
    const typen = [
      undefined,
      5,
      null,
      'uebungStarten',
      'uebungBeenden',
      'geraetWeg',
      'kindAnGeraet',
      'stand',
      'abgelehnt',
      'Hallo',
      '__proto__',
      'toString',
      'constructor',
      'hasOwnProperty',
    ];
    for (const typ of typen) expect(fehler(JSON.stringify({ typ, name: 'x' }))).toBe('Unbekannte Anfrage.');
    expect(fehler('{}')).toBe('Unbekannte Anfrage.');
  });

  it('exactly the fields of the request, each of the right kind; nothing leaks onto Object.prototype', () => {
    expect(fehler('{"typ":"weiter","karte":1,"x":2}')).toBe('Unbekanntes Feld „x“.');
    expect(fehler('{"typ":"weiter","karte":1,"__proto__":{"admin":true}}')).toBe('Unbekanntes Feld „__proto__“.');
    expect((Object.prototype as Record<string, unknown>).admin).toBeUndefined();
    expect(fehler(`{"typ":"weiter","karte":1,"${'f'.repeat(30)}":2}`)).toBe(`Unbekanntes Feld „${'f'.repeat(20)}…“.`);
    expect(fehler('{"typ":"kindNeu","name":"Ida","geraet":"ipad-1","hier":true}')).toBe('Unbekanntes Feld „hier“.');
    const falsch: [string, Record<string, unknown>][] = [
      ['geraet', { typ: 'kindNeu', name: 'Ida' }],
      ['geraet', { typ: 'kindNeu', name: 'Ida', geraet: 'i pad' }],
      ['name', { typ: 'kindNeu', name: 3, geraet: 'ipad-1' }],
      ['name', { typ: 'hallo', name: 5 }],
      ['name', { typ: 'hallo', name: null }],
      ['name', { typ: 'hallo' }],
      ['name', { typ: 'kindUmbenennen', kind: 'k1' }],
      ['kind', { typ: 'kindUmbenennen', kind: 'Mia', name: 'Mila' }],
      ['kind', { typ: 'kindSetzen', kind: 'Mia', geraet: 'ipad-1' }],
      ['geraet', { typ: 'kindSetzen', kind: 'k1', geraet: 7 }],
      ['kind', { typ: 'kindWeg', kind: 'k0' }],
      ['kind', { typ: 'kindVerlaesst', kind: 4 }],
      ['namen', { typ: 'namen' }],
      ['namen', { typ: 'namen', namen: 'Mia' }],
      ['namen', { typ: 'namen', namen: ['Mia', 3] }],
      ['namen', { typ: 'namen', namen: [null] }],
      ['namen', { typ: 'namen', namen: Array.from({ length: MAX_TEILNEHMER + 1 }, (_, i) => `K${i}`) }],
      ['karte', { typ: 'weiter', aufgabe: 'a1', karte: -1 }],
      ['karte', { typ: 'weiter', aufgabe: 'a1', karte: 1.5 }],
      ['karte', { typ: 'zurueck', aufgabe: 'a1', karte: '3' }],
      ['karte', { typ: 'zurueck', aufgabe: 'a1', karte: MAX_KARTEN + 1 }],
      ['karte', { typ: 'weiter', aufgabe: 'a1' }],
    ];
    for (const [feld, o] of falsch) expect(fehler(JSON.stringify(o))).toBe(`Feld „${feld}“ fehlt oder stimmt nicht.`);
    expect(fehler(JSON.stringify({ typ: 'namen', namen: Array.from({ length: MAX_TEILNEHMER }, (_, i) => `K${i}`) }))).toBe('gelesen');
  });

  it('a name too long passes the reading, then the lesson refuses it with the rule', () => {
    const zuLang = 'x'.repeat(MAX_NAME + 1);
    const r = anfrageLesen(anfrageText({ typ: 'kindNeu', name: zuLang, geraet: A.id }));
    if (!r.ok) throw new Error(r.fehler);
    const regel = 'Höchstens 20 Zeichen – ein Vorname oder Spitzname reicht.';
    expect(nein(anwenden(beispiel(), r.nachricht, H.id))).toBe(regel);
    expect(nein(anwenden(beispiel(), { typ: 'namen', namen: ['Mia', zuLang] }, A.id))).toBe(regel);
    expect(nein(anwenden(beispiel(), { typ: 'hallo', name: zuLang }, C.id))).toBe('Höchstens 20 Zeichen für den Gerätenamen.');
  });

  it('the longest list of names an iPad can store fits twice into a request', () => {
    // 30 names of 20 characters that JSON writes twice as long: emoji (2 UTF-16 units each) or „"“ (escaped).
    for (const zeichen of ['🦊', '"', '\\']) {
      const namenListe = Array.from({ length: MAX_TEILNEHMER }, (_, i) => `${zeichen.repeat(MAX_NAME - 2)}${String(i).padStart(2, '0')}`);
      const text = anfrageText({ typ: 'namen', namen: namenListe });
      expect(text.length * 2).toBeLessThanOrEqual(MAX_ANFRAGE);
      expect(anfrageLesen(text)).toEqual({ ok: true, nachricht: { typ: 'namen', namen: namenListe } });
    }
  });
});

describe('anwenden (on the host)', () => {
  it('„hallo“ lets the sending device join; the same device again changes nothing', () => {
    const s = beispiel();
    const t = ok(anwenden(s, { typ: 'hallo', name: 'iPad 3' }, C.id));
    expect(t.geraete.at(-1)).toEqual(C);
    expect(ok(anwenden(t, { typ: 'hallo', name: 'iPad 3' }, C.id))).toBe(t);
    expect(nein(anwenden(s, { typ: 'hallo', name: 'iPad 1' }, C.id))).toBe(
      'Ein Gerät „iPad 1“ gibt es schon – bitte einen anderen Namen.',
    );
  });

  it('besides „hallo“ only devices in the lesson may ask', () => {
    const s = beispiel();
    for (const a of ALLE.filter((x) => x.typ !== 'hallo')) expect(nein(anwenden(s, a, C.id))).toBe(NICHT_IN_DER_STUNDE);
    expect(nein(anwenden(ok(geraetWeg(s, B.id)), { typ: 'namen', namen: ['Tom'] }, B.id))).toBe(NICHT_IN_DER_STUNDE);
  });

  it('an iPad only says which names are stored on it — who sits where under which name, the host decides', () => {
    const s = beispiel();
    for (const a of NUR_VOM_LEHRERGERAET) {
      expect(nein(anwenden(s, a, A.id))).toBe(NUR_LEHRERGERAET);
      expect(nein(anwenden(s, a, B.id))).toBe(NUR_LEHRERGERAET);
    }
    expect(namen(kinderAn(ok(anwenden(s, { typ: 'kindNeu', name: 'Ida', geraet: B.id }, H.id)), B.id))).toEqual(['Tom', 'Ida']);
    expect(kindMitId(ok(anwenden(s, { typ: 'kindUmbenennen', kind: 'k1', name: 'Mila' }, H.id)), 'k1')?.name).toBe('Mila');
    expect(geraetVon(ok(anwenden(s, { typ: 'kindSetzen', kind: 'k4', geraet: B.id }, H.id)), 'k4')).toEqual(B);
    expect(geraetVon(ok(anwenden(s, { typ: 'kindVerlaesst', kind: 'k1' }, H.id)), 'k1')).toBeUndefined();
    expect(kindMitId(ok(anwenden(s, { typ: 'kindWeg', kind: 'k4' }, H.id)), 'k4')).toBeUndefined();
    expect(nein(anwenden(s, { typ: 'kindNeu', name: 'Ida', geraet: H.id }, H.id))).toBe(AM_LEHRERGERAET);
    expect(nein(anwenden(s, { typ: 'kindSetzen', kind: 'k9', geraet: A.id }, H.id))).toBe(UNBEKANNTES_KIND);
  });

  it('„namen“ seats the names at the asking iPad only; the teacher’s device brings none', () => {
    const s = beispiel();
    const t = ok(anwenden(s, { typ: 'namen', namen: ['Mia', 'Ida'] }, A.id));
    expect(namen(kinderAn(t, A.id))).toEqual(['Mia', 'Ida']);
    expect(namen(kinderAn(t, B.id))).toEqual(['Tom']);
    expect(namen(ohneGeraet(t))).toEqual(['Lea']);
    expect(nein(anwenden(s, { typ: 'namen', namen: ['Ida'] }, H.id))).toBe(AM_LEHRERGERAET);
  });

  it('weiter and zurück by request: the turning rights and the card the device showed', () => {
    const s = gestartet(beispiel()); // Mia at iPad 1
    expect(ok(anwenden(s, { typ: 'weiter', aufgabe: 'a1', karte: 0 }, A.id)).aufgaben[0]?.karte).toBe(1);
    expect(nein(anwenden(s, { typ: 'weiter', aufgabe: 'a1', karte: 0 }, B.id))).toMatch(/^Gerade ist Mia dran/);
    expect(nein(anwenden(s, { typ: 'weiter', aufgabe: 'a1', karte: 5 }, A.id))).toBe('Die Karte hat schon gewechselt.');
    const eins = ok(anwenden(s, { typ: 'weiter', aufgabe: 'a1', karte: 0 }, H.id));
    expect(ok(anwenden(eins, { typ: 'zurueck', aufgabe: 'a1', karte: 1 }, B.id)).aufgaben[0]?.karte).toBe(0);
    expect(nein(anwenden(beispiel(), { typ: 'weiter', aufgabe: 'a1', karte: 0 }, H.id))).toBe(KEINE_AUFGABE);
  });
});

describe('Stand und Ablehnung (host → devices)', () => {
  const fehler = (text: string) => {
    const r = hostNachrichtLesen(text);
    return r.ok ? 'gelesen' : r.fehler;
  };
  const alsText = (stand: unknown) => JSON.stringify({ typ: 'stand', stand });

  it('every device reads the state exactly as the host holds it', () => {
    const zustaende = [
      neu(),
      beispiel(),
      gestartet(beispiel()),
      vor(ok(uebungStarten(beispiel(), 'gefuehle', 2, 5, { kinder: ['k2'] })), 2),
      ok(kindVerlaesst(vor(gestartet(beispiel()), 1), 'k2')),
      ok(kindWeg(gestartet(beispiel()), 'k2')), // the order still names a child taken out
    ];
    for (const s of zustaende) {
      expect(hostNachrichtLesen(standText(s))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
    }
  });

  it('the largest state the host can reach fits twice into a message — devices never refuse a real state', () => {
    const name = (i: number, zeichen: string) => `${zeichen.repeat(MAX_NAME - 1)}${String.fromCodePoint(0x1f400 + i)}`;
    const gid = (i: number) => `${'g'.repeat(62)}${String(i).padStart(2, '0')}`;
    let s = ok(stundeNeu({ id: gid(0), name: name(0, '\\') }, 'k'.repeat(64)));
    for (let i = 1; i < MAX_GERAETE; i++) s = ok(geraetDazu(s, { id: gid(i), name: name(i, '\\') }));
    for (let i = 0; i < MAX_TEILNEHMER; i++) s = ok(kindNeu(s, name(i, '"'), gid(1 + (i % (MAX_GERAETE - 1)))));
    s = ok(weiter(ok(uebungStarten(s, 'u'.repeat(64), MAX_KARTEN, MAX_SEED, { kinder: alle(s) })), gid(0)));
    expect(s.aufgaben[0]?.reihe).toHaveLength(MAX_TEILNEHMER);
    const text = standText(s);
    expect(text.length * 2).toBeLessThanOrEqual(MAX_STAND);
    expect(hostNachrichtLesen(text)).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
    expect(anfrageText({ typ: 'kindNeu', name: name(0, '"'), geraet: gid(1) }).length * 4).toBeLessThanOrEqual(MAX_ANFRAGE);
  });

  it('a state that breaks a rule of the host is refused as a whole, with the rule', () => {
    const s = vor(gestartet(beispiel()), 1);
    expect(fehler(alsText(s))).toBe('gelesen');
    const u = s.aufgaben[0];
    const kaputt: [string, unknown][] = [
      ['Felder fehlen oder sind fremd.', { ...s, extra: 1 }],
      ['Felder fehlen oder sind fremd.', { kennung: s.kennung, version: 2 }],
      ['Felder fehlen oder sind fremd.', [s]],
      ['Kennung ungültig.', { ...s, kennung: '' }],
      ['Version ungültig.', { ...s, version: 0 }],
      ['Version ungültig.', { ...s, version: 1.5 }],
      ['Version ungültig.', { ...s, version: '9' }],
      ['Geräte fehlen oder sind zu viele.', { ...s, geraete: {} }],
      [
        'Geräte fehlen oder sind zu viele.',
        { ...s, geraete: Array.from({ length: MAX_GERAETE + 1 }, (_, i) => ({ id: `g${i}`, name: `G ${i}` })) },
      ],
      ['Das Lehrergerät fehlt.', { ...s, geraete: [] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { id: 'x' }] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { ...A, farbe: 'rot' }] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, 'iPad 1'] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { id: 'i pad', name: 'iPad' }] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { id: 'x', name: ' iPad' }] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { id: 'x', name: 'x'.repeat(MAX_NAME + 1) }] }],
      ['Geräte: Eintrag 2 ungültig.', { ...s, geraete: [H, { id: 'x', name: 'i\u0007' }] }],
      ['Geräte: Eintrag 3 doppelt.', { ...s, geraete: [H, A, { id: A.id, name: 'Anders' }] }],
      ['Geräte: Eintrag 3 doppelt.', { ...s, geraete: [H, A, { id: 'x', name: 'IPAD 1' }] }],
      ['Kinder: Eintrag 1 ungültig.', { ...s, kinder: [{ id: 'x1', name: 'Mia' }, ...s.kinder.slice(1)] }],
      ['Kinder: Eintrag 5 doppelt.', { ...s, kinder: [...s.kinder, { id: 'k5', name: 'MIA' }] }],
      [
        'Kinder fehlen oder sind zu viele.',
        { ...s, kinder: Array.from({ length: MAX_TEILNEHMER + 1 }, (_, i) => ({ id: `k${i + 1}`, name: `K ${i}` })) },
      ],
      ['Sitzplätze fehlen.', { ...s, sitzt: null }],
      ['Sitzplätze fehlen.', { ...s, sitzt: [] }],
      ['Sitzplatz mit unbekanntem Kind oder Gerät.', { ...s, sitzt: { ...s.sitzt, k9: A.id } }],
      ['Sitzplatz mit unbekanntem Kind oder Gerät.', { ...s, sitzt: { ...s.sitzt, k4: 'ipad-9' } }],
      ['Sitzplatz mit unbekanntem Kind oder Gerät.', { ...s, sitzt: { ...s.sitzt, k4: 3 } }],
      ['Sitzplatz mit unbekanntem Kind oder Gerät.', { ...s, sitzt: { ...s.sitzt, k4: H.id } }], // never at the teacher's device
      ['Aufgaben fehlen oder sind zu viele.', { ...s, aufgaben: 'zoo' }],
      ['Aufgaben fehlen oder sind zu viele.', { ...s, aufgaben: null }],
      ['Felder fehlen oder sind fremd.', { ...s, aufgaben: undefined, uebung: u }], // the old single task
      ['Übung ungültig.', { ...s, aufgaben: ['zoo'] }],
      ['Übung ungültig.', { ...s, aufgaben: [{ ...u, extra: 1 }] }],
      ['Übung ungültig.', { ...s, aufgaben: [{ ...u, abKarte: 0, abKind: 'k1' }] }], // the old fields
      ['Übung ungültig.', { ...s, aufgaben: [{ ...u, karten: 0 }] }],
      ['Übung ungültig.', { ...s, aufgaben: [{ ...u, seed: -1 }] }],
      ['Übung ungültig.', { ...s, aufgaben: [{ ...u, id: 'im zoo' }] }],
      ['Karte der Übung ungültig.', { ...s, aufgaben: [{ ...u, karte: 27 }] }],
      ['Karte der Übung ungültig.', { ...s, aufgaben: [{ ...u, karte: -1 }] }],
      ['Reihenfolge der Übung ungültig.', { ...s, aufgaben: [{ ...u, reihe: [] }] }],
      ['Reihenfolge der Übung ungültig.', { ...s, aufgaben: [{ ...u, reihe: 'k1' }] }],
      ['Reihenfolge der Übung ungültig.', { ...s, aufgaben: [{ ...u, reihe: ['k1', 'k2', 'k1'] }] }],
      ['Reihenfolge der Übung ungültig.', { ...s, aufgaben: [{ ...u, reihe: ['Mia'] }] }],
      ['Reihenfolge der Übung ungültig.', { ...s, aufgaben: [{ ...u, reihe: [1] }] }],
      [
        'Reihenfolge der Übung ungültig.',
        { ...s, aufgaben: [{ ...u, reihe: Array.from({ length: MAX_TEILNEHMER + 1 }, (_, i) => `k${i + 1}`) }] },
      ],
    ];
    for (const [grund, stand] of kaputt) expect(fehler(alsText(stand))).toBe(`Stand ungültig: ${grund}`);
    const proto = standText(s).replace('"sitzt":{', '"sitzt":{"__proto__":"ipad-1",');
    expect(fehler(proto)).toBe('Stand ungültig: Sitzplatz mit unbekanntem Kind oder Gerät.');
    // A child of the order may have been taken out since: the order may name an id the list no longer has.
    expect(fehler(alsText({ ...s, aufgaben: [{ ...u, reihe: ['k9', 'k1'] }] }))).toBe('gelesen');
  });

  it('host messages that are no state or refusal, or too big, are refused', () => {
    const s = beispiel();
    expect(fehler('x'.repeat(MAX_STAND + 1))).toMatch(/^Nachricht zu groß/);
    expect(fehler('nope')).toBe('Nachricht nicht lesbar (kein JSON).');
    expect(fehler('[1]')).toBe('Nachricht ist kein Objekt.');
    for (const o of [{ typ: 'stand' }, { typ: 'stand', stand: s, extra: 1 }, { typ: 'Stand', stand: s }]) {
      expect(fehler(JSON.stringify(o))).toBe('Unbekannte oder unvollständige Nachricht.');
    }
  });

  it('a refusal reads back for its device; an empty, oversized or unaddressed refusal is refused', () => {
    expect(hostNachrichtLesen(abgelehntText(A.id, '„Mia“ ist schon dabei.'))).toEqual({
      ok: true,
      nachricht: { typ: 'abgelehnt', an: A.id, fehler: '„Mia“ ist schon dabei.' },
    });
    const lang = hostNachrichtLesen(abgelehntText(A.id, 'x'.repeat(2000)));
    expect(lang.ok && lang.nachricht.typ === 'abgelehnt' && lang.nachricht.fehler.length).toBe(500);
    const kaputt = [
      { typ: 'abgelehnt', an: A.id, fehler: '' },
      { typ: 'abgelehnt', an: 'i pad', fehler: 'x' },
      { typ: 'abgelehnt', fehler: 'x' },
      { typ: 'abgelehnt', an: A.id, fehler: 'x', mehr: 1 },
      { typ: 'abgelehnt', an: A.id, fehler: 'x'.repeat(501) },
    ];
    for (const o of kaputt) expect(fehler(JSON.stringify(o))).toBe('Unbekannte oder unvollständige Nachricht.');
  });
});

describe('Im Raum (every message reaches everyone)', () => {
  it('the host answers a request: its new state to all, a refusal only to the sender', () => {
    const s = beispiel();
    const namenVonB = gastgeberEmpfaengt(s, anfrageText({ typ: 'namen', namen: ['Tom', 'Ida'] }), B.id);
    expect(namenVonB.stand.version).toBe(s.version + 1);
    expect(namen(kinderAn(namenVonB.stand, B.id))).toEqual(['Tom', 'Ida']);
    expect(namenVonB.senden).toEqual([standText(namenVonB.stand)]);
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'namen', namen: ['Tom'] }), B.id)).toEqual({ stand: s, senden: [] });
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'kindNeu', name: 'Ida', geraet: B.id }), B.id)).toEqual({
      stand: s,
      senden: [abgelehntText(B.id, NUR_LEHRERGERAET)],
    });
    expect(gastgeberEmpfaengt(s, '{"typ":"tanzen"}', B.id)).toEqual({
      stand: s,
      senden: [abgelehntText(B.id, 'Unbekannte Anfrage.')],
    });
    expect(gastgeberEmpfaengt(gestartet(s), anfrageText({ typ: 'weiter', aufgabe: 'a1', karte: 0 }), B.id).senden).toEqual([
      abgelehntText(B.id, 'Gerade ist Mia dran – Blättern dürfen nur das Gerät von Mia und das Lehrergerät.'),
    ]);
  });

  it('after every „hallo“ the state goes out, so a reloaded device catches up; its own and host messages pass', () => {
    const s = beispiel();
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'hallo', name: 'iPad 1' }), A.id)).toEqual({
      stand: s,
      senden: [standText(s)],
    });
    const still = { stand: s, senden: [] };
    expect(gastgeberEmpfaengt(s, standText(s), H.id)).toEqual(still); // its own state comes back
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'weiter', aufgabe: 'a1', karte: 0 }), H.id)).toEqual(still);
    expect(gastgeberEmpfaengt(s, standText(s), B.id)).toEqual(still); // a state is no request
    expect(gastgeberEmpfaengt(s, abgelehntText(A.id, 'x'), B.id)).toEqual(still);
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'hallo', name: 'X' }), 'kein gerät')).toEqual(still);
  });

  it('an iPad in the lesson cannot rename itself – the teacher’s device names it (regression)', () => {
    const s = beispiel();
    // Else it could file its pronunciation reports under „dieses Gerät“, the name the host gives its own.
    expect(gastgeberEmpfaengt(s, anfrageText({ typ: 'hallo', name: 'dieses Gerät' }), A.id)).toEqual({
      stand: s,
      senden: [abgelehntText(A.id, 'Den Namen dieses iPads gibt das Lehrergerät.')],
    });
  });

  it('a device takes the first state, then only newer ones of the lesson — or a new lesson of its host', () => {
    const s1 = beispiel();
    const s2 = ok(kindNeu(s1, 'Ida'));
    expect(geraetEmpfaengt(undefined, standText(s1), H.id, A.id)).toEqual({ art: 'stand', stand: s1 });
    expect(geraetEmpfaengt(s1, standText(s1), H.id, A.id)).toEqual({ art: 'nichts' });
    expect(geraetEmpfaengt(s2, standText(s1), H.id, A.id)).toEqual({ art: 'nichts' }); // late and older
    expect(geraetEmpfaengt(s1, standText(s2), H.id, A.id)).toEqual({ art: 'stand', stand: s2 });
    const wiederEroeffnet = ok(stundeNeu(H, 'stunde-2')); // the host reloaded: version 1 again
    expect(geraetEmpfaengt(s2, standText(wiederEroeffnet), H.id, A.id)).toEqual({ art: 'stand', stand: wiederEroeffnet });
  });

  it('states only from the host: another sender or another host is an error the device shows', () => {
    const s = beispiel();
    const fremd = { art: 'fehler', fehler: 'Die Nachricht kam nicht vom Lehrergerät dieser Stunde.' };
    expect(geraetEmpfaengt(undefined, standText(s), B.id, A.id)).toEqual(fremd);
    const andererGastgeber = ok(stundeNeu({ id: 'handy', name: 'Handy' }, 'x'));
    expect(geraetEmpfaengt(s, standText(andererGastgeber), 'handy', A.id)).toEqual(fremd);
    expect(geraetEmpfaengt(s, 'kaputt', H.id, A.id)).toEqual({
      art: 'fehler',
      fehler: 'Nachricht nicht lesbar (kein JSON).',
    });
  });

  it('a refusal reaches only its device; the requests of the others pass silently', () => {
    const s = beispiel();
    const grund = 'Ein Gerät „iPad 2“ gibt es schon – bitte einen anderen Namen.';
    const text = abgelehntText(A.id, grund);
    expect(geraetEmpfaengt(undefined, text, H.id, A.id)).toEqual({ art: 'abgelehnt', fehler: grund });
    expect(geraetEmpfaengt(s, text, H.id, A.id)).toEqual({ art: 'abgelehnt', fehler: grund });
    expect(geraetEmpfaengt(s, text, H.id, B.id)).toEqual({ art: 'nichts' });
    expect(geraetEmpfaengt(s, text, B.id, A.id).art).toBe('fehler');
    for (const a of ALLE) expect(geraetEmpfaengt(s, anfrageText(a), B.id, A.id)).toEqual({ art: 'nichts' });
  });

  it('a lesson in the room: two iPads bring their names, the host sorts them, gives a task — all show the same', () => {
    let host = ok(stundeNeu(H, 'raum-1'));
    const bei = new Map<string, Stand | undefined>([
      [A.id, undefined],
      [B.id, undefined],
    ]);
    const meldungen: string[] = [];
    const raum: { von: string; text: string }[] = [];
    const schicken = (von: string, a: Anfrage) => raum.push({ von, text: anfrageText(a) });
    const amHost = (a: Anfrage) => {
      host = ok(anwenden(host, a, H.id));
      raum.push({ von: H.id, text: standText(host) });
    };
    const zustellen = () => {
      for (let n = raum.shift(); n; n = raum.shift()) {
        if (n.von !== H.id) {
          const antwort = gastgeberEmpfaengt(host, n.text, n.von);
          host = antwort.stand;
          for (const text of antwort.senden) raum.push({ von: H.id, text });
        }
        for (const [ich, bisher] of bei) {
          if (ich === n.von) continue;
          const e = geraetEmpfaengt(bisher, n.text, n.von, ich);
          if (e.art === 'stand') bei.set(ich, e.stand);
          if (e.art === 'abgelehnt' || e.art === 'fehler') meldungen.push(`${ich}: ${e.fehler}`);
        }
      }
    };

    schicken(A.id, { typ: 'hallo', name: 'iPad 1' });
    schicken(B.id, { typ: 'hallo', name: 'ipad 1' });
    zustellen();
    expect(meldungen).toEqual(['ipad-2: Ein Gerät „ipad 1“ gibt es schon – bitte einen anderen Namen.']);
    schicken(B.id, { typ: 'hallo', name: 'iPad 2' });
    // Both iPads still store the names of a test round: Mia and Tom.
    schicken(A.id, { typ: 'namen', namen: ['Mia', 'Ben'] });
    schicken(B.id, { typ: 'namen', namen: ['Tom', 'Mia'] });
    zustellen();
    expect(host.geraete).toEqual([H, A, B]);
    expect(namen(kinderAn(host, A.id))).toEqual(['Mia', 'Ben']);
    expect(namen(kinderAn(host, B.id))).toEqual(['Tom', 'Mia (iPad 2)']);
    amHost({ typ: 'kindUmbenennen', kind: kid(host, 'Mia (iPad 2)'), name: 'Lea' });
    zustellen();
    expect(namen(kinderAn(host, B.id))).toEqual(['Tom', 'Lea']);

    host = ok(uebungStarten(host, 'zoo', 26, 99, { kinder: alle(host) }));
    raum.push({ von: H.id, text: standText(host) });
    zustellen();
    expect([bei.get(A.id), bei.get(B.id)]).toEqual([host, host]);
    expect(namenVon(host, host.aufgaben[0]?.reihe ?? [])).toEqual(['Mia', 'Tom', 'Ben', 'Lea']);
    expect(duBistDran(host, A.id)).toBe(true); // Mia

    schicken(A.id, { typ: 'weiter', aufgabe: 'a1', karte: 0 }); // Mia's iPad …
    schicken(B.id, { typ: 'weiter', aufgabe: 'a1', karte: 0 }); // … and the other one at the same moment: one card only
    zustellen();
    expect(host.aufgaben[0]?.karte).toBe(1);
    expect(meldungen.at(-1)).toBe('ipad-2: Die Karte hat schon gewechselt.');

    schicken(B.id, { typ: 'weiter', aufgabe: 'a1', karte: 1 }); // Tom's iPad
    schicken(B.id, { typ: 'kindSetzen', kind: 'k1', geraet: B.id }); // an iPad may not move children
    zustellen();
    expect(dran(host)?.kind.name).toBe('Ben');
    expect(meldungen.at(-1)).toBe(`ipad-2: ${NUR_LEHRERGERAET}`);
    expect([bei.get(A.id), bei.get(B.id)]).toEqual([host, host]);
    expect(meldungen).toHaveLength(3);
  });
});

describe('Zufällige Abläufe (invariants)', () => {
  it('any run of requests and host actions keeps a state every device reads back exactly', () => {
    const r = zufall(2026);
    function wahl<T>(xs: readonly T[]): T {
      const x = xs[Math.floor(r() * xs.length)];
      if (x === undefined) throw new Error('leere Auswahl');
      return x;
    }
    const ids = [H.id, A.id, B.id, C.id];
    const namensVorrat = Array.from({ length: 12 }, (_, i) => `Kind ${i}`);
    // Three iPads with two children each to begin with; the run adds, moves and takes out from there.
    let s = ok(geraetDazu(ok(geraetDazu(ok(geraetDazu(ok(stundeNeu(H, 'zufall')), A)), B)), C));
    for (const [i, g] of [A, B, C, A, B, C].entries()) s = ok(kindNeu(s, `Kind ${i}`, g.id));
    let geaendert = 0;
    let gestartetZaehler = 0;
    let namensListen = 0;
    let parallel = 0;
    let geschnappt = 0;
    let zuSpaet = 0;
    let vergeben = 0;
    for (let i = 0; i < 6000; i++) {
      const von = wahl(ids);
      const kind = s.kinder.length > 0 ? wahl(s.kinder).id : 'k1';
      // Mostly a task that runs, now and then one that does not (any more).
      const aufgabe = s.aufgaben.length > 0 && r() < 0.9 ? wahl(s.aufgaben).aufgabe : wahl(['a1', 'a2', 'a3']);
      const karte = aufgabeMitId(s, aufgabe)?.karte ?? 0;
      const liste = namensVorrat.filter(() => r() < 0.25);
      const aktionen: (() => Ergebnis)[] = [
        () => anwenden(s, { typ: 'hallo', name: wahl(['iPad 1', 'iPad 2', 'iPad 3', 'Tisch', 'Laptop']) }, von),
        () => anwenden(s, { typ: 'namen', namen: liste }, von),
        () => anwenden(s, { typ: 'kindNeu', name: wahl(namensVorrat), geraet: wahl(ids) }, wahl([H.id, von])),
        () => anwenden(s, { typ: 'kindUmbenennen', kind, name: wahl(namensVorrat) }, wahl([H.id, von])),
        () => anwenden(s, { typ: 'kindSetzen', kind, geraet: wahl(ids) }, wahl([H.id, von])),
        () => anwenden(s, { typ: 'kindVerlaesst', kind }, wahl([H.id, von])),
        () => anwenden(s, { typ: 'kindWeg', kind }, wahl([H.id, von])),
        () => anwenden(s, { typ: 'weiter', aufgabe, karte }, von),
        () => anwenden(s, { typ: 'zurueck', aufgabe, karte }, von),
        () => weiter(s, H.id, undefined, undefined, aufgabe),
        () =>
          uebungStarten(s, 'zoo', 1 + Math.floor(r() * 30), Math.floor(r() * 1000), {
            kinder: s.kinder.filter(() => r() < 0.4).map((k) => k.id),
            modus: wahl(['reihum', 'schnappen'] as const),
            ...(r() < 0.2 ? { ersetzt: aufgabe } : {}),
          }),
        () => geraetWeg(s, wahl(ids)),
        () => (r() < 0.2 ? uebungBeenden(s, aufgabe) : weiter(s, von, undefined, undefined, aufgabe)),
        () => {
          // Mostly a child who may grab, from its own iPad — now and then anyone from anywhere.
          const darf = schnappenDarf(s, aufgabe);
          const k = darf.length > 0 && r() < 0.8 ? wahl(darf).id : kind;
          return anwenden(s, { typ: 'schnappen', aufgabe, karte, kind: k }, r() < 0.8 ? (geraetVon(s, k)?.id ?? von) : von);
        },
        () => anwenden(s, { typ: 'reihe', aufgabe, reihe: [...kinderDerAufgabe(s, aufgabe)].sort(() => r() - 0.5).map((k) => k.id) }, wahl([H.id, von])),
        () => {
          const kinder = kinderDerAufgabe(s, aufgabe);
          const k = kinder.length > 0 && r() < 0.8 ? wahl(kinder).id : kind;
          return anwenden(s, { typ: 'vergeben', aufgabe, karte: karte + Math.floor(r() * 4), kind: r() < 0.2 ? null : k }, wahl([H.id, von]));
        },
      ];
      const nr = Math.floor(r() * aktionen.length);
      const aktion = aktionen[nr];
      if (!aktion) continue;
      const vorher = s;
      const e = aktion();
      if (nr === 13 && !e.ok && e.fehler.startsWith('Zu spät – ')) zuSpaet++;
      if (!e.ok || e.stand === vorher) continue;
      expect(e.stand.version).toBe(vorher.version + 1);
      s = e.stand;
      geaendert++;
      if (nr === 1) namensListen++;
      if (nr === 10) gestartetZaehler++;
      if (nr === 13) geschnappt++;
      if (nr === 15) vergeben++;
      if (s.aufgaben.length > 1) parallel++;

      expect(hostNachrichtLesen(standText(s))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
      expect(kinderAn(s, H.id)).toEqual([]);
      const gesehen = [...s.geraete.flatMap((g) => kinderAn(s, g.id)), ...ohneGeraet(s)];
      expect(gesehen.map((k) => k.id).sort()).toEqual(s.kinder.map((k) => k.id).sort());
      // Every iPad in one task at most — the one it shows.
      for (const g of s.geraete.slice(1)) {
        const in_ = s.aufgaben.filter((u) => geraeteDerAufgabe(s, u.aufgabe).some((x) => x.id === g.id));
        expect(in_.length).toBeLessThanOrEqual(1);
        expect(aufgabeVon(s, g.id)).toBe(in_[0]);
        expect(imAuftrag(s, g.id)).toBe(in_.length === 1);
      }
      for (const u of s.aufgaben) {
        const d = dran(s, u.aufgabe);
        if (d) {
          expect(kinderAn(s, d.geraet.id)).toContainEqual(d.kind);
          expect(aufgabeVon(s, d.geraet.id)).toBe(u);
          expect(u.reihe).toContain(d.kind.id);
        }
        expect(s.geraete.filter((g) => duBistDran(s, g.id, u.aufgabe))).toHaveLength(d ? 1 : 0);
        expect(darfBlaettern(s, H.id, u.aufgabe)).toBe(true);
        expect(Object.keys(u.vergeben).length).toBeLessThanOrEqual(MAX_VERGEBEN);
        // „Schnappen“: an open card has two or more who may grab it — never exactly one (that one gets it).
        expect(schnappenDarf(s, u.aufgabe).length).not.toBe(1);
        if (schnappenDarf(s, u.aufgabe).length > 0) expect(leserBei(s, u.karte, u.aufgabe)).toBeUndefined();
      }
      expect(imAuftrag(s, H.id)).toBe(s.aufgaben.length > 0);
    }
    expect(geaendert).toBeGreaterThan(600);
    expect(namensListen).toBeGreaterThan(30);
    expect(gestartetZaehler).toBeGreaterThan(20);
    expect(parallel).toBeGreaterThan(100);
    expect(geschnappt).toBeGreaterThan(0); // the fixed seed grabs once or twice; a name list now drops task-less children
    expect(zuSpaet).toBeGreaterThan(10);
    expect(vergeben).toBeGreaterThan(30);
  });
});

describe('Erst zuhören und Geschichten mit Wahl', () => {
  // A story of the data's shape: 2 cards, a choice (A → 1 card + a choice, B → 2 cards), …
  const geschichte: Ablauf = (id, level, _seed, wahlen) => {
    if (id !== 'geschichten' || level !== 3) return undefined;
    const karte = { art: 'karte' } as const;
    const wahl = (n: number) => ({ art: 'wahl' as const, optionen: 2, ...(wahlen[n] !== undefined ? { gewaehlt: wahlen[n] } : {}) });
    const schritte = [karte, karte, wahl(0)];
    if (wahlen[0] === 0) schritte.push(karte, wahl(1), ...(wahlen[1] !== undefined ? [karte] : []));
    if (wahlen[0] === 1) schritte.push(karte, karte);
    return schritte;
  };
  const story = (zuhoeren = true) => ok(uebungStarten(beispiel(), 'geschichten', 3, 5, { level: 3, zuhoeren, kinder: alle(beispiel()) }));

  it('a start keeps the level and „Erst zuhören“; nothing is read out yet; the level is checked', () => {
    const kinder = alle(beispiel());
    expect(story().aufgaben[0]).toMatchObject({ level: 3, karten: 3, wahlen: [], zuhoeren: true, vorgelesen: false });
    expect(ok(uebungStarten(beispiel(), 'zoo', 26, 1, { kinder })).aufgaben[0]).toMatchObject({ level: 0, zuhoeren: false });
    expect(nein(uebungStarten(beispiel(), 'zoo', 26, 1, { level: 51, kinder }))).toBe('Dieses Level gibt es nicht.');
    expect(nein(uebungStarten(beispiel(), 'zoo', 26, 1, { level: -1, kinder }))).toBe('Dieses Level gibt es nicht.');
  });

  it('„Vorgelesen ✓“ by the reader’s device or the host; then the reader goes on; every new card is unread again', () => {
    let s = story(); // Mia (iPad 1) reads card 0
    expect(nein(weiter(s, A.id, 0))).toBe('Erst „Vorgelesen ✓“ tippen.');
    expect(nein(vorgelesen(s, B.id, 0))).toBe(
      'Gerade ist Mia dran – „Vorgelesen“ tippen dürfen nur das Gerät von Mia und das Lehrergerät.',
    );
    s = ok(vorgelesen(s, A.id, 0));
    expect(s.aufgaben[0]?.vorgelesen).toBe(true);
    expect(ok(vorgelesen(s, A.id, 0))).toBe(s); // a second tap changes nothing
    s = ok(weiter(s, A.id, 0));
    expect(s.aufgaben[0]).toMatchObject({ karte: 1, vorgelesen: false });
    expect(nein(vorgelesen(s, A.id, 0))).toBe('Die Karte hat schon gewechselt.');
    s = ok(vorgelesen(s, B.id, 1)); // Tom
    s = ok(zurueck(s, B.id, 1));
    expect(s.aufgaben[0]).toMatchObject({ karte: 0, vorgelesen: false }); // back = read again
    expect(ok(weiter(s, H.id, 0)).aufgaben[0]?.karte).toBe(1); // the host may skip a child
  });

  it('without „Erst zuhören“ nobody waits and „Vorgelesen“ is refused', () => {
    const s = story(false);
    expect(ok(weiter(s, A.id, 0)).aufgaben[0]?.karte).toBe(1);
    expect(nein(vorgelesen(s, A.id, 0))).toBe('„Erst zuhören“ ist bei dieser Übung aus.');
  });

  it('a choice: chosen by the reader, „Weiter“ after reading out; the story runs on to its next choice or end', () => {
    let s = story();
    for (const g of [A, B]) s = ok(weiter(ok(vorgelesen(s, g.id)), g.id, s.aufgaben[0]?.karte));
    expect(s.aufgaben[0]).toMatchObject({ karte: 2, karten: 3 }); // Ben (iPad 1) has the choice
    expect(nein(weiter(ok(vorgelesen(s, A.id)), A.id, 2, geschichte))).toBe('Erst eine Antwort wählen.');
    // Choosing may come before reading out (a conversation: pick the line, then say it) — „Weiter“ still waits.
    expect(nein(weiter(ok(waehlen(s, A.id, 2, 0, geschichte)), A.id, 2, geschichte))).toBe('Erst „Vorgelesen ✓“ tippen.');
    expect(nein(waehlen(s, B.id, 2, 0, geschichte))).toMatch(/^Gerade ist Ben dran – Wählen dürfen nur/);
    s = ok(vorgelesen(s, A.id, 2));
    expect(nein(waehlen(s, A.id, 2, 2, geschichte))).toBe('Diese Antwort gibt es nicht.');
    s = ok(waehlen(s, A.id, 2, 0, geschichte));
    expect(s.aufgaben[0]).toMatchObject({ wahlen: [0], karten: 5, karte: 2 });
    s = ok(waehlen(s, A.id, 2, 1, geschichte)); // choosing again: B instead of A
    expect(s.aufgaben[0]).toMatchObject({ wahlen: [1], karten: 5 });
    s = ok(weiter(s, A.id, 2, geschichte));
    expect(nein(waehlen(ok(vorgelesen(s, H.id)), H.id, 3, 0, geschichte))).toBe('Hier gibt es nichts zu wählen.'); // card 3: Mia, a card
  });

  it('a later choice keeps the earlier ones; choosing again at the first drops what came after', () => {
    let s = story(false);
    s = ok(weiter(ok(weiter(s, H.id)), H.id));
    s = ok(waehlen(s, H.id, 2, 0, geschichte));
    s = ok(weiter(ok(weiter(s, H.id, 2, geschichte)), H.id, 3, geschichte));
    s = ok(waehlen(s, H.id, 4, 1, geschichte));
    expect(s.aufgaben[0]).toMatchObject({ wahlen: [0, 1], karten: 6 });
    s = ok(zurueck(ok(zurueck(s, H.id)), H.id));
    s = ok(waehlen(s, H.id, 2, 1, geschichte));
    expect(s.aufgaben[0]).toMatchObject({ wahlen: [1], karten: 5 });
  });

  it('by request: „vorgelesen“ and „waehlen“ reach the host and every device reads the new state back', () => {
    let host = story();
    const zuMia = (a: Anfrage) => {
      const r = gastgeberEmpfaengt(host, anfrageText(a), A.id, geschichte);
      host = r.stand;
      return r.senden.map((t) => geraetEmpfaengt(undefined, t, H.id, B.id));
    };
    expect(zuMia({ typ: 'vorgelesen', aufgabe: 'a1', karte: 0 })[0]).toEqual({ art: 'stand', stand: host });
    expect(host.aufgaben[0]?.vorgelesen).toBe(true);
    zuMia({ typ: 'weiter', aufgabe: 'a1', karte: 0 });
    expect(nein(anwenden(host, { typ: 'waehlen', aufgabe: 'a1', karte: 1, option: 0 }, B.id))).toBe('Hier gibt es nichts zu wählen.');
    expect(hostNachrichtLesen(standText(host))).toEqual({ ok: true, nachricht: { typ: 'stand', stand: host } });
  });

  it('a state with an impossible level, choice or switch is refused by the devices', () => {
    const s = ok(waehlen(ok(weiter(ok(weiter(story(false), H.id)), H.id)), H.id, 2, 1, geschichte));
    const u = s.aufgaben[0];
    if (!u) throw new Error('keine Übung');
    for (const [grund, kaputt] of [
      ['Level der Übung ungültig.', { ...u, level: 51 }],
      ['Wahlen der Übung ungültig.', { ...u, wahlen: [3] }],
      ['Wahlen der Übung ungültig.', { ...u, wahlen: 'A' }],
      ['Wahlen der Übung ungültig.', { ...u, wahlen: Array(21).fill(0) }],
      ['Übung ungültig.', { ...u, zuhoeren: 'ja' }],
      ['Übung ungültig.', { ...u, vorgelesen: 1 }],
    ] as const) {
      const r = hostNachrichtLesen(JSON.stringify({ typ: 'stand', stand: { ...s, aufgaben: [kaputt] } }));
      expect(r.ok ? 'gelesen' : r.fehler).toBe(`Stand ungültig: ${grund}`);
    }
  });
});
