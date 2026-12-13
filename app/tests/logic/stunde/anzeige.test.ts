import { describe, expect, it } from 'vitest';
import { dranZeile, hinweisZuruecknehmen, ichTue, meldungZu, mitGeraet, beitrittBesteht, naechster, phaseNach } from '../../../src/logic/stunde/anzeige';
import {
  geraetDazu,
  kindNeu,
  stundeNeu,
  uebungStarten,
  type Ergebnis,
  type Geraet,
  type Stand,
} from '../../../src/logic/stunde/stunde';

const H: Geraet = { id: 'laptop', name: 'Laptop' };
const A: Geraet = { id: 'ipad-1', name: 'iPad 1' };

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(`abgelehnt: ${r.fehler}`);
  return r.stand;
}

describe('dranZeile', () => {
  const mia = { id: 'k1', name: 'Mia' };
  it('names a reader who sits at no iPad and says only the teacher can go on', () => {
    expect(dranZeile(mia, false, false, 'rechnet', false)).toBe('Mia rechnet – ohne iPad. Weiter geht es nur am Lehrergerät.');
  });
  it('keeps the plain cases', () => {
    expect(dranZeile(mia, true, false, 'liest', false)).toBe('Mia liest');
    expect(dranZeile(mia, true, true, 'liest', false)).toBe('Du bist dran, Mia!');
    expect(dranZeile(mia, true, false, 'liest', true)).toBe('Wer liest? Schnapp dir den Text!');
    expect(dranZeile(undefined, false, false, 'liest', false)).toBe('Niemand sitzt an einem Gerät.');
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
