import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus } from '../../src/logic/stunde/ablauf';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { GemeinsameRunde } from '../../src/ui/stunde/GemeinsameRunde';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// Two finished tasks side by side: „Aufgabe beenden“ with the keyboard moved the focus to „Nächstes Level ▶“ of the
// other one, and the next Enter started a new round on its iPads (regression). Neither restart button may take the
// focus by itself (data-fokus-nie, ui/fokusRettung.ts).
const daten = datenLesen(roh);
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

describe('the finished page on the teacher\'s device', () => {
  it('„Nächstes Level ▶“ and „Noch einmal ▶“ never take the focus by themselves', () => {
    let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
    const karten = ablaufAus(daten)('plus', 0, 3, [])?.length ?? 0;
    s = ok(S.uebungStarten(s, 'plus', karten, 3, { level: 0, kinder: ['k1'] }));
    for (let i = 0; i < karten; i += 1) s = ok(S.weiter(s, 'haupt'));
    const api = { sitzung: { rolle: 'gastgeber', ich: 'haupt', stand: s }, verbunden: [], meldungNr: 0, naechste: 3, beendenGesperrt: false, anfragen: () => true } as unknown as StundeApi;
    const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api }, createElement(GemeinsameRunde, { daten, onAufnehmen: () => {}, onFertig: () => {} })));
    for (const name of ['Nächstes Level ▶', 'Noch einmal ▶']) {
      const knopf = new RegExp(`<button[^>]*>${name}</button>`).exec(html)?.[0];
      expect(knopf, name).toBeDefined();
      expect(knopf, name).toContain('data-fokus-nie');
    }
  });
});
