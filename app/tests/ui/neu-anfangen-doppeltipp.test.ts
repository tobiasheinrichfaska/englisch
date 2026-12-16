import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { schrittErlaubt } from '../../src/logic/navigation/entprellen';

// A double tap on „Nein, weiter“ closed „Neu anfangen?“ with the first tap and pressed what lay under it with the
// second: a number choice in Zahlen und Preise Level 5 („Richtig!“ without a child answering), a coin on the tray in
// Levels 1, 2 and 4. „Nein, weiter“ did not stamp the step guard, so neither the click filter (`useKlickSperre`) nor the
// coins' `gleichNachSchritt` knew a change had just happened. A single tap next to the open question closed it and
// pressed the target as well. No jsdom here: the hooks are stubbed, the component is rendered as a function and the
// handlers are called at chosen tap times; the browser check (pruefen.mjs) does the real taps.
let stempel = { current: { letzte: null as number | null } };
const setzen = vi.fn();
let erster = true;
let effekte: (() => unknown)[] = [];
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    // The first useState is `offenBei`: open for step 1.
    useState: <T,>(start: T) => {
      if (erster) {
        erster = false;
        return [1 as T, setzen];
      }
      return [start, () => undefined];
    },
    // Every ref: a node outside of which every tap lies.
    useRef: () => ({ current: { focus: () => undefined, contains: () => false, closest: () => null } }),
    useEffect: (f: () => unknown) => {
      effekte.push(f);
    },
    useContext: () => stempel,
  };
});
vi.mock('../../src/ui/navigation/innereEbenen', () => ({ useInnereEbene: () => undefined }));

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

async function rendere(): Promise<Knoten> {
  const { NeuAnfangen } = await import('../../src/ui/uebungen/NeuAnfangen');
  return NeuAnfangen({ levelNr: 4, index: 1, onNeu: () => undefined }) as unknown as Knoten;
}

describe('„Neu anfangen?“: taps that close it press nothing under it', () => {
  beforeEach(() => {
    stempel = { current: { letzte: 0 } };
    setzen.mockClear();
    erster = true;
    effekte = [];
  });
  afterEach(() => vi.unstubAllGlobals());

  it('„Nein, weiter“ stamps the step guard, so the second tap of a double tap is dropped', async () => {
    const nein = finde(await rendere(), (k) => k.type === 'button' && k.props.children === 'Nein, weiter');
    expect(nein).toBeDefined();
    tippe(nein?.props['onClick'] as () => void, 1000);
    expect(setzen).toHaveBeenCalledWith(null);
    // The second tap 150 ms later is refused by the click filter and the coins' guard.
    expect(schrittErlaubt(stempel.current.letzte, 1150)).toBe(false);
  });

  it('a tap next to the open question closes it and stamps the step guard', async () => {
    const lauscher: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal('document', {
      addEventListener: (art: string, f: (e: unknown) => void) => {
        lauscher[art] = f;
      },
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
    await rendere();
    for (const f of effekte) f();
    expect(lauscher['pointerdown']).toBeDefined();
    tippe(() => lauscher['pointerdown']?.({ target: {} }), 2000);
    expect(setzen).toHaveBeenCalledWith(null);
    // Its own click (same tap) is dropped too.
    expect(schrittErlaubt(stempel.current.letzte, 2080)).toBe(false);
  });
});
