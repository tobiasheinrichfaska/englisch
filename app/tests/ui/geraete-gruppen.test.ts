import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as S from '../../src/logic/stunde/stunde';
import { GeraeteUndKinder } from '../../src/ui/stunde/GeraeteUndKinder';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// „Dazu“ stood once per iPad on the teacher's device without a named group: after a child was taken out the focus
// landed on a bare „Dazu“, and nobody using a screen reader could tell for which iPad (regression).
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

describe('Geräte und Kinder', () => {
  it('names a group for every iPad, with its own „Dazu“ inside', () => {
    let stand = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    for (const n of [1, 2]) stand = ok(S.geraetDazu(stand, { id: `ipad-${n}`, name: `iPad ${n}` }));
    const api = { sitzung: { rolle: 'gastgeber', stand }, verbunden: [], anfragen: () => true } as unknown as StundeApi;
    const html = renderToStaticMarkup(
      createElement(Kontext.Provider, { value: api }, createElement(GeraeteUndKinder, { abgewaehlt: new Set<string>(), onAbgewaehlt: () => {} })),
    );
    const bloecke = html.split('role="group"').slice(1);
    // The whole block is a group too: the focus rescue must not leave it for „Für … starten ▶“ below.
    expect(bloecke.map((b) => /^ aria-label="([^"]*)"/.exec(b)?.[1])).toEqual(['Geräte und Kinder', 'iPad 1', 'iPad 2']);
    for (const b of bloecke.slice(1)) expect(b.split('>Dazu<')).toHaveLength(2);
  });
});
