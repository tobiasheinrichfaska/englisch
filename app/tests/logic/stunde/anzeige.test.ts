import { describe, expect, it } from 'vitest';
import { KEIN_KIND_DABEI, dranZeile, hinweisZuruecknehmen, ichTue, meldungZu, mitGeraet, beitrittBesteht, naechster, offenFuer, ohneKinderHinweis, phaseNach } from '../../../src/logic/stunde/anzeige';
import {
  geraetDazu,
  geraetWeg,
  kindNeu,
  kindVerlaesst,
  kindWeg,
  schnappen,
  stundeNeu,
  uebungStarten,
  weiter,
  type Ergebnis,
  type Geraet,
  type Stand,
} from '../../../src/logic/stunde/stunde';

const H: Geraet = { id: 'laptop', name: 'Laptop' };
const A: Geraet = { id: 'ipad-1', name: 'iPad 1' };
const B: Geraet = { id: 'ipad-2', name: 'iPad 2' };
const C: Geraet = { id: 'ipad-3', name: 'iPad 3' };

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(`abgelehnt: ${r.fehler}`);
  return r.stand;
}

describe('ohneKinderHinweis', () => {
  it('says what is missing: a child at an iPad, a tick, or a free iPad', () => {
    let s = ok(geraetDazu(ok(geraetDazu(ok(stundeNeu(H, 'stunde-1')), A)), B));
    expect(ohneKinderHinweis(s)).toBe('Erst oben ein Kind an ein iPad setzen.');
    s = ok(kindNeu(s, 'Mia', A.id));
    expect(ohneKinderHinweis(s)).toBe('Erst oben ein Kind an einem iPad ankreuzen.');
    s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: s.kinder.map((k) => k.id) }));
    expect(ohneKinderHinweis(s)).toBe('Alle iPads mit Kindern machen schon eine Aufgabe.');
    // Her iPad is given up while the task runs and iPad 2 is free: nobody sits at an iPad.
    s = ok(kindVerlaesst(s, (s.kinder[0] as { id: string }).id));
    expect(ohneKinderHinweis(s)).toBe('Erst oben ein Kind an ein iPad setzen.');
  });
});

describe('dranZeile', () => {
  const mia = { id: 'k1', name: 'Mia' };
  it('names a reader who sits at no iPad and says only the teacher can go on', () => {
    expect(dranZeile(mia, false, false, 'rechnet', false)).toBe('Mia rechnet – ohne iPad. Weiter geht es nur am Lehrergerät.');
  });
  it('keeps the plain cases', () => {
    expect(dranZeile(mia, true, false, 'liest', false)).toBe('Mia liest');
    expect(dranZeile(mia, true, true, 'liest', false)).toBe('Du bist dran, Mia!');
    expect(dranZeile(undefined, false, false, 'liest', false)).toBe(KEIN_KIND_DABEI);
  });
  it('a task whose only child was taken out does not say that nobody sits at an iPad (regression)', () => {
    let s = ok(geraetDazu(ok(geraetDazu(ok(stundeNeu(H, 'stunde-1')), A)), B));
    s = ok(kindNeu(ok(kindNeu(s, 'Mia', A.id)), 'Tom', B.id));
    const mia = (s.kinder[0] as { id: string }).id;
    for (const modus of ['reihum', 'schnappen'] as const) {
      const ohne = ok(kindWeg(ok(uebungStarten(s, 'zoo', 26, 7, { kinder: [mia], modus })), mia));
      const u = ohne.aufgaben[0];
      if (!u) throw new Error('Aufgabe fehlt');
      expect(dranZeile(undefined, false, false, 'liest', offenFuer(ohne, H.id, u))).toBe('Bei dieser Aufgabe ist kein Kind mehr dabei.');
    }
  });
  it('an open card: only a device that can grab is told to grab, each with the level\'s verb', () => {
    expect(dranZeile(undefined, false, false, 'liest', 'schnappen')).toBe('Wer liest? Schnapp dir den Text!');
    expect(dranZeile(undefined, false, false, 'spricht', 'gastgeber')).toBe('Wer spricht? Noch offen – die Kinder schnappen.');
    expect(dranZeile(undefined, false, false, 'erklärt', 'zusehen')).toBe('Wer erklärt? Noch offen.');
    expect(dranZeile(undefined, false, false, 'liest', 'niemand')).toBe('Noch offen – kein Kind kann schnappen. Unten ein Kind wählen oder weiterblättern.');
  });
  it('offenFuer: the teacher\'s device and an iPad whose children all read have no „Ich lese!“ (regression)', () => {
    let s = ok(stundeNeu(H, 'stunde-1'));
    for (const g of [A, B, C]) s = ok(geraetDazu(s, g));
    for (const [name, g] of [['Mia', A], ['Tom', B], ['Ben', C]] as const) s = ok(kindNeu(s, name, g.id));
    s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: s.kinder.map((k) => k.id), modus: 'schnappen' }));
    const u0 = s.aufgaben[0];
    if (!u0) throw new Error('Aufgabe fehlt');
    expect([H, A, B, C].map((g) => offenFuer(s, g.id, u0))).toEqual(['gastgeber', 'schnappen', 'schnappen', 'schnappen']);
    const mia = s.kinder[0];
    if (!mia) throw new Error('Mia fehlt');
    s = ok(schnappen(s, A.id, mia.id, 0));
    const gegriffen = s.aufgaben[0];
    if (!gegriffen) throw new Error('Aufgabe fehlt');
    expect([H, A, B].map((g) => offenFuer(s, g.id, gegriffen))).toEqual([false, false, false]);
    s = ok(weiter(s, A.id, 0)); // card 1: Mia read this round, Tom and Ben may grab
    const u1 = s.aufgaben[0];
    if (!u1) throw new Error('Aufgabe fehlt');
    expect([H, A, B, C].map((g) => offenFuer(s, g.id, u1))).toEqual(['gastgeber', 'zusehen', 'schnappen', 'schnappen']);
    expect(dranZeile(undefined, false, false, 'liest', offenFuer(s, H.id, u1))).not.toContain('Schnapp dir');
    expect(dranZeile(undefined, false, false, 'liest', offenFuer(s, A.id, u1))).not.toContain('Schnapp dir');
    expect(dranZeile(undefined, false, false, 'liest', offenFuer(s, B.id, u1))).toBe('Wer liest? Schnapp dir den Text!');
    // Reihum: never open.
    let r = ok(stundeNeu(H, 'stunde-2'));
    r = ok(geraetDazu(r, A));
    r = ok(kindNeu(r, 'Mia', A.id));
    r = ok(uebungStarten(r, 'zoo', 4, 1, { kinder: r.kinder.map((k) => k.id) }));
    const ur = r.aufgaben[0];
    if (!ur) throw new Error('Aufgabe fehlt');
    expect([H, A].map((g) => offenFuer(r, g.id, ur))).toEqual([false, false]);
  });
});

describe('offenFuer: nobody can grab (R71-U1)', () => {
  it('the teacher\'s device is not told the children grab when no child can (all iPads of the task removed)', () => {
    let s = ok(stundeNeu(H, 'stunde-1'));
    for (const g of [A, B]) s = ok(geraetDazu(s, g));
    s = ok(kindNeu(s, 'Mia', A.id));
    s = ok(kindNeu(s, 'Tom', B.id));
    s = ok(uebungStarten(s, 'zoo', 26, 7, { kinder: s.kinder.map((k) => k.id), modus: 'schnappen' }));
    s = ok(geraetWeg(s, A.id));
    s = ok(geraetWeg(s, B.id));
    s = ok(weiter(s, H.id, 0));
    const u = s.aufgaben[0];
    if (!u) throw new Error('Aufgabe fehlt');
    expect(offenFuer(s, H.id, u)).toBe('niemand');
    expect(dranZeile(undefined, false, false, 'liest', offenFuer(s, H.id, u))).not.toContain('die Kinder schnappen');
  });
});

describe('anzeige', () => {
  it('hinweisZuruecknehmen: takes back only the hint still showing', () => {
    const hinweis = meldungZu('fehler', 'hi');
    expect(hinweisZuruecknehmen(hinweis)(hinweis)).toBeUndefined();
    expect(hinweisZuruecknehmen(hinweis)('Diese Übung kann nicht auf mehreren Geräten laufen.')).toBe('Diese Übung kann nicht auf mehreren Geräten laufen.');
    expect(hinweisZuruecknehmen(undefined)('Für „hi“ fehlt die Aufnahme.')).toBe('Für „hi“ fehlt die Aufnahme.');
    expect(hinweisZuruecknehmen(hinweis)(undefined)).toBeUndefined();
  });
  it('meldungZu: nothing for a played clip, a hint otherwise', () => {
    expect(meldungZu('mp3', 'hi')).toBeUndefined();
    expect(meldungZu('fehlt', 'hi')).toBe('Für „hi“ fehlt die Aufnahme.');
    expect(meldungZu('fehler', 'hi')).toContain('Vorlesen hat nicht geklappt');
  });

  it('beitrittBesteht: after the lesson ended (ended entries, no kept place) the join page starts anew (regression)', () => {
    expect(beitrittBesteht([{ getrennt: true }], undefined)).toBe(false);
    expect(beitrittBesteht([], undefined)).toBe(false);
    expect(beitrittBesteht([{ getrennt: true }], { name: 'iPad 1' })).toBe(true); // a kept place: „Wieder beitreten“
    expect(beitrittBesteht([{ getrennt: false }], undefined)).toBe(true);
  });

  it('phaseNach: the camera of the join page closes once the iPad is back by itself (regression)', () => {
    expect(phaseNach('scannen', true)).toBe('verbunden');
    expect(phaseNach('scannen', false)).toBe('scannen');
    expect(phaseNach('antwort', true)).toBe('verbunden'); // an answer QR must not stay once the rejoin worked
    expect(phaseNach('warten', true)).toBe('verbunden');
    expect(phaseNach('bereit', true)).toBe('verbunden');
    expect(phaseNach('antwort', false)).toBe('antwort');
    expect(phaseNach('warten', false)).toBe('warten');
    expect(phaseNach('wieder', true)).toBe('wieder');
    expect(phaseNach('fehler', true)).toBe('verbunden'); // an old error view must not hide that it is back
    expect(phaseNach('fehler', false)).toBe('fehler');
    expect(phaseNach('hoeren', true)).toBe('verbunden'); // the microphone view goes like the camera
  });

  it('ichTue: first person of the verb, with a fallback', () => {
    expect(ichTue('liest')).toBe('Ich lese!');
    expect(ichTue('unbekannt')).toBe('Ich bin dran!');
    expect(ichTue('toString')).toBe('Ich bin dran!');
  });

  it('mitGeraet and naechster follow the seats and the order', () => {
    let s = ok(stundeNeu(H, 'stunde-1'));
    s = ok(geraetDazu(s, A));
    s = ok(kindNeu(s, 'Mia', A.id));
    s = ok(kindNeu(s, 'Tom', A.id));
    const mia = s.kinder[0];
    const tom = s.kinder[1];
    if (!mia || !tom) throw new Error('Kinder fehlen');
    expect(mitGeraet(s, mia)).toBe('Mia (iPad 1)');
    expect(mitGeraet(s, { id: 'x', name: 'Fremd' })).toBe('Fremd (kein Gerät)');
    s = ok(uebungStarten(s, 'zoo', 4, 1, { kinder: [mia.id, tom.id] }));
    const u = s.aufgaben[0];
    if (!u) throw new Error('Aufgabe fehlt');
    expect(naechster(s, u, 0)?.id).toBe(mia.id);
    expect(naechster(s, u, 1)?.id).toBe(tom.id);
    expect(naechster(s, u, 2)?.id).toBe(mia.id);
  });
});
