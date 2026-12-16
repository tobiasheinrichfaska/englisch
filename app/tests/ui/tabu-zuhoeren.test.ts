import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus, rundenLevel, zuhoerenFuer, zuhoerenMoeglich, zuhoerenVoreingestellt } from '../../src/logic/stunde/ablauf';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen, type AppDaten } from '../../src/logic/uebungen/typen';
import { GemeinsameRunde } from '../../src/ui/stunde/GemeinsameRunde';
import { UebungFuerAlle } from '../../src/ui/stunde/UebungFuerAlle';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// A secret Tabu level has no „Erst zuhören“: the guessers never see its card, so „Vorgelesen ✓“ on the explainer's
// iPad only locked „Weiter ▶“ as „Erst „Vorgelesen ✓““. Not offered, not started, and ignored when a task
// (stored before, or sent) still carries it.
const daten = datenLesen(roh);
const ablauf = ablaufAus(daten);
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};
const level = 0;
const tabu = rundenLevel(daten, 'erklaeren', level);

function stand(zuhoeren: boolean): S.Stand {
  let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
  s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
  s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
  s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
  const schritte = ablauf('erklaeren', level, 3, []) ?? [];
  // `zuhoeren` straight into the logic: as a task stored by an older version would hold it.
  return ok(S.uebungStarten(s, 'erklaeren', schritte.length, 3, { level, zuhoeren, kinder: ['k1', 'k2'] }));
}

function api(s: S.Stand, ich: string): StundeApi {
  const sitzung: StundeApi['sitzung'] =
    ich === 'haupt' ? { rolle: 'gastgeber', ich, stand: s } : { rolle: 'geraet', ich, name: 'iPad 1', gastgeber: 'haupt', stand: s };
  return { sitzung, verbunden: [], meldung: undefined, meldungNr: 0, ausweis: undefined, naechste: 3, ansicht: undefined, beendenGesperrt: false, anfragen: () => true, starten: () => true, beenden: () => {}, ansehen: () => {}, fuerAlle: async () => 'mp3', melden: () => {}, ping: () => {} } as unknown as StundeApi;
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('secret Tabu level and „Erst zuhören“', () => {
  it('level 1 of Erklären is secret', () => expect(tabu?.art === 'karten' && tabu.geheim).toBe(true));

  it('logic: not possible, not preset, dropped from a start; its card steps say so', () => {
    if (!tabu) throw new Error('no level');
    expect(zuhoerenMoeglich(tabu)).toBe(false);
    expect(zuhoerenVoreingestellt(tabu)).toBe(false);
    const schritte = ablauf('erklaeren', level, 3, []) ?? [];
    expect(schritte.every((s) => s.art === 'karte' && s.geheim === true)).toBe(true);
    expect(zuhoerenFuer(schritte, true)).toBe(false);
    const lesen = ablauf('geschichten', 0, 3, []) ?? [];
    expect(lesen.some((s) => s.art === 'karte' && s.geheim)).toBe(false);
    expect(zuhoerenFuer(lesen, true)).toBe(true);
    expect(zuhoerenFuer(lesen, false)).toBe(false);
  });

  it('logic: the explainer\'s iPad goes on without „Vorgelesen ✓“ even when the task carries „Erst zuhören“', () => {
    const s = stand(true);
    const r = S.weiter(s, 'ipad-1', 0, ablauf);
    expect(r.ok && r.stand.aufgaben[0]?.karte).toBe(1);
  });

  it('the teacher\'s device offers no „Erst zuhören“ for a secret level', () => {
    const nurTabu: AppDaten = { ...daten, bereiche: daten.bereiche.map((b) => ({ ...b, uebungen: b.uebungen.filter((u) => u.id === 'erklaeren') })).filter((b) => b.uebungen.length > 0) };
    const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api(stand(false), 'haupt') }, createElement(UebungFuerAlle, { daten: nurTabu, kinder: ['k1', 'k2'] })));
    expect(html).toContain('Level 1');
    expect(html).not.toContain('type="checkbox"');
    expect(text(html)).not.toContain('Erst zuhören');
  });

  it('a read level still offers it', () => {
    const nurLesen: AppDaten = { ...daten, bereiche: daten.bereiche.map((b) => ({ ...b, uebungen: b.uebungen.filter((u) => u.id === 'geschichten') })).filter((b) => b.uebungen.length > 0) };
    const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api(stand(false), 'haupt') }, createElement(UebungFuerAlle, { daten: nurLesen, kinder: ['k1', 'k2'] })));
    expect(text(html)).toContain('Erst zuhören');
  });

  it('the explainer\'s iPad shows no „Vorgelesen ✓“ and „Weiter ▶“ is free, even when the task carries „Erst zuhören“', () => {
    const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api(stand(true), 'ipad-1') }, createElement(GemeinsameRunde, { daten, onAufnehmen: () => {}, onFertig: () => {} })));
    const t = text(html);
    expect(t).toContain('Weiter');
    expect(t).not.toContain('Vorgelesen ✓');
    expect(t).not.toContain('Erst „Vorgelesen');
  });
});
