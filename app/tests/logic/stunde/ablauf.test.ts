import { describe, expect, it } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import { ablaufAus, rundenLevel, zuhoerenVoreingestellt } from '../../../src/logic/stunde/ablauf';
import { stundeNeu, geraetDazu, kindNeu, uebungStarten, vorgelesen, waehlen, weiter, type Ergebnis, type Stand } from '../../../src/logic/stunde/stunde';
import { VOLL_TEXT, ZAEHLER_TEXT, verbindungLesen, vollText, verbindungText } from '../../../src/logic/stunde/verbindung';
import { MAX_GERAETE } from '../../../src/logic/stunde/typen';
import { rundenSchritte, verbBei } from '../../../src/logic/uebungen/runde';
import { dranZeile, ichTue } from '../../../src/logic/stunde/anzeige';
import { datenLesen } from '../../../src/logic/uebungen/typen';

const daten = datenLesen(roh);
const ablauf = ablaufAus(daten);

function ok(r: Ergebnis): Stand {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
}

describe('Ablauf aus den echten Übungsdaten (gemeinsame Runde)', () => {
  it('card levels: one card step per card of the round, the same on every device for the same seed', () => {
    const zoo = ablauf('geschichten', 0, 7, []);
    expect(zoo).toHaveLength(26);
    expect(zoo?.every((s) => s.art === 'karte')).toBe(true);
    expect(ablauf('einmaleins', 0, 42, [])).toHaveLength(10);
    expect(ablauf('einmaleins', 0, 42, [])).toEqual(ablauf('einmaleins', 0, 42, []));
  });

  it('a story with choices runs to its first open choice; a choice made leads on', () => {
    const vorher = ablauf('geschichten', 3, 1, []) ?? [];
    expect(vorher.at(-1)).toEqual({ art: 'wahl', optionen: 2 });
    const danach = ablauf('geschichten', 3, 1, [0]) ?? [];
    expect(danach[vorher.length - 1]).toEqual({ art: 'wahl', optionen: 2, gewaehlt: 0 });
    expect(danach.length).toBeGreaterThan(vorher.length);
    expect(danach.at(-1)).toEqual({ art: 'karte' }); // level 4: one choice, then the story ends
  });

  it('writing, unknown exercises and unknown levels cannot run on several devices', () => {
    expect(ablauf('schreiben', 0, 1, [])).toBeUndefined();
    expect(rundenLevel(daten, 'schreiben', 0)).toBeUndefined();
    expect(ablauf('gibt-es-nicht', 0, 1, [])).toBeUndefined();
    expect(ablauf('geschichten', 99, 1, [])).toBeUndefined();
  });

  it('„Erst zuhören“ is preset for reading levels only', () => {
    const lesen = rundenLevel(daten, 'geschichten', 0);
    const rechnen = rundenLevel(daten, 'plus', 0);
    expect(lesen && zuhoerenVoreingestellt(lesen)).toBe(true);
    expect(rechnen && zuhoerenVoreingestellt(rechnen)).toBe(false);
  });

  it('a real story round on the host: start, read, choose — the steps match what every device builds', () => {
    let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'stunde-x'));
    s = ok(geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(kindNeu(s, 'Mia', 'ipad-1'));
    const start = ablauf('geschichten', 3, 5, []) ?? [];
    s = ok(uebungStarten(s, 'geschichten', start.length, 5, { level: 3, zuhoeren: true, kinder: ['k1'] }));
    for (let k = 0; k < start.length - 1; k += 1) s = ok(weiter(ok(vorgelesen(s, 'ipad-1', k)), 'ipad-1', k, ablauf));
    s = ok(waehlen(ok(vorgelesen(s, 'ipad-1')), 'ipad-1', start.length - 1, 1, ablauf));
    const level = rundenLevel(daten, 'geschichten', 3);
    if (!level || !s.aufgaben[0]) throw new Error('Level 4 fehlt');
    expect(s.aufgaben[0].karten).toBe(rundenSchritte(level, 5, [1]).length);
  });
});

describe('Verbindungsnachrichten', () => {
  it('ping, pong and the host’s greeting read back exactly; anything else is no connection message', () => {
    for (const n of [
      { t: 'ping', n: 1 },
      { t: 'pong', n: 7 },
      { t: 'hallo', name: 'iPad 2', id: 'ipad-2', gastgeber: 'haupt' },
      { t: 'anmelden' },
      { t: 'anmelden', id: 'ipad-2', kennung: 's1abc' },
      { t: 'ende' },
      { t: 'entfernt' },
      { t: 'voll' },
      { t: 'voll', grund: 'platz' },
      { t: 'voll', grund: 'zaehler' },
    ] as const) {
      expect(verbindungLesen(verbindungText(n))).toEqual(n);
    }
    for (const text of [
      '',
      'kaputt',
      '{"t":"ping"}',
      '{"t":"ping","n":1.5}',
      '{"t":"ping","n":1,"x":2}',
      '{"t":"hallo","name":"Laptop","id":"ipad-2","gastgeber":"haupt"}',
      '{"t":"hallo","name":"iPad 2","id":"../x","gastgeber":"haupt"}',
      '{"typ":"weiter","karte":0}',
      '{"t":"hallo","name":"iPad 2","id":"ipad-2","gastgeber":"haupt","x":1}',
      '{"t":"zeit","a":1,"b":2,"x":3}',
      '{"t":"anmelden","id":"ipad-2"}',
      '{"t":"anmelden","kennung":"s1"}',
      '{"t":"anmelden","id":"ipad 2","kennung":"s1"}',
      '{"t":"anmelden","id":"ipad-2","kennung":"s1","name":"iPad 9"}',
      '{"t":"ende","grund":"x"}',
      '{"t":"entfernt","grund":"x"}',
      '{"t":"Entfernt"}',
      '{"t":"voll","text":"x"}',
      '{"t":"voll","n":1}',
      '{"t":"voll","grund":"x"}',
      '{"t":"voll","grund":1}',
      '{"t":"voll","grund":null}',
      '{"t":"voll","grund":"platz","n":1}',
      '{"t":"Voll"}',
      JSON.stringify({ t: 'ping', n: 1, z: 'x'.repeat(400) }),
    ]) {
      expect(verbindungLesen(text)).toBeUndefined();
    }
  });

  it('the refusal text names the real limit (the host holds MAX_GERAETE devices, itself included)', () => {
    expect(VOLL_TEXT).toContain(`höchstens ${MAX_GERAETE - 1} iPads`);
    expect(VOLL_TEXT).toContain('Die Stunde ist voll');
  });

  it('each refusal reason has its own true text; a „voll“ without reason means no place', () => {
    expect(vollText('platz')).toBe(VOLL_TEXT);
    expect(vollText(undefined)).toBe(VOLL_TEXT);
    expect(vollText('zaehler')).toBe(ZAEHLER_TEXT);
    expect(ZAEHLER_TEXT).toContain('neu starten und neu einladen');
    expect(ZAEHLER_TEXT).not.toContain('höchstens');
    expect(VOLL_TEXT).not.toContain('neu einladen');
  });
});

describe('the verb per step: a story\'s choice is „wählt“, in the single and the shared round (R71-D1)', () => {
  it('Geschichten level 4: the cards „liest“, the open choice „wählt“ — also the pill and the Schnappen button', () => {
    const level = rundenLevel(daten, 'geschichten', 3);
    if (!level) throw new Error('Level fehlt');
    const schritte = rundenSchritte(level, 1, []);
    const wahl = schritte.at(-1);
    expect(wahl?.art).toBe('wahl');
    expect(verbBei(level, schritte[0])).toBe('liest');
    expect(verbBei(level, wahl)).toBe('wählt');
    expect(verbBei(level, undefined)).toBe('liest');
    const tom = { id: 'k2', name: 'Tom' };
    expect(dranZeile(tom, true, false, verbBei(level, wahl), false)).toBe('Tom wählt');
    expect(dranZeile(undefined, false, false, verbBei(level, wahl), 'schnappen')).toBe('Wer wählt? Schnapp dir den Text!');
    expect(ichTue(verbBei(level, wahl))).toBe('Ich wähle!');
  });
  it('a conversation\'s step (a role speaks) keeps the level\'s verb', () => {
    const level = rundenLevel(daten, 'gespraeche', 0);
    if (!level) throw new Error('Level fehlt');
    const schritt = rundenSchritte(level, 1, [])[0];
    expect(schritt?.art === 'wahl' && schritt.rolle !== undefined).toBe(true);
    expect(verbBei(level, schritt)).toBe(level.verb);
    expect(level.verb).not.toBe('wählt');
  });
});
