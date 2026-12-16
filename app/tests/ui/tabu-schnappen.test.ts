import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus, rundenLevel } from '../../src/logic/stunde/ablauf';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { GemeinsameRunde } from '../../src/ui/stunde/GemeinsameRunde';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// A secret Tabu card in mode „Schnappen“: while nobody has grabbed it, the iPads must not say
// „Rate mit – … erklärt“ (there is no explainer yet) above „Noch offen – wer erklärt?“ and „Ich erkläre!“.
const daten = datenLesen(roh);
const ablauf = ablaufAus(daten);
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};
const geheimesLevel = [0, 1, 2, 3, 4, 5].find((i) => {
  const l = rundenLevel(daten, 'erklaeren', i);
  return l?.art === 'karten' && l.geheim === true;
});

function stand(): S.Stand {
  let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
  s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
  s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
  s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
  const schritte = ablauf('erklaeren', geheimesLevel as number, 3, []);
  if (!schritte) throw new Error('no steps');
  return ok(S.uebungStarten(s, 'erklaeren', schritte.length, 3, { level: geheimesLevel as number, kinder: ['k1', 'k2'], modus: 'schnappen' }));
}

function text(ich: string, s: S.Stand): string {
  const sitzung: StundeApi['sitzung'] =
    ich === 'haupt' ? { rolle: 'gastgeber', ich, stand: s } : { rolle: 'geraet', ich, name: 'iPad 1', gastgeber: 'haupt', stand: s };
  const api = { sitzung, verbunden: [], meldung: undefined, meldungNr: 0, ausweis: undefined, naechste: 3, ansicht: undefined, beendenGesperrt: false, anfragen: () => true, starten: () => true, beenden: () => {}, ansehen: () => {}, fuerAlle: async () => 'mp3', melden: () => {}, ping: () => {} } as unknown as StundeApi;
  const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api }, createElement(GemeinsameRunde, { daten, onAufnehmen: () => {}, onFertig: () => {} })));
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

describe('secret Tabu card still open in „Schnappen“', () => {
  it('there is a secret level', () => expect(geheimesLevel).toBeDefined());

  it('an iPad names no explainer while the card is open, and still hides the card', () => {
    const t = text('ipad-1', stand());
    expect(t).not.toContain('…');
    expect(t).not.toContain('Rate mit');
    expect(t).toContain('🤫 Wer „Ich erkläre!“ tippt, sieht die Karte – die anderen raten.');
    expect(t).toContain('Noch offen – wer erklärt?');
    expect(t).not.toContain('Hilfswörter');
    expect(t).not.toContain('Verboten');
  });

  it('the teacher\'s device sees the card and no placeholder name', () => {
    const t = text('haupt', stand());
    expect(t).not.toContain('Rate mit');
    expect(t).not.toMatch(/ … (erklärt|ist dran)/);
  });

  it('the Schnappen choice does not promise the text to all for a secret level', () => {
    const q = readFileSync(new URL('../../src/ui/stunde/UebungFuerAlle.tsx', import.meta.url), 'utf8');
    expect(q).toMatch(/level\?\.art === 'karten' && level\.geheim === true\s*\?[^:]*`Schnappen – wer zuerst „\$\{ichTue\(level\.verb\)\}“ tippt, ist dran und sieht die Karte`/);
  });
});
