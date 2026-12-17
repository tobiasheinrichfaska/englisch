import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as S from '../../src/logic/stunde/stunde';
import { Steuerung } from '../../src/ui/stunde/Steuerung';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';

// The teacher's box „Reihenfolge und nächste Karten“ shows the order only for two or more children. With one child
// and no next card it had nothing inside and still rendered an empty bordered region (regression).
const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

function stand(kinder: number, weiter: number): S.Stand {
  let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
  s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
  const ids: string[] = [];
  for (const name of ['Mia', 'Tom'].slice(0, kinder)) {
    s = ok(S.kindNeu(s, name, 'ipad-1'));
    ids.push(`k${ids.length + 1}`);
  }
  s = ok(S.uebungStarten(s, 'einmaleins', 3, 1, { kinder: ids }));
  for (let i = 0; i < weiter; i++) s = ok(S.weiter(s, 'haupt'));
  return s;
}

const zeigen = (s: S.Stand) => {
  const u = s.aufgaben[0];
  if (!u) throw new Error('no task');
  const api = { anfragen: () => true } as unknown as StundeApi;
  return renderToStaticMarkup(createElement(Kontext.Provider, { value: api }, createElement(Steuerung, { stand: s, u })));
};

describe('Steuerung with one child', () => {
  it('renders nothing on the last card', () => {
    const s = stand(1, 2);
    expect(s.aufgaben[0]?.karte).toBe(2);
    expect(zeigen(s)).toBe('');
  });

  it('still offers the next cards before the last one', () => {
    const html = zeigen(stand(1, 0));
    expect(html).toContain('Nächste Karten');
    expect(html).not.toContain('Reihenfolge ab der nächsten Karte');
  });

  it('with two children on the last card the order stays', () => {
    const html = zeigen(stand(2, 2));
    expect(html).toContain('Reihenfolge ab der nächsten Karte');
    expect(html).not.toContain('Nächste Karten');
  });
});
