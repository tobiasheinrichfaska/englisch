import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus } from '../../src/logic/stunde/ablauf';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { GemeinsameRunde } from '../../src/ui/stunde/GemeinsameRunde';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// Listening mode of a conversation in the shared round: an iPad that is not on turn has no „A sagen“ / „B sagen“,
// so its hint must not ask it to choose a sentence (regression: „…, dann einen Satz wählen.“ on every iPad,
// also after „Vorgelesen ✓“ with „Erst zuhören“).
const daten = datenLesen(roh);
const ablauf = ablaufAus(daten);
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

function stand(zuhoeren: boolean): S.Stand {
  let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
  s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
  s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
  s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
  const schritte = ablauf('gespraeche', 0, 3, []) ?? [];
  expect(schritte[0]?.art).toBe('wahl');
  s = ok(S.uebungStarten(s, 'gespraeche', schritte.length, 3, { level: 0, zuhoeren, kinder: ['k1', 'k2'] }));
  return zuhoeren ? ok(S.vorgelesen(s, 'haupt', 0)) : s;
}

function api(s: S.Stand, ich: string): StundeApi {
  const sitzung: StundeApi['sitzung'] =
    ich === 'haupt' ? { rolle: 'gastgeber', ich, stand: s } : { rolle: 'geraet', ich, name: ich, gastgeber: 'haupt', stand: s };
  return { sitzung, verbunden: [], meldung: undefined, meldungNr: 0, ausweis: undefined, naechste: 3, ansicht: undefined, beendenGesperrt: false, anfragen: () => true, starten: () => true, beenden: () => {}, ansehen: () => {}, fuerAlle: async () => 'mp3', melden: () => {}, ping: () => {} } as unknown as StundeApi;
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const zeigen = (s: S.Stand, ich: string) =>
  text(renderToStaticMarkup(createElement(Kontext.Provider, { value: api(s, ich) }, createElement(GemeinsameRunde, { daten, onAufnehmen: () => {}, onFertig: () => {} }))));

describe('listening hint of a conversation choice in the shared round', () => {
  for (const zuhoeren of [false, true]) {
    it(`only a device that can choose is told to choose (Erst zuhören ${zuhoeren ? 'on, after Vorgelesen ✓' : 'off'})`, () => {
      const s = stand(zuhoeren);
      const seiten = ['ipad-1', 'ipad-2', 'haupt'].map((ich) => zeigen(s, ich));
      // Every device is in listening mode and shows the hint.
      for (const seite of seiten) expect(seite).toContain('Erst anhören, dann alle zusammen nachsprechen');
      const mitWahl = seiten.filter((seite) => / A sagen /.test(seite));
      const ohneWahl = seiten.filter((seite) => !/ A sagen /.test(seite));
      expect(mitWahl).toHaveLength(2); // the child on turn and the teacher's device
      expect(ohneWahl).toHaveLength(1);
      for (const seite of mitWahl) expect(seite).toContain('dann einen Satz wählen.');
      for (const seite of ohneWahl) {
        expect(seite).toContain('Erst anhören, dann alle zusammen nachsprechen.');
        expect(seite).not.toContain('Satz wählen');
      }
    });
  }
});
