import { describe, expect, it } from 'vitest';
import { hostNachrichtLesen } from '../../../src/logic/stunde/nachrichten';
import {
  geraetDazu,
  karteVergeben,
  kindNeu,
  reiheAendern,
  schnappen,
  stundeNeu,
  uebungStarten,
  weiter,
  type Ergebnis,
  type Stand,
} from '../../../src/logic/stunde/stunde';
import { verbindungLesen, verbindungText } from '../../../src/logic/stunde/verbindung';
import {
  MAX_ALTER_MS,
  MAX_IPADS,
  UHR_TOLERANZ_MS,
  anmeldung,
  anspruchPruefen,
  ausweisLesen,
  VERSION_SPRUNG,
  nachNeustart,
  namenMerken,
  namenSenden,
  namenUebernommen,
  sicherungLesen,
  sicherungText,
  wiederkehrer,
  type Ausweis,
} from '../../../src/logic/stunde/wieder';

describe('names stored on an iPad (regression)', () => {
  it('a „Kind n“ the host made up does not replace the real name stored; a suffixed or hand-chosen name does', () => {
    expect(namenMerken(['Maximilian-Josef', 'Ida'], ['Kind 2', 'Ida'])).toEqual(['Maximilian-Josef', 'Ida']);
    expect(namenMerken(['Maximilian-Josef'], ['Maximilian-J (iPad 2)'])).toEqual(['Maximilian-J (iPad 2)']);
    expect(namenMerken(['Ida'], ['Ben'])).toEqual(['Ben']);
    expect(namenMerken(['Ida'], ['Kind 3', 'Kind 4'])).toEqual(['Ida', 'Kind 4']);
    expect(namenMerken(['Kind 2'], ['Kind 2'])).toEqual(['Kind 2']);
    expect(namenMerken([], ['Kind 2'])).toEqual(['Kind 2']);
  });

  it('a „Kind n“ that is itself a stored name stays, even when another stored name is missing', () => {
    expect(namenMerken(['Ida', 'Kind 3'], ['Kind 3'])).toEqual(['Kind 3']);
  });

  it('a stored name shown with the host\'s suffix is not missing, so a hand-chosen „Kind n“ is not swapped for it', () => {
    expect(namenMerken(['Ida'], ['Ida (iPad 2)', 'Kind 3'])).toEqual(['Ida (iPad 2)', 'Kind 3']);
  });

  it('go to the teacher only into a lesson the iPad was not part of — coming back, the host is right', () => {
    const vorher = { kennung: 'stunde-1', ich: 'ipad-1' };
    expect(namenSenden(undefined, 'stunde-1', 'ipad-1')).toBe(true);
    expect(namenSenden(vorher, 'stunde-1', 'ipad-1')).toBe(false);
    expect(namenSenden(vorher, 'stunde-2', 'ipad-1')).toBe(true);
    expect(namenSenden(vorher, 'stunde-1', 'ipad-2')).toBe(true);
  });
});

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
}

const JETZT = 1_800_000_000_000;

/** Host + iPad 1 (Mia) + iPad 2 (Tom), a story running at card 2. */
function stunde(): Stand {
  let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's1abc'));
  s = ok(geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  s = ok(geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
  s = ok(kindNeu(s, 'Mia', 'ipad-1'));
  s = ok(kindNeu(s, 'Tom', 'ipad-2'));
  s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ['k1', 'k2'] }));
  return ok(weiter(ok(weiter(s, 'haupt')), 'haupt'));
}

const AUSWEIS: Ausweis = { kennung: 's1abc', ich: 'ipad-2', name: 'iPad 2', gastgeber: 'haupt', zeit: JETZT - 1000 };

describe('Ausweis eines iPads (its place in a lesson, kept for a reload)', () => {
  it('reads back exactly what was stored', () => {
    expect(ausweisLesen(JSON.parse(JSON.stringify(AUSWEIS)), JETZT)).toEqual(AUSWEIS);
  });

  it('is gone after six hours, and one from the future does not count', () => {
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT - MAX_ALTER_MS }, JETZT)).toEqual({ ...AUSWEIS, zeit: JETZT - MAX_ALTER_MS });
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT - MAX_ALTER_MS - 1 }, JETZT)).toBeUndefined();
    // A clock set back a little keeps the entry; far in the future it does not.
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT + 1000 }, JETZT)).toEqual({ ...AUSWEIS, zeit: JETZT + 1000 });
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT + 60 * 60 * 1000 }, JETZT)).toBeUndefined();
  });

  it('the clock tolerance ends exactly at UHR_TOLERANZ_MS ahead', () => {
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT + UHR_TOLERANZ_MS }, JETZT)).toEqual({ ...AUSWEIS, zeit: JETZT + UHR_TOLERANZ_MS });
    expect(ausweisLesen({ ...AUSWEIS, zeit: JETZT + UHR_TOLERANZ_MS + 1 }, JETZT)).toBeUndefined();
  });

  it('refuses anything else: missing or extra fields, bad ids, a name the host never gives', () => {
    for (const x of [
      undefined,
      null,
      'iPad 2',
      [AUSWEIS],
      { ...AUSWEIS, extra: 1 },
      { kennung: 's1abc', ich: 'ipad-2', name: 'iPad 2', gastgeber: 'haupt' },
      { ...AUSWEIS, ich: '../ipad' },
      { ...AUSWEIS, kennung: '' },
      { ...AUSWEIS, gastgeber: 'haupt gerät' },
      { ...AUSWEIS, name: 'Mias iPad' },
      { ...AUSWEIS, name: 'iPad 100' },
      { ...AUSWEIS, zeit: '1800000000000' },
      { ...AUSWEIS, zeit: Number.NaN },
    ]) {
      expect(ausweisLesen(x, JETZT)).toBeUndefined();
    }
  });
});

describe('Anmelden: the first message of an iPad on a new connection', () => {
  it('a new iPad says nothing about itself, a known one its id and the lesson — no name, the host gives that', () => {
    expect(anmeldung(undefined)).toEqual({ t: 'anmelden' });
    expect(anmeldung(AUSWEIS)).toEqual({ t: 'anmelden', id: 'ipad-2', kennung: 's1abc' });
    expect(verbindungLesen(verbindungText(anmeldung(AUSWEIS)))).toEqual(anmeldung(AUSWEIS));
  });
});

describe('Wiederkehrer: which place a joining iPad gets', () => {
  it('its old device of the same lesson — name included', () => {
    expect(wiederkehrer(stunde(), { id: 'ipad-2', kennung: 's1abc' })).toEqual({ id: 'ipad-2', name: 'iPad 2' });
  });

  it('a new place when it comes without a claim, from another lesson, or names no device of this one', () => {
    const s = stunde();
    expect(wiederkehrer(s, {})).toBeUndefined();
    expect(wiederkehrer(s, { id: 'ipad-2' })).toBeUndefined();
    expect(wiederkehrer(s, { id: 'ipad-2', kennung: 'anders' })).toBeUndefined();
    expect(wiederkehrer(s, { id: 'ipad-7', kennung: 's1abc' })).toBeUndefined();
  });

  it('never the host’s place', () => {
    expect(wiederkehrer(stunde(), { id: 'haupt', kennung: 's1abc' })).toBeUndefined();
  });

  it('the children keep their seats: a returning device changes nothing in the lesson', () => {
    const s = stunde();
    const g = wiederkehrer(s, { id: 'ipad-2', kennung: 's1abc' });
    expect(g).toBeDefined();
    if (g) expect(ok(geraetDazu(s, g))).toBe(s);
    expect(s.sitzt).toEqual({ k1: 'ipad-1', k2: 'ipad-2' });
  });
});

describe('Wiederkehrer: a bare claim needs the known identity (regression)', () => {
  const echt = { ufrag: 'u1', pwd: 'p1', fingerabdruck: new Uint8Array([1, 2]) } as never;
  const fremd = { ufrag: 'u2', pwd: 'p2', fingerabdruck: new Uint8Array([9, 9]) } as never;
  const anspruch = { id: 'ipad-2', kennung: 's1abc' };

  it('another device claiming ipad-2 becomes a new iPad, not ipad-2', () => {
    expect(wiederkehrer(stunde(), anspruchPruefen(anspruch, echt, fremd))).toBeUndefined();
  });

  it('the same identity takes its seat; so does a claim while no identity is known (host reload)', () => {
    expect(wiederkehrer(stunde(), anspruchPruefen(anspruch, echt, { ...(echt as object) } as never))).toEqual({ id: 'ipad-2', name: 'iPad 2' });
    expect(wiederkehrer(stunde(), anspruchPruefen(anspruch, undefined, fremd))).toEqual({ id: 'ipad-2', name: 'iPad 2' });
  });
});

describe('nachNeustart', () => {
  it('jumps the version, but never past the largest safe integer', () => {
    const s = stunde();
    expect(nachNeustart(s).version).toBe(s.version + VERSION_SPRUNG);
    expect(nachNeustart({ ...s, version: Number.MAX_SAFE_INTEGER - 5 }).version).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('Sicherung des Lehrergeräts (its lesson, kept for a reload)', () => {
  it('reads back the whole state — running exercise, card, seats — and the count of iPads', () => {
    const s = stunde();
    const gelesen = sicherungLesen(JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT })), JETZT);
    expect(gelesen).toEqual({ stand: s, zaehler: 2, zeit: JETZT });
    expect(gelesen?.stand.aufgaben[0]?.karte).toBe(2);
  });

  it('is gone after six hours', () => {
    const s = stunde();
    expect(sicherungLesen(JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT - MAX_ALTER_MS - 1 })), JETZT)).toBeUndefined();
  });

  it('keeps every rule a device checks — a broken state is no lesson', () => {
    const s = stunde();
    const roh = JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT })) as { stand: Record<string, unknown> };
    expect(sicherungLesen({ ...roh, stand: { ...roh.stand, sitzt: { k1: 'ipad-9' } } }, JETZT)).toBeUndefined();
    expect(sicherungLesen({ ...roh, stand: { ...roh.stand, version: 0 } }, JETZT)).toBeUndefined();
    expect(sicherungLesen({ ...roh, extra: 1 }, JETZT)).toBeUndefined();
    expect(sicherungLesen(undefined, JETZT)).toBeUndefined();
    expect(sicherungLesen('kaputt', JETZT)).toBeUndefined();
    // A state is checked exactly as a device would check it from the host.
    expect(hostNachrichtLesen(JSON.stringify({ typ: 'stand', stand: roh.stand })).ok).toBe(true);
  });

  it('a host name the rules refuse becomes „Lehrergerät“, not „iPad 1“', () => {
    const roh = JSON.parse(sicherungText({ stand: stunde(), zaehler: 2, zeit: JETZT })) as { stand: { geraete: { name: string }[] } };
    const [host] = roh.stand.geraete;
    if (!host) throw new Error('setup');
    host.name = '\u0301\u0301';
    expect(sicherungLesen(roh, JETZT)?.stand.geraete.map((g) => g.name)).toEqual(['Lehrergerät', 'iPad 1', 'iPad 2']);
  });

  it('a name the rules of today refuse is repaired on its own — the lesson and every place stay (regression)', () => {
    const roh = JSON.parse(sicherungText({ stand: stunde(), zaehler: 2, zeit: JETZT })) as {
      stand: { kinder: { id: string; name: string }[]; sitzt: Record<string, string>; aufgaben: unknown[] };
    };
    const [mia, tom] = roh.stand.kinder;
    if (!mia || !tom) throw new Error('setup');
    mia.name = 'Zoe\u0301'; // not composed (NFC)
    tom.name = '\u0301\u0301'; // marks only: nothing to see
    const gelesen = sicherungLesen(roh, JETZT);
    expect(gelesen).toBeDefined();
    expect(gelesen?.stand.kinder.map((k) => k.name)).toEqual(['Zo\u00e9', 'Kind 2']);
    expect(gelesen?.stand.sitzt).toEqual(roh.stand.sitzt);
    expect(gelesen?.stand.aufgaben).toHaveLength(roh.stand.aufgaben.length);
    // Two names that are one after composing: the second is renamed, not the lesson dropped.
    mia.name = 'Zo\u00e9';
    tom.name = 'Zoe\u0301';
    expect(sicherungLesen(roh, JETZT)?.stand.kinder.map((k) => k.name)).toEqual(['Zo\u00e9', 'Kind 2']);
  });

  it('several tasks side by side come back whole — a new order, a grab, cards given', () => {
    let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's2xyz'));
    for (const n of [1, 2, 3]) s = ok(geraetDazu(s, { id: `ipad-${n}`, name: `iPad ${n}` }));
    for (const [name, g] of [['Mia', 1], ['Tom', 2], ['Ida', 3], ['Ben', 1], ['Lea', 2]] as const) s = ok(kindNeu(s, name, `ipad-${g}`));
    s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: ['k1', 'k4'] })); // a1: iPad 1, „Reihum“
    s = ok(uebungStarten(s, 'geschichten', 12, 8, { kinder: ['k2', 'k5'], modus: 'schnappen', zuhoeren: true, level: 3 })); // a2: iPad 2
    s = ok(uebungStarten(s, 'plus', 10, 9, { kinder: ['k3'] })); // a3: iPad 3
    s = ok(reiheAendern(ok(weiter(ok(weiter(s, 'haupt', 0, undefined, 'a1')), 'haupt', 1, undefined, 'a1')), ['k1', 'k4'], 'a1')); // Mia next, not Ben
    s = ok(schnappen(s, 'ipad-2', 'k5', 0, 'a2'));
    s = ok(karteVergeben(s, 4, 'k3', 'a3'));
    expect(s.aufgaben.map((u) => u.aufgabe)).toEqual(['a1', 'a2', 'a3']);
    const gelesen = sicherungLesen(JSON.parse(sicherungText({ stand: s, zaehler: 3, zeit: JETZT })), JETZT);
    expect(gelesen).toEqual({ stand: s, zaehler: 3, zeit: JETZT });
    expect(gelesen?.stand.aufgaben.map((u) => [u.aufgabe, u.karte, u.modus, u.vergeben])).toEqual([
      ['a1', 2, 'reihum', { 0: 'k1', 1: 'k4', 2: 'k1' }],
      ['a2', 0, 'schnappen', { 0: 'k5' }],
      ['a3', 0, 'reihum', { 4: 'k3' }],
    ]);
    // One rule of the tasks broken (Tom of a2 at iPad 3, which does a3): no lesson.
    const roh = JSON.parse(sicherungText({ stand: s, zaehler: 3, zeit: JETZT })) as { stand: { sitzt: Record<string, string> } };
    expect(sicherungLesen({ ...roh, stand: { ...roh.stand, sitzt: { ...roh.stand.sitzt, k2: 'ipad-3' } } }, JETZT)).toBeUndefined();
    // A lesson stored in the old format (one task, `uebung`) is no lesson either: the host starts anew.
    const alt = { ...roh.stand, uebung: null } as Record<string, unknown>;
    delete alt.aufgaben;
    expect(sicherungLesen({ ...roh, stand: alt }, JETZT)).toBeUndefined();
  });

  it('the count never falls below the iPads it named and stays within „iPad 99“', () => {
    const s = stunde();
    const mit = (zaehler: unknown) => sicherungLesen({ stand: JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT })).stand, zaehler, zeit: JETZT }, JETZT);
    expect(mit(1)).toBeUndefined();
    expect(mit(2)?.zaehler).toBe(2);
    expect(mit(MAX_IPADS)?.zaehler).toBe(MAX_IPADS);
    expect(mit(MAX_IPADS + 1)).toBeUndefined();
    expect(mit(2.5)).toBeUndefined();
  });
});

describe('names handed over to the host (audit)', () => {
  it('count as handed over only when the host state shows them', () => {
    expect(namenUebernommen(['Mia', 'Tom'], [])).toBe(false); // refused list: keep the stored names
    expect(namenUebernommen(['Mia', 'Tom'], ['Mia', 'Tom'])).toBe(true);
    expect(namenUebernommen([], [])).toBe(true);
  });
});

describe('verbindungLesen: JSON that is no object', () => {
  it('null, an array and a number are no message', () => {
    for (const text of ['null', '[]', '1', '"x"', 'true']) expect(verbindungLesen(text)).toBeUndefined();
  });
});
