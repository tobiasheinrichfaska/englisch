import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// In a lesson an iPad only asks the teacher's device for its names. A refused „Los geht's“ (the list stays empty)
// left the page set for the round: the next name the children added with „Dazu“, once accepted, jumped into the
// round and the others could not be added without „Namen ändern“. Any change of the names on „Wer macht mit?“ keeps
// that page open; „Los geht's“ still starts with one tap. No jsdom here: the hooks are stubbed with a small state
// store, the page is rendered as a function and the handlers are called between renders, as React would.
let stempel = { current: { letzte: null as number | null } };
let zustaende: unknown[] = [];
let platz = 0;
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => {
      const i = platz++;
      if (!(i in zustaende)) zustaende[i] = typeof start === 'function' ? (start as () => unknown)() : start;
      const setzen = (neu: unknown) => {
        zustaende[i] = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(zustaende[i]) : neu;
      };
      return [zustaende[i], setzen];
    },
    useRef: (start?: unknown) => ({ current: start ?? null }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useId: () => 'id',
    useContext: () => stempel,
  };
});
vi.mock('../../src/io/level', () => ({ levelLaden: () => 0, levelSpeichern: () => true }));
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

/** Renders the page twice (a state set during render is taken up as React would) and returns „Wer macht mit?“, if shown. */
async function zeige(namen: readonly string[]): Promise<Knoten | undefined> {
  const { UebungSeite } = await import('../../src/ui/uebungen/UebungSeite');
  const { Teilnehmer } = await import('../../src/ui/uebungen/Teilnehmer');
  const daten = (await import('../../src/daten/uebungen.json')).default as { bereiche: { uebungen: unknown[] }[] };
  const uebung = daten.bereiche[0]?.uebungen[0] as Parameters<typeof UebungSeite>[0]['uebung'];
  let baum: unknown;
  for (let i = 0; i < 2; i += 1) {
    platz = 0;
    baum = UebungSeite({ uebung, namen, onNamen: () => undefined });
  }
  return finde(baum, (k) => k.type === Teilnehmer);
}

/** A tap long after any step change (the step guard lets it through). */
let uhr = 10_000;
function tippe(handler: () => void): void {
  uhr += 1000;
  vi.stubGlobal('performance', { now: () => uhr + 5 });
  vi.stubGlobal('window', { event: { timeStamp: uhr } });
  handler();
}

describe('„Wer macht mit?“ on an iPad in a lesson (names only asked of the teacher’s device)', () => {
  beforeEach(() => {
    stempel = { current: { letzte: null } };
    zustaende = [];
  });
  afterEach(() => vi.unstubAllGlobals());

  it('one tap on „Los geht\'s“ with a typed name: the round shows when the name arrives', async () => {
    const seite = await zeige([]);
    // Teilnehmer.los(): the typed name first, then the page change.
    tippe(() => {
      (seite?.props['onNamen'] as (n: readonly string[]) => void)(['Ida']);
      (seite?.props['onLos'] as () => void)();
    });
    expect(await zeige([])).toBeDefined(); // on its way: the list is still empty
    expect(await zeige(['Ida'])).toBeUndefined();
  });

  it('regression: after a refused „Los geht\'s“ a name added with „Dazu“ keeps „Wer macht mit?“ open', async () => {
    const seite = await zeige([]);
    tippe(() => {
      (seite?.props['onNamen'] as (n: readonly string[]) => void)(['Ben']);
      (seite?.props['onLos'] as () => void)();
    });
    // Refused: the list stays empty and „Wer macht mit?“ shows with the reason.
    const abgelehnt = await zeige([]);
    expect(abgelehnt).toBeDefined();
    tippe(() => (abgelehnt?.props['onNamen'] as (n: readonly string[]) => void)(['Ben']));
    // Accepted: the children go on adding names.
    expect(await zeige(['Ben'])).toBeDefined();
  });
});
