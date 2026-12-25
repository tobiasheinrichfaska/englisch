import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { AmGeraet } from '../../src/ui/stunde/GeraeteUndKinder';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';
import { UebungFuerAlle } from '../../src/ui/stunde/UebungFuerAlle';

// „Reihenfolge: A → B“ with two neighbouring right-to-left names was one right-to-left run: the browser showed B first
// (regression). Every name in such a row stands in its own <bdi>.
const start = vi.hoisted(() => ({ modus: 'reihum' }));
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return { ...echt, useState: (s: unknown) => echt.useState(s === 'reihum' ? start.modus : s) };
});

const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};
const NAMEN = ['علی', 'محمد', 'Mia'];
let stand = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
stand = ok(S.geraetDazu(stand, { id: 'ipad-1', name: 'iPad 1' }));
for (const n of NAMEN) stand = ok(S.kindNeu(stand, n, 'ipad-1'));
const zeigen = (rolle: 'gastgeber' | 'geraet', kind: ReactNode) => {
  const api = { sitzung: { rolle, ich: rolle === 'geraet' ? 'ipad-1' : 'haupt', stand }, verbunden: [], anfragen: () => true } as unknown as StundeApi;
  return renderToStaticMarkup(createElement(Kontext.Provider, { value: api }, kind));
};
const zuteilen = () => zeigen('gastgeber', createElement(UebungFuerAlle, { daten: datenLesen(roh), kinder: ['k1', 'k2', 'k3'] }));
const reihe = (trenner: string) => NAMEN.map((n) => `<bdi>${n}</bdi>`).join(trenner);

describe('names in a row, right-to-left ones too', () => {
  it('„Reihenfolge: … → …“ of „Reihum“', () => {
    start.modus = 'reihum';
    expect(zuteilen()).toContain(`Reihenfolge: ${reihe(' → ')}</p>`);
  });
  it('„Kinder: …, …“ of „Schnappen“', () => {
    start.modus = 'schnappen';
    expect(zuteilen()).toContain(`Kinder: ${reihe(', ')} – wer in einer Runde`);
  });
  it('„Kinder an diesem Gerät“ on an iPad', () => {
    expect(zeigen('geraet', createElement(AmGeraet))).toContain(`>${reihe(', ')}</p>`);
  });
});
