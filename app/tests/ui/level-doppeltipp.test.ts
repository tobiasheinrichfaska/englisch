import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { schrittVersuch } from '../../src/logic/navigation/entprellen';

// A double tap on „Nächstes Level ▶“ landed its second tap on a level button of the new start page (at 320 × 568 the
// level row sits where the end page's button was): it chose and saved Level 11 instead of Level 2. The level choice
// only stamped the step guard and never asked it. Beyond the step buttons, the second tap of a double tap pressed
// whatever the new view showed under the finger (a coin, an answer, a covered word, a figure, „⚑ Klingt falsch?“):
// the app drops every click that close to a step change. No jsdom here: the hooks are stubbed, the page is rendered as
// a function and the handlers are called at chosen tap times; the browser check (pruefen.mjs) does the real taps.
let stempel = { current: { letzte: null as number | null } };
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => [typeof start === 'function' ? (start as () => unknown)() : start, vi.fn()],
    useRef: (start?: unknown) => ({ current: start ?? null }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useId: () => 'id',
    useContext: () => stempel,
  };
});
const gespeichert = vi.fn<(id: string, nr: number) => boolean>(() => true);
vi.mock('../../src/io/level', () => ({ levelLaden: () => 0, levelSpeichern: (id: string, nr: number) => gespeichert(id, nr) }));
vi.mock('../../src/io/vorlesen', () => ({ anhalten: () => undefined, ortSetzen: () => undefined }));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}

function finde(knoten: unknown, passt: (k: Knoten) => boolean): Knoten | undefined {
  if (Array.isArray(knoten)) {
    for (const k of knoten) {
      const t = finde(k, passt);
      if (t) return t;
    }
    return undefined;
  }
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return undefined;
  const k = knoten as Knoten;
  if (passt(k)) return k;
  return finde(k.props.children, passt);
}

/** Runs `handler` as a tap at `zeit` (ms, the clock of the step guard). */
function tippe(handler: () => void, zeit: number): void {
  vi.stubGlobal('performance', { now: () => zeit + 5 });
  vi.stubGlobal('window', { event: { timeStamp: zeit } });
  handler();
}

const uebung = {
  id: 'basis',
  name: 'Basiswortschatz',
  level: Array.from({ length: 14 }, (_, i) => ({ art: 'karten', name: `L${i + 1}`, karten: [] })),
} as never;

/** `onLevel` of the round, as LevelWahl and „Nächstes Level ▶“ call it. */
async function onLevel(): Promise<(nr: number) => void> {
  const { UebungSeite } = await import('../../src/ui/uebungen/UebungSeite');
  const runde = finde(UebungSeite({ uebung, namen: ['Mia', 'Tom'], onNamen: () => undefined }), (k) => typeof k.props['onLevel'] === 'function');
  expect(runde).toBeDefined();
  return runde?.props['onLevel'] as (nr: number) => void;
}

describe('double taps on „Nächstes Level ▶“ and the level buttons', () => {
  beforeEach(() => {
    stempel = { current: { letzte: null } };
    gespeichert.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the second tap, landing on a level button of the new start page, does not choose another level', async () => {
    // „Fertig ✓“ stamped the guard well before.
    stempel.current.letzte = 0;
    const waehle = await onLevel();
    tippe(() => waehle(1), 1000); // „Nächstes Level ▶“
    tippe(() => waehle(10), 1120); // the button of Level 11 now under the finger
    expect(gespeichert.mock.calls).toEqual([['basis', 1]]);
    // A separate tap later still chooses.
    tippe(() => waehle(10), 1700);
    expect(gespeichert.mock.calls).toEqual([['basis', 1], ['basis', 10]]);
  });

  it('„Nächstes Level ▶“ works after „Fertig ✓“, and a level choice stamps the guard for the next page', async () => {
    const waehle = await onLevel();
    expect(schrittVersuch(stempel.current, true, 1000)).toBe(true); // „Fertig ✓“
    tippe(() => waehle(1), 1600);
    expect(gespeichert.mock.calls).toEqual([['basis', 1]]);
    // What „Los ▶“ of the new start page asks when the second tap lands on it.
    expect(schrittVersuch(stempel.current, true, 1720)).toBe(false);
  });

  it('drops any tap on a button within the window after a step change (coin, answer, covered word), not later ones', async () => {
    const { useKlickSperre } = await import('../../src/ui/uebungen/entprellen');
    const { UebungSeite } = await import('../../src/ui/uebungen/UebungSeite');
    // The exercise page filters every click below it.
    const wurzel = UebungSeite({ uebung, namen: ['Mia', 'Tom'], onNamen: () => undefined }) as unknown as Knoten;
    expect(wurzel.props['onClickCapture']).toBeTypeOf('function');
    class Element {
      closest(wahl: string): unknown {
        return wahl.includes('button') ? this : null;
      }
    }
    vi.stubGlobal('Element', Element);
    const filter = useKlickSperre();
    const klick = (zeit: number, detail = 1) => {
      vi.stubGlobal('performance', { now: () => zeit + 5 });
      const e = { timeStamp: zeit, detail, target: new Element(), preventDefault: vi.fn(), stopPropagation: vi.fn() };
      filter(e as never);
      return e.stopPropagation.mock.calls.length === 1 && e.preventDefault.mock.calls.length === 1;
    };
    expect(klick(500)).toBe(false); // nothing changed yet
    stempel.current.letzte = 1000; // „Los ▶“
    expect(klick(1120)).toBe(true);
    // Enter in a field submits its form with a click of detail 0: left alone.
    expect(klick(1150, 0)).toBe(false);
    expect(klick(1400)).toBe(false);
  });
});
