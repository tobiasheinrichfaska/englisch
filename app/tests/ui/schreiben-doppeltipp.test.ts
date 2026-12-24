import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A double tap on „↩ Letzten Teil zurücknehmen“ took back two parts of the stored story (the second one the previous
// child's line, lost for good), and a double tap on „Neue Geschichte“ landed its second tap on „Ja, Geschichte
// löschen“, which appears in its place, and deleted the whole story without a question. No jsdom here: the hooks are
// stubbed, the round is rendered as a function and the buttons' handlers are called directly at chosen tap times; the
// browser check (pruefen.mjs) does the real taps.
let seite: { phase: string; loeschen: boolean } = { phase: 'schreiben', loeschen: false };
// The stamp of the step guard, shared by the renders as UebungSeite shares it (StempelKontext).
let stempel = { current: { letzte: null as number | null } };
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (...args: unknown[]) => {
      const start = args[0];
      if (start && typeof start === 'object' && 'phase' in start) return [seite, vi.fn()];
      return [typeof start === 'function' ? (start as () => unknown)() : start, vi.fn()];
    },
    useRef: (start?: unknown) => ({ current: start ?? null }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useId: () => 'id',
    useContext: () => stempel,
  };
});
const gespeichert = vi.fn<(stand: { eintraege: unknown[] }) => boolean>(() => true);
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => ({
    figuren: ['Rex'],
    eintraege: [
      { art: 'beschreibung', von: 'Mia', text: 'One.' },
      { art: 'beschreibung', von: 'Ben', text: 'Two.' },
      { art: 'beschreibung', von: 'Mia', text: 'Three.' },
    ],
  }),
  geschichteSpeichern: (stand: { eintraege: unknown[] }) => gespeichert(stand),
  geschichteNurAufDerSeite: () => false,
}));

interface Knoten {
  type: unknown;
  props: { onClick?: () => void; children?: unknown };
}

function finde(knoten: unknown, text: string): Knoten | undefined {
  if (Array.isArray(knoten)) {
    for (const k of knoten) {
      const t = finde(k, text);
      if (t) return t;
    }
    return undefined;
  }
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return undefined;
  const k = knoten as Knoten;
  if (k.type === 'button' && k.props.children === text) return k;
  return finde(k.props.children, text);
}

async function zeichne(): Promise<unknown> {
  const { SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde');
  return SchreibRunde({
    level: { figuren: [{ name: 'Rex', bild: '🐶' }] } as never,
    levelNr: 0,
    levelNamen: [{ name: 'A' }, { name: 'B' }] as never,
    onLevel: () => undefined,
    namen: ['Mia', 'Ben'],
    onNamen: () => undefined,
  });
}

/** Presses a button as a tap at `zeit` (ms, the clock of the step guard). */
function tippe(knopf: Knoten | undefined, zeit: number): void {
  vi.stubGlobal('performance', { now: () => zeit + 5 });
  vi.stubGlobal('window', { event: { timeStamp: zeit } });
  knopf?.props.onClick?.();
}

describe('double taps on the destructive buttons of „Geschichten schreiben“', () => {
  beforeEach(() => {
    stempel = { current: { letzte: null } };
    gespeichert.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a double tap on „↩ Letzten Teil zurücknehmen“ takes back one part only', async () => {
    seite = { phase: 'schreiben', loeschen: false };
    const zurueck = finde(await zeichne(), '↩ Letzten Teil zurücknehmen');
    expect(zurueck).toBeDefined();
    tippe(zurueck, 1000);
    tippe(zurueck, 1120);
    expect(gespeichert).toHaveBeenCalledTimes(1);
    expect(gespeichert.mock.calls[0]?.[0].eintraege).toHaveLength(2);
    // A second, separate press still works.
    tippe(finde(await zeichne(), '↩ Letzten Teil zurücknehmen'), 1700);
    expect(gespeichert).toHaveBeenCalledTimes(2);
  });

  it('a double tap on „Neue Geschichte“ does not answer „Ja, Geschichte löschen“', async () => {
    seite = { phase: 'start', loeschen: false };
    tippe(finde(await zeichne(), 'Neue Geschichte'), 1000);
    seite = { phase: 'start', loeschen: true };
    const ja = finde(await zeichne(), 'Ja, Geschichte löschen');
    expect(ja).toBeDefined();
    tippe(ja, 1120);
    expect(gespeichert).not.toHaveBeenCalled();
    // A deliberate „Ja“ afterwards deletes.
    tippe(ja, 1700);
    expect(gespeichert).toHaveBeenCalledTimes(1);
    expect(gespeichert.mock.calls[0]?.[0].eintraege).toEqual([]);
  });
});
