import { beforeEach, describe, expect, it, vi } from 'vitest';

// Opened with a story already begun, „Schreiben“ was the only exercise whose start page took no focus: it fell to
// „Zurück zu englisch“, and the next Enter left the exercise (regression). No jsdom here: the hooks are stubbed, the
// refs are filled by hand and the effects of the first render are run.
const lauf = vi.hoisted(() => ({ effekte: [] as (() => unknown)[], eintraege: [] as unknown[] }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (s: unknown) => [typeof s === 'function' ? (s as () => unknown)() : s, () => undefined],
  useRef: (s?: unknown) => ({ current: s ?? null }),
  useEffect: (e: () => unknown) => void lauf.effekte.push(e),
  useLayoutEffect: () => undefined,
  useId: () => 'id',
  useContext: () => ({ current: { letzte: null } }),
}));
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => ({ figuren: ['Rex'], eintraege: lauf.eintraege }),
  geschichteSpeichern: () => true,
  geschichteNurAufDerSeite: () => false,
  beiFremderGeschichte: () => () => undefined,
}));

interface Knoten {
  type: unknown;
  props: { children?: unknown; ref?: { current: unknown } };
}
const knoten = (k: unknown): Knoten[] =>
  Array.isArray(k) ? k.flatMap(knoten) : k && typeof k === 'object' && 'props' in k ? [k as Knoten, ...knoten((k as Knoten).props.children)] : [];

describe('the start page of „Schreiben“ takes the focus on its main button', () => {
  beforeEach(() => {
    lauf.effekte = [];
  });
  it.each([
    ['Los ▶', []],
    ['Weiterschreiben ▶', [{ art: 'beschreibung', von: 'Mia', text: 'It is hot.' }]],
  ])('„%s“', async (name, eintraege) => {
    lauf.eintraege = eintraege;
    const { SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde');
    const baum = SchreibRunde({
      level: { figuren: [{ name: 'Rex', bild: '🐶' }] } as never,
      levelNr: 0,
      levelNamen: [{ name: 'A' }] as never,
      onLevel: () => undefined,
      namen: ['Mia'],
      onNamen: () => undefined,
    });
    let fokus: unknown;
    for (const k of knoten(baum)) {
      if (k.props.ref) k.props.ref.current = { focus: () => (fokus = k.props.children), closest: () => null };
    }
    for (const e of lauf.effekte) e();
    expect(fokus).toBe(name);
  });
});
