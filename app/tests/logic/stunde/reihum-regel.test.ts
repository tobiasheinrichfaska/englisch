import { describe, expect, it } from 'vitest';
import {
  MAX_VERGEBEN,
  type Ergebnis,
  type LaufendeUebung,
  type Stand,
  geraetDazu,
  geraetVon,
  geraetWeg,
  karteVergeben,
  kindNeu,
  kindSetzen,
  kindVerlaesst,
  kindWeg,
  leserBei,
  naechsteReihe,
  reiheAendern,
  stundeNeu,
  uebungStarten,
  waehlen,
  weiter,
  zurueck,
} from '../../../src/logic/stunde/stunde';
import { hostNachrichtLesen, standText } from '../../../src/logic/stunde/nachrichten';

/**
 * „Reihum“, the rule as the teacher sees it, checked over random lessons: who read the earlier cards stays; the turns of the coming
 * cards go on as they were, only without a child that is taken out; a card given by hand stays with its child. The
 * readers are compared with a plain list of turns (`Modell`), one entry per card.
 */
const FOLGEN = 150;
const SCHRITTE = 45;

const H = 'laptop';
const PADS = ['ipad-1', 'ipad-2', 'ipad-3'];

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(`abgelehnt: ${r.fehler}`);
  return r.stand;
}

function wuerfel(seed: number): (n: number) => number {
  let a = seed;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** A story of three choices: the second answer makes the next part longer or shorter. */
const geschichte = (_id: string, _level: number, _seed: number, wahlen: readonly number[]) => {
  const schritte: ({ art: 'karte' } | { art: 'wahl'; optionen: number; gewaehlt?: number })[] = [{ art: 'karte' }];
  for (let i = 0; i < 3; i += 1) {
    const w = wahlen[i];
    schritte.push({ art: 'wahl', optionen: 2, ...(w === undefined ? {} : { gewaehlt: w }) });
    if (w === undefined) break;
    for (let k = 0; k < (w === 0 ? 5 : 1); k += 1) schritte.push({ art: 'karte' });
  }
  return schritte;
};

const aufgabe = (s: Stand): LaufendeUebung => s.aufgaben[0] as LaufendeUebung;
const leser = (s: Stand): (string | undefined)[] => Array.from({ length: aufgabe(s).karten }, (_, k) => leserBei(s, k, 'a1')?.id);
const ohneDoppelte = (liste: readonly string[]) => [...new Set(liste)];

/** Whose turn card `k` is by the order alone. */
const ordnung = (s: Stand, k: number): string => {
  const reihe = aufgabe(s).reihe.filter((id) => s.kinder.some((x) => x.id === id));
  return reihe[k % reihe.length] as string;
};

/** One turn per card, far past the end; `hand` = the cards given by hand over them. */
class Modell {
  turnus: string[];
  hand = new Map<number, string>();
  constructor(reihe: readonly string[]) {
    this.turnus = Array.from({ length: 200 }, (_, k) => reihe[k % reihe.length] as string);
  }
  liest = (k: number) => this.hand.get(k) ?? this.turnus[k];
  reihe = (karte: number) => ohneDoppelte(this.turnus.slice(karte + 1));
  neueReihe(karte: number, reihe: readonly string[]) {
    this.turnus = this.turnus.map((id, k) => (k <= karte ? id : (reihe[(k - karte - 1) % reihe.length] as string)));
  }
  /** The state cannot tell a card given by hand among the written-down readers from these: it is one of them. */
  festgeschrieben(bis: number, ab = 0) {
    for (const [k, id] of [...this.hand]) {
      if (k < ab || k > bis) continue;
      this.turnus[k] = id;
      this.hand.delete(k);
    }
  }
  ohne(kind: string, karte: number) {
    for (const [k, id] of [...this.hand]) if (id === kind) this.hand.delete(k);
    // The turns a card given by hand took are used up; the others go on without the child.
    const kommt = this.turnus.filter((id, k) => k >= karte && !this.hand.has(k) && id !== kind);
    const rest = ohneDoppelte(kommt.slice(-40));
    let letzter = kommt.at(-1) as string;
    for (let k = karte; k < this.turnus.length; k += 1) {
      if (this.hand.has(k)) {
        if (this.turnus[k] === kind) this.festgeschrieben(k, k);
        continue;
      }
      this.turnus[k] = kommt.shift() ?? (letzter = rest[(rest.indexOf(letzter) + 1) % rest.length] as string);
    }
  }
}

function spielen(seed: number, karten: number) {
  const w = wuerfel(seed);
  const wahl = <T,>(liste: readonly T[]): T => liste[w(liste.length)] as T;
  let s = ok(stundeNeu({ id: H, name: 'Laptop' }, 'stunde-1'));
  PADS.forEach((id, i) => (s = ok(geraetDazu(s, { id, name: `iPad ${i + 1}` }))));
  const n = 1 + w(6);
  for (let i = 0; i < n; i += 1) s = ok(kindNeu(s, `Kind ${i + 1}`, wahl(PADS)));
  const mitWahl = w(3) === 0;
  s = ok(uebungStarten(s, 'x', mitWahl ? 2 : 1 + w(karten), 1, { kinder: s.kinder.map((k) => k.id), zuhoeren: w(2) === 0 }));
  const m = new Modell(aufgabe(s).reihe);
  const weg = new Set<string>();
  const protokoll: string[] = [];
  let gast = 0;

  for (let i = 0; i < SCHRITTE; i += 1) {
    const alt = s;
    const u = aufgabe(s);
    const vor = leser(s);
    const reiheVor = naechsteReihe(s, 'a1').map((k) => k.id);
    const dabei = s.kinder.filter((k) => u.reihe.includes(k.id)).map((k) => k.id);
    const was = wahl(['vor', 'vor', 'vor', 'vor', 'zurueck', 'zurueck', 'zurueck', 'reihe', 'geben', 'geben', 'nehmen', 'waehlen', 'waehlen', 'weg', 'sitz', 'gast', 'ipadWeg']);
    protokoll.push(`${was}@${u.karte}`);
    const sage = () => `Seed ${seed}: ${protokoll.join(' ')}`;
    let herausgenommen: string | undefined;

    if (was === 'vor') {
      const r = weiter(s, H, u.karte, mitWahl ? geschichte : undefined, 'a1');
      if (r.ok) s = r.stand;
    } else if (was === 'zurueck') {
      for (let k = 1 + w(4); k > 0 && aufgabe(s).karte > 0; k -= 1) s = ok(zurueck(s, H, undefined, 'a1'));
    } else if (was === 'reihe' && dabei.length > 0 && u.karte < u.karten) {
      const neu = [...reiheVor];
      for (let j = neu.length - 1; j > 0; j -= 1) {
        const x = w(j + 1);
        [neu[j], neu[x]] = [neu[x] as string, neu[j] as string];
      }
      s = ok(reiheAendern(s, neu, 'a1'));
      if (neu.some((id, j) => id !== reiheVor[j])) {
        // The current card is written down, and the new order goes over what was written down for later cards.
        const jetzt = m.liest(u.karte) as string;
        m.festgeschrieben(u.karte);
        m.turnus[u.karte] = jetzt;
        m.neueReihe(u.karte, neu);
        const nach = leser(s);
        for (let k = u.karte + 1; k < u.karten; k += 1) if (!Object.hasOwn(aufgabe(s).vergeben, String(k))) expect(nach[k], sage()).toBe(neu[(k - u.karte - 1) % neu.length]);
      }
      expect(naechsteReihe(s, 'a1').map((k) => k.id), sage()).toEqual(neu);
    } else if ((was === 'geben' || was === 'nehmen') && dabei.length > 0 && u.karte < u.karten) {
      const k = Math.min(u.karten - 1, u.karte + w(4));
      const kind = was === 'geben' ? wahl(dabei) : null;
      s = ok(karteVergeben(s, k, kind, 'a1'));
      if (kind) m.hand.set(k, kind);
      else if (k < u.rundeAb) m.turnus[k] = leserBei(s, k, 'a1')?.id as string;
      else m.hand.delete(k);
    } else if (was === 'waehlen' && mitWahl) {
      const r = waehlen(s, H, u.karte, w(2), geschichte, 'a1');
      if (r.ok && r.stand !== s) {
        s = r.stand;
        for (const k of [...m.hand.keys()]) if (k > u.karte) m.hand.delete(k);
        if (reiheVor.length > 0) m.neueReihe(u.karte, reiheVor);
        expect(naechsteReihe(s, 'a1').map((k) => k.id), sage()).toEqual(reiheVor);
      }
    } else if (was === 'weg' && dabei.length > 0) {
      herausgenommen = wahl(dabei);
      s = ok(kindWeg(s, herausgenommen));
    } else if (was === 'sitz' && dabei.length > 0) {
      const kind = wahl(dabei);
      const r = geraetVon(s, kind) && w(2) === 0 ? kindVerlaesst(s, kind) : s.geraete.length > 1 ? kindSetzen(s, kind, wahl(s.geraete.slice(1)).id) : undefined;
      if (r?.ok) s = r.stand;
    } else if (was === 'gast' && s.kinder.length < 9) {
      s = ok(kindNeu(s, `Gast ${(gast += 1)}`, s.geraete[1]?.id));
    } else if (was === 'ipadWeg' && w(4) === 0 && s.geraete.length > 1) {
      s = ok(geraetWeg(s, wahl(s.geraete.slice(1)).id));
    }

    const nach = leser(s);
    if (herausgenommen !== undefined) {
      weg.add(herausgenommen);
      protokoll.push(`-${herausgenommen}`);
      if (dabei.length > 1) m.ohne(herausgenommen, u.karte);
      // An earlier card of the child that left goes to a child of the order (seen only when going back).
      for (let k = 0; k < u.karte; k += 1) if (vor[k] === herausgenommen) m.turnus[k] = nach[k] as string;
      const v = aufgabe(s);
      // Who read an earlier card, or reads now, stays.
      for (let k = Math.max(0, u.karte - 40); k <= u.karte && k < u.karten; k += 1) if (vor[k] !== herausgenommen) expect(nach[k], sage()).toBe(vor[k]);
      // Seen before for the coming cards (cards given to the child that leaves back in the order): the same readers in
      // the same sequence, only without it; the other cards given by hand stay where they are.
      const hand = new Map(Object.entries(u.vergeben).map(([k, id]) => [Number(k), id] as const).filter(([k, id]) => k >= Math.max(u.karte, u.rundeAb) && id !== herausgenommen));
      const zurueckgegeben = Object.keys(u.vergeben).filter((k) => u.vergeben[k] === herausgenommen && Number(k) >= Math.max(u.karte, u.rundeAb));
      const gesehen = leser(zurueckgegeben.reduce((x, k) => ok(karteVergeben(x, Number(k), null, 'a1')), alt)).filter((id, k) => k >= u.karte && !hand.has(k) && id !== herausgenommen);
      const jetzt = nach.filter((_, k) => k >= u.karte && !hand.has(k));
      if (dabei.length > 1) expect(jetzt.slice(0, gesehen.length), sage()).toEqual(gesehen);
      for (const [k, id] of hand) expect(nach[k], sage()).toBe(id);
      expect(v.vorgelesen, sage()).toBe(u.vorgelesen && vor[u.karte] !== herausgenommen);
      if (dabei.length === 1) return;
    }
    // Every device takes the state.
    expect(hostNachrichtLesen(standText(s)), sage()).toEqual({ ok: true, nachricht: { typ: 'stand', stand: s } });
    expect(Object.keys(aufgabe(s).vergeben).length, sage()).toBeLessThanOrEqual(MAX_VERGEBEN);

    // The plain list and the state name the same readers, on every card and in the order shown.
    m.festgeschrieben(aufgabe(s).rundeAb - 1);
    // Below a card given by hand it is the turn of whoever the order names there.
    for (const k of m.hand.keys()) m.turnus[k] = ordnung(s, k);
    if (karten > 20) continue; // further back or ahead the state forgets readers on purpose (RUECKBLICK, VORAUS)
    nach.forEach((id, k) => {
      const soll = m.liest(k);
      if (soll !== undefined && !weg.has(soll) && (k >= aufgabe(s).karte || id === vor[k])) expect(id, `${sage()} · Karte ${k}`).toBe(soll);
    });
    expect(naechsteReihe(s, 'a1').map((k) => k.id), sage()).toEqual(m.reihe(aufgabe(s).karte));
  }
}

describe('Reihum: the readers of the coming cards, over random lessons', () => {
  it(`${FOLGEN} short tasks: the state and a plain list of turns name the same readers`, () => {
    for (let seed = 1; seed <= FOLGEN; seed += 1) spielen(seed, 18);
  }, 30_000);
  it(`${FOLGEN} long tasks: a child taken out leaves everyone else's turns as they were`, () => {
    for (let seed = 1; seed <= FOLGEN; seed += 1) spielen(100_000 + seed, 90);
  }, 30_000);
});
