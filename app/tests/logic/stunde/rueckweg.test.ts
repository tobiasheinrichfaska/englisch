import { describe, expect, it } from 'vitest';
import { base64url, kompaktPacken, type Beschreibung } from '../../../src/logic/netz/einladung';
import { identitaetText, platzCode, type Identitaet } from '../../../src/logic/netz/identitaet';
import { geraetDazu, stundeNeu, type Ergebnis, type Stand } from '../../../src/logic/stunde/stunde';
import { MAX_PLATZ_CODE, istPlatzCode, verbindungLesen, verbindungText } from '../../../src/logic/stunde/verbindung';
import { MAX_ALTER_MS, rueckwegFuer, rueckwegLesen, sicherungLesen, sicherungText, type Ausweis } from '../../../src/logic/stunde/wieder';

// Back without the two codes:
// the host keeps each iPad's identity with its lesson; an iPad keeps the standing place the host sent it.

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
}

const JETZT = 1_800_000_000_000;
const IPAD_1: Identitaet = { ufrag: 'Ab3dEf7h', pwd: 'Q1w2E3r4T5y6U7i8O9p0AsDf', fingerabdruck: Uint8Array.from({ length: 32 }, (_, i) => 255 - i) };
const IPAD_2: Identitaet = { ufrag: 'Zz9yXw8v', pwd: 'Mn0bVc9xZl8kJh7gFd6sAp5o', fingerabdruck: Uint8Array.from({ length: 32 }, (_, i) => i * 5) };
const ANGEBOT: Beschreibung = {
  ufrag: 'Hu7c',
  pwd: '3tH9mKqLz8VbN2xC5yR1wA0e',
  fingerabdruck: Uint8Array.from({ length: 32 }, (_, i) => i),
  setup: 'actpass',
  kandidaten: [{ adresse: { art: 'ipv4', bytes: Uint8Array.of(192, 168, 178, 23) }, port: 61234 }],
};
const CODE = base64url(platzCode(IPAD_1, ANGEBOT));

/** Host + iPad 1 + iPad 2. */
function stunde(): Stand {
  let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's1abc'));
  s = ok(geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  return ok(geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
}

describe('„platz“: the host sends an iPad its standing place over the live channel', () => {
  it('reads back exactly, with the lesson it belongs to', () => {
    const n = { t: 'platz', kennung: 's1abc', code: CODE } as const;
    expect(verbindungLesen(verbindungText(n))).toEqual(n);
    expect(istPlatzCode(CODE)).toBe(true);
  });

  it('only a rejoin code — not an invitation, not a cut or broken one, not too long — and exactly the fields', () => {
    const einladung = base64url(kompaktPacken('angebot', Uint8Array.of(1, 2, 3, 4, 5, 6), ANGEBOT));
    for (const x of [
      { t: 'platz', kennung: 's1abc', code: einladung },
      { t: 'platz', kennung: 's1abc', code: CODE.slice(0, -2) },
      { t: 'platz', kennung: 's1abc', code: `${CODE}!` },
      { t: 'platz', kennung: 's1abc', code: '' },
      { t: 'platz', kennung: 's1abc', code: 'A'.repeat(MAX_PLATZ_CODE + 1) },
      { t: 'platz', kennung: 'eine Stunde', code: CODE },
      { t: 'platz', code: CODE },
      { t: 'platz', kennung: 's1abc', code: CODE, extra: 1 },
    ]) {
      expect(verbindungLesen(JSON.stringify(x))).toBeUndefined();
    }
  });
});

describe('Sicherung mit Identitäten (the host can make rejoin codes after a reload)', () => {
  it('keeps the identity of each iPad of the lesson and reads it back', () => {
    const s = stunde();
    const ipads = new Map([['ipad-1', IPAD_1], ['ipad-2', IPAD_2]]);
    const gelesen = sicherungLesen(JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT, ipads })), JETZT);
    expect(gelesen?.ipads).toEqual(ipads);
  });

  it('a lesson stored in the older format (no identities) is still read — then without rejoin codes', () => {
    const s = stunde();
    const alt = JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT }));
    expect(Object.keys(alt)).toEqual(['stand', 'zaehler', 'zeit']);
    expect(sicherungLesen(alt, JETZT)).toEqual({ stand: s, zaehler: 2, zeit: JETZT });
  });

  it('a broken identity, or one of a device not in the lesson, is dropped on its own — the lesson stays', () => {
    const s = stunde();
    const roh = JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT, ipads: new Map([['ipad-1', IPAD_1]]) }));
    const ipads = { ...roh.ipads, 'ipad-2': { ...identitaetText(IPAD_2), ufrag: 'x7Qz' }, 'ipad-9': identitaetText(IPAD_2), haupt: identitaetText(IPAD_2) };
    const gelesen = sicherungLesen({ ...roh, ipads }, JETZT);
    expect(gelesen?.stand).toEqual(s);
    expect([...(gelesen?.ipads?.keys() ?? [])]).toEqual(['ipad-1']);
  });

  it('identities that are no object refuse the whole entry, as any other broken field does', () => {
    const roh = JSON.parse(sicherungText({ stand: stunde(), zaehler: 2, zeit: JETZT, ipads: new Map([['ipad-1', IPAD_1]]) }));
    for (const ipads of [null, [], 'ipad-1', 7]) expect(sicherungLesen({ ...roh, ipads }, JETZT)).toBeUndefined();
    expect(sicherungLesen({ ...roh, extra: 1 }, JETZT)).toBeUndefined();
  });

  it('only iPads of the lesson are written (the host is none)', () => {
    const s = stunde();
    const roh = JSON.parse(sicherungText({ stand: s, zaehler: 2, zeit: JETZT, ipads: new Map([['ipad-1', IPAD_1], ['ipad-7', IPAD_2]]) }));
    expect(Object.keys(roh.ipads)).toEqual(['ipad-1']);
  });
});

describe('Rückweg eines iPads (its standing place, kept for a drop or a reload)', () => {
  const AUSWEIS: Ausweis = { kennung: 's1abc', ich: 'ipad-1', name: 'iPad 1', gastgeber: 'haupt', zeit: JETZT - 1000 };
  const WEG = { kennung: 's1abc', code: CODE, zeit: JETZT - 500 };

  it('reads back exactly what was stored; gone after six hours, none from the future', () => {
    expect(rueckwegLesen(JSON.parse(JSON.stringify(WEG)), JETZT)).toEqual(WEG);
    expect(rueckwegLesen({ ...WEG, zeit: JETZT - MAX_ALTER_MS - 1 }, JETZT)).toBeUndefined();
    expect(rueckwegLesen({ ...WEG, zeit: JETZT + 60 * 60 * 1000 }, JETZT)).toBeUndefined();
  });

  it('refuses anything else', () => {
    for (const x of [undefined, null, CODE, [WEG], { ...WEG, extra: 1 }, { kennung: 's1abc', code: CODE }, { ...WEG, code: 'kaputt!' }, { ...WEG, kennung: '' }]) {
      expect(rueckwegLesen(x, JETZT)).toBeUndefined();
    }
  });

  it('counts only with the Ausweis of the same lesson', () => {
    expect(rueckwegFuer(AUSWEIS, WEG)).toBe(WEG);
    expect(rueckwegFuer(AUSWEIS, { ...WEG, kennung: 'andere' })).toBeUndefined();
    expect(rueckwegFuer(undefined, WEG)).toBeUndefined();
    expect(rueckwegFuer(AUSWEIS, undefined)).toBeUndefined();
  });
});
