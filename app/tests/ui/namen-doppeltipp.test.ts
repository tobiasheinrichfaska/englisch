import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { schrittVersuch } from '../../src/logic/navigation/entprellen';

// On „Wer macht mit?“ the next chip's ✕ moves under the finger after a removal: a double tap (or a held Enter) removed
// two names, and with the last one the stored story (io/namen.ts). A double tap on „Los geht's“ did not stamp the step
// guard, so its second tap could land on „Weiter“ of the round shown in its place and skip a card. No jsdom here: the
// hooks are stubbed, the components are rendered as functions and the handlers are called at chosen tap times; the
// browser check (pruefen.mjs) does the real taps.
// The stamp of the step guard, as UebungSeite shares it (StempelKontext).
let stempel = { current: { letzte: null as number | null } };
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => [typeof start === 'function' ? (start as () => unknown)() : start, vi.fn()],
    useRef: (start?: unknown) => (start && typeof start === 'object' && 'letzte' in start ? stempel : { current: start ?? null }),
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

/** Calls `handler` as a tap at `zeit` (ms, the clock of the step guard). */
function tippe(handler: unknown, zeit: number): void {
  vi.stubGlobal('performance', { now: () => zeit + 5 });
  vi.stubGlobal('window', { event: { timeStamp: zeit } });
  (handler as (() => void) | undefined)?.();
}

async function teilnehmer(namen: readonly string[], onNamen: (n: readonly string[]) => void): Promise<unknown> {
  const { Teilnehmer } = await import('../../src/ui/uebungen/Teilnehmer');
  return Teilnehmer({ uebung: 'Geschichten', namen, onNamen, onLos: () => undefined });
}

const entfernen = (name: string) => (k: Knoten) => k.type === 'button' && k.props['aria-label'] === `${name} entfernen`;

describe('double taps on „Wer macht mit?“', () => {
  beforeEach(() => {
    stempel = { current: { letzte: null } };
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a double tap on ✕ removes one name, not also the next one moving under the finger', async () => {
    let namen: readonly string[] = ['Tom', 'Ben'];
    const onNamen = vi.fn((n: readonly string[]) => {
      namen = n;
    });
    tippe(finde(await teilnehmer(namen, onNamen), entfernen('Tom'))?.props.onClick, 1000);
    expect(namen).toEqual(['Ben']);
    // The second tap hits Ben's ✕, now where Tom's was.
    tippe(finde(await teilnehmer(namen, onNamen), entfernen('Ben'))?.props.onClick, 1120);
    expect(onNamen).toHaveBeenCalledTimes(1);
    expect(namen).toEqual(['Ben']);
    // A separate tap later still removes.
    tippe(finde(await teilnehmer(namen, onNamen), entfernen('Ben'))?.props.onClick, 1700);
    expect(namen).toEqual([]);
  });

  it('drops a held Enter on ✕ (auto-repeat)', async () => {
    const wurzel = finde(await teilnehmer(['Tom', 'Ben'], () => undefined), (k) => k.props['aria-label'] === 'Wer macht mit?');
    const taste = wurzel?.props.onKeyDownCapture as ((e: unknown) => void) | undefined;
    expect(taste).toBeTypeOf('function');
    class Element {
      closest(): unknown {
        return this;
      }
    }
    vi.stubGlobal('Element', Element);
    const preventDefault = vi.fn();
    taste?.({ repeat: true, key: 'Enter', target: new Element(), preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    taste?.({ repeat: false, key: 'Enter', target: new Element(), preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('„Los geht\'s“ stamps the step guard: the second tap of a double tap does not move the round on', async () => {
    const { UebungSeite } = await import('../../src/ui/uebungen/UebungSeite');
    const uebung = { id: 'u', name: 'Geschichten', level: [{ art: 'geschichte', name: 'L1' }] } as never;
    // Without names the page shows „Wer macht mit?“.
    const seite = UebungSeite({ uebung, namen: [], onNamen: () => undefined });
    const teil = finde(seite, (k) => typeof k.props['onLos'] === 'function');
    expect(teil).toBeDefined();
    tippe(teil?.props['onLos'], 1000);
    // What „Weiter“ of the round asks (Runde: schrittFrei(true)) when the second tap lands on it.
    expect(schrittVersuch(stempel.current, true, 1120)).toBe(false);
    expect(schrittVersuch(stempel.current, true, 1700)).toBe(true);
  });
});
