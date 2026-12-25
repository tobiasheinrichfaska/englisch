import { describe, expect, it } from 'vitest';
import {
  RUECKBLICK,
  VORAUS,
  type Ergebnis,
  type LaufendeUebung,
  type Stand,
  geraetDazu,
  karteVergeben,
  kindNeu,
  kindSetzen,
  kindVerlaesst,
  kindWeg,
  leserBei,
  schnappen,
  schnappenDarf,
  stundeNeu,
  uebungStarten,
  waehlen,
  weiter,
  zurueck,
} from '../../../src/logic/stunde/stunde';
import { hostNachrichtLesen, standText } from '../../../src/logic/stunde/nachrichten';

/**
 * „Schnappen“, the rule as the class sees it, checked over random lessons: who has read in this round waits until every
 * child of the task at an iPad has read; the last one gets the card by itself; then a new round begins. A round that is
 * over stays over, however the cards are turned: the cards before the round count for nobody, whoever gets them.
 */
const FOLGEN = 150;
const SCHRITTE = 60;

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

/** A story of three choices: the second answer makes the next part shorter. */
const geschichte = (_id: string, _level: number, _seed: number, wahlen: readonly number[]) => {
  const schritte: ({ art: 'karte' } | { art: 'wahl'; optionen: number; gewaehlt?: number })[] = [{ art: 'karte' }];
  for (let i = 0; i < 3; i += 1) {
    const w = wahlen[i];
    schritte.push({ art: 'wahl', optionen: 2, ...(w === undefined ? {} : { gewaehlt: w }) });
    if (w === undefined) break;
    for (let k = 0; k < (w === 0 ? 7 : 1); k += 1) schritte.push({ art: 'karte' });
  }
  return schritte;
};
const lang = () => Array.from({ length: 90 }, () => ({ art: 'karte' as const }));

const aufgabe = (s: Stand): LaufendeUebung => s.aufgaben[0] as LaufendeUebung;

/** The readers card by card, and the card the round began with. */
class Modell {
  leser: (string | undefined)[] = [];
  ab = 0;
  karte = 0;
  constructor(public karten: number) {}
  /** The first card each child at an iPad read in this round. */
  private gelesen(da: readonly string[]) {
    const erste = new Map<string, number>();
    for (let k = this.karte - 1; k >= this.ab; k -= 1) {
      const id = this.leser[k];
      if (id !== undefined && da.includes(id)) erste.set(id, k);
    }
    return erste;
  }
  darf = (da: readonly string[]) => da.filter((id) => !this.gelesen(da).has(id));
  ordnen(da: readonly string[]) {
    while (da.length > 0 && this.darf(da).length === 0) this.ab = Math.max(...this.gelesen(da).values()) + 1;
    if (this.karte - this.ab > RUECKBLICK) this.ab = this.karte;
    this.ab = Math.min(this.ab, this.karten, this.karte + VORAUS + 1);
    this.leser = Array.from({ length: this.karten }, (_, k) =>
      k >= this.karte - RUECKBLICK && k <= this.karte + VORAUS ? this.leser[k] : undefined,
    );
    const offen = this.darf(da);
    if (this.karte < this.karten && this.leser[this.karte] === undefined && offen.length === 1) this.leser[this.karte] = offen[0];
  }
  neuerWeg(karten: number) {
    this.karten = karten;
    this.leser = this.leser.slice(0, this.karte + 1);
    this.ab = Math.min(this.ab, this.karte + 1);
  }
}

function spielen(seed: number): number {
  const w = wuerfel(seed);
  const ablauf = seed % 2 === 0 ? geschichte : lang;
  let s = ok(stundeNeu({ id: H, name: 'Laptop' }, 'stunde-1'));
  for (const id of PADS) s = ok(geraetDazu(s, { id, name: id }));
  for (let i = 0, n = 1 + w(5); i < n; i += 1) s = ok(kindNeu(s, `Kind ${i}`, PADS[w(3)]));
  s = ok(uebungStarten(s, 'x', ablauf('', 0, 0, []).length, 1, { kinder: s.kinder.map((k) => k.id), modus: 'schnappen' }));
  const da = () => aufgabe(s).reihe.filter((id) => Object.hasOwn(s.sitzt, id));
  const m = new Modell(aufgabe(s).karten);
  let zug = 0; // a long way back or forward, one card per step
  let voraus = 0;
  const weg: string[] = [];
  m.ordnen(da());
  for (let i = 0; i < SCHRITTE; i += 1) {
    const u = aufgabe(s);
    const schritt = ablauf('', 0, 0, u.wahlen)[u.karte];
    const kinder = s.kinder.map((k) => k.id);
    const kind = kinder[w(kinder.length)] as string;
    let was = w(20);
    if (zug !== 0) {
      was = zug > 0 ? 0 : 8;
      zug -= Math.sign(zug);
    } else if (w(25) === 0) zug = (w(2) === 0 ? 1 : -1) * (5 + w(30));
    if (was < 8) {
      const darf = schnappenDarf(s, 'a1');
      const wer = w(6) === 0 ? undefined : darf[w(Math.max(1, darf.length))]?.id;
      if (wer) {
        s = ok(schnappen(s, s.sitzt[wer] ?? '', wer, u.karte));
        m.leser[u.karte] = wer;
      }
      if (schritt?.art === 'wahl' && schritt.gewaehlt === undefined) {
        s = ok(waehlen(s, H, u.karte, w(2), ablauf));
        m.neuerWeg(aufgabe(s).karten);
      }
      if (u.karte < aufgabe(s).karten) {
        s = ok(weiter(s, H, u.karte, ablauf));
        m.karte += 1;
      }
      weg.push(`${wer ?? ''} weiter`);
    } else if (was < 12 && u.karte > 0) {
      s = ok(zurueck(s, H, u.karte));
      m.karte -= 1;
      weg.push('zurück');
    } else if (was < 14 && u.karte < u.karten && u.reihe.includes(kind)) {
      const wer = w(4) === 0 ? null : kind;
      s = ok(karteVergeben(s, u.karte, wer));
      m.leser[u.karte] = wer ?? undefined;
      weg.push(`Karte an ${wer}`);
    } else if (was === 14) {
      if (Object.hasOwn(s.sitzt, kind)) s = ok(kindVerlaesst(s, kind));
      weg.push(`${kind} ohne iPad`);
    } else if (was < 18) {
      s = ok(kindSetzen(s, kind, PADS[w(3)] as string));
      weg.push(`${kind} sitzt`);
    } else if (was === 18 && kinder.length > 1) {
      s = ok(w(2) === 0 ? kindNeu(s, `Neu ${i}`, 'ipad-1') : kindWeg(s, kind));
      m.leser = m.leser.map((id) => (s.kinder.some((k) => k.id === id) ? id : undefined));
      weg.push(`${kind} heraus oder ein neues Kind`);
    } else if (schritt?.art === 'wahl') {
      const antwort = w(2);
      s = ok(waehlen(s, H, u.karte, antwort, ablauf));
      if (schritt.gewaehlt !== antwort) m.neuerWeg(aufgabe(s).karten);
      weg.push(`Antwort ${antwort}`);
    }
    m.ordnen(da());
    const wo = `Folge ${seed}: ${weg.slice(-12).join(', ')}`;
    expect(Array.from({ length: m.karten }, (_, k) => leserBei(s, k, 'a1')?.id), wo).toEqual(m.leser);
    const offen = m.karte < m.karten && m.leser[m.karte] === undefined ? m.darf(da()) : [];
    expect(schnappenDarf(s, 'a1').map((k) => k.id), wo).toEqual(offen);
    expect(hostNachrichtLesen(standText(s)).ok, wo).toBe(true);
    if (aufgabe(s).rundeAb > aufgabe(s).karte) voraus += 1;
  }
  return voraus;
}

describe('Schnappen: die Regel über zufällige Stunden', () => {
  it(`${FOLGEN} Folgen: wer schnappen darf und wer dran ist, folgt der Regel – auch nach „◀ Zurück“`, () => {
    let voraus = 0;
    for (let seed = 0; seed < FOLGEN; seed += 1) voraus += spielen(seed);
    // The walk must reach the case it is for: a card before the current round.
    expect(voraus).toBeGreaterThan(500);
  });
});
