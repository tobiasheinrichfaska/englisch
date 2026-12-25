import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus } from '../../src/logic/stunde/ablauf';
import { abdruecke, type FremdeDaten } from '../../src/logic/stunde/passung';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { GemeinsameRunde } from '../../src/ui/stunde/GemeinsameRunde';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// The live region shows a text it is mounted with only after a moment, which the server renderer never reaches.
vi.mock('../../src/ui/Ansage', async (original) => ({
  ...(await original<typeof import('../../src/ui/Ansage')>()),
  Ansage: ({ children }: { children?: ReactNode }) => createElement('p', { role: 'status' }, children),
}));

// R96-S1: only seed and card number travel; a device with another app version showed other sums and nobody was told.
const daten = datenLesen(roh);
const gleich = abdruecke(daten);
const anders = { ...gleich, plus: `${'A'.repeat(4)}${gleich.plus?.slice(4)}` };
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

function seite(ich: 'haupt' | 'ipad-2', fremd: FremdeDaten, level = 0, getrennt = false): string {
  let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
  for (const n of [1, 2]) s = ok(S.geraetDazu(s, { id: `ipad-${n}`, name: `iPad ${n}` }));
  s = ok(S.kindNeu(ok(S.kindNeu(s, 'Mia', 'ipad-1')), 'Tom', 'ipad-2'));
  s = ok(S.uebungStarten(s, 'plus', ablaufAus(daten)('plus', level, 3, [])?.length ?? 0, 3, { level, zuhoeren: false, kinder: ['k1', 'k2'] }));
  const v = (id: string, d: FremdeDaten) => ({ id, name: id === 'gastgeber' ? 'Lehrergerät' : `iPad ${id.slice(5)}`, weg: '', getrennt, log: [], daten: d });
  const api = {
    sitzung: ich === 'haupt' ? { rolle: 'gastgeber', ich, stand: s } : { rolle: 'geraet', ich, name: 'iPad 2', gastgeber: 'haupt', stand: s },
    verbunden: ich === 'haupt' ? [v('ipad-1', gleich), v('ipad-2', fremd)] : [v('gastgeber', fremd)],
    meldungNr: 0,
    beendenGesperrt: false,
  } as unknown as StundeApi;
  const html = renderToStaticMarkup(createElement(Kontext.Provider, { value: api }, createElement(GemeinsameRunde, { daten, onAufnehmen: () => {}, onFertig: () => {} })));
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

describe('a shared round between different app versions', () => {
  it('the same data: no hint on either side, nor before anything was heard', () => {
    for (const ich of ['haupt', 'ipad-2'] as const) for (const d of [gleich, undefined]) expect(seite(ich, d)).not.toContain('App-Version');
  });

  it('the teacher’s device names the iPad to reload, and only that one', () => {
    for (const d of [anders, 'alt'] as const) expect(seite('haupt', d)).toContain('Andere App-Version: iPad 2. ');
  });

  it('the iPad says it above its card, with „Neu laden“', () => {
    const text = seite('ipad-2', anders);
    expect(text).toContain('Dieses iPad hat eine andere App-Version als das Lehrergerät.');
    expect(text).toContain('Neu laden');
    expect(text).toContain('Jetzt rechnet:'); // the round goes on
  });

  it('an older teacher’s device: the iPad names that one, reloading itself would not help', () => {
    const text = seite('ipad-2', 'alt');
    expect(text).toContain('Das Lehrergerät hat eine ältere App-Version.');
    expect(text).not.toContain('Neu laden');
  });

  it('a change in another level says nothing here; a disconnected iPad has its own line', () => {
    expect(seite('haupt', anders, 1)).not.toContain('App-Version');
    expect(seite('ipad-2', anders, 1)).not.toContain('App-Version');
    expect(seite('haupt', anders, 0, true)).not.toContain('App-Version');
  });
});
