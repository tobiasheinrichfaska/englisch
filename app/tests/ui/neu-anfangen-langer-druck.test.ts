import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KLICK_NACH_ANHEBEN_MS } from '../../src/ui/uebungen/entprellen';

// A press next to the open „Neu anfangen?“ held 350 ms or longer closed it and pressed the target as well (the
// breadcrumb left the exercise, „Namen ändern“ opened, a tray coin went back, „Leeren“ emptied the tray): the
// pointerdown that closes it only stamped the step guard, and the click comes at the lift, after the guard. The click
// of that pointer is now swallowed, decided by the gesture. No jsdom here: the hooks are stubbed, the component is
// rendered as a function, and the document is a plain EventTarget the events are dispatched on.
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
    useContext: () => ({ current: { letzte: null } }),
  };
});
vi.mock('../../src/ui/navigation/innereEbenen', () => ({ useInnereEbene: () => undefined }));

/**
 * The document: listeners by type, called in order (Node's EventTarget does not remove a listener added with the
 * boolean capture flag). The swallow listens in the capture phase; `stopPropagation` there means the button never sees
 * the click.
 */
class Dokument {
  lauscher = new Map<string, ((e: Event) => void)[]>();
  addEventListener(art: string, f: (e: Event) => void) {
    this.lauscher.set(art, [...(this.lauscher.get(art) ?? []), f]);
  }
  removeEventListener(art: string, f: (e: Event) => void) {
    this.lauscher.set(art, (this.lauscher.get(art) ?? []).filter((g) => g !== f));
  }
  dispatchEvent(e: Event) {
    for (const f of [...(this.lauscher.get(e.type) ?? [])]) f(e);
  }
}
let dokument: Dokument;

function ereignis(art: string, felder: Record<string, unknown> = {}): Event {
  const e = new Event(art, { cancelable: true });
  for (const [k, v] of Object.entries(felder)) Object.defineProperty(e, k, { value: v });
  return e;
}

/** Dispatches a click the way the page would; true when it got through (not swallowed). */
function klick(detail: number): boolean {
  let gestoppt = false;
  const e = ereignis('click', { detail, stopPropagation: () => (gestoppt = true) });
  dokument.dispatchEvent(e);
  return !e.defaultPrevented && !gestoppt;
}

/** Opens the question and presses next to it with pointer 7. */
async function drueckeDaneben(): Promise<void> {
  const { NeuAnfangen } = await import('../../src/ui/uebungen/NeuAnfangen');
  NeuAnfangen({ levelNr: 4, index: 1, onNeu: () => undefined });
  const aufraeumen = effekte.map((f) => f());
  dokument.dispatchEvent(ereignis('pointerdown', { pointerId: 7, target: {} }));
  expect(setzen).toHaveBeenCalledWith(null);
  // The question is closed: its effects end (React's re-render with `offen` false).
  for (const a of aufraeumen) if (typeof a === 'function') a();
}

describe('„Neu anfangen?“: a press next to it held past the step guard', () => {
  beforeEach(() => {
    erster = true;
    effekte = [];
    setzen.mockClear();
    dokument = new Dokument();
    vi.stubGlobal('document', dokument);
    vi.stubGlobal('window', {});
    vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('presses nothing: the click at the lift, 500 ms later, is swallowed', async () => {
    await drueckeDaneben();
    vi.advanceTimersByTime(500);
    dokument.dispatchEvent(ereignis('pointerup', { pointerId: 7 }));
    expect(klick(1)).toBe(false);
    // Only that one click: the next tap works.
    dokument.dispatchEvent(ereignis('pointerdown', { pointerId: 7 }));
    expect(klick(1)).toBe(true);
  });

  it('an activation without a pointer (VoiceOver, detail 0) still passes', async () => {
    await drueckeDaneben();
    expect(klick(0)).toBe(true);
  });

  it('a scroll that began next to it (pointer cancelled) leaves no swallow behind', async () => {
    await drueckeDaneben();
    dokument.dispatchEvent(ereignis('pointercancel', { pointerId: 7 }));
    expect(klick(1)).toBe(true);
  });

  it('a lift without a click leaves no swallow behind', async () => {
    await drueckeDaneben();
    dokument.dispatchEvent(ereignis('pointerup', { pointerId: 7 }));
    vi.advanceTimersByTime(KLICK_NACH_ANHEBEN_MS);
    expect(klick(1)).toBe(true);
  });

  it('a new press ends it', async () => {
    await drueckeDaneben();
    dokument.dispatchEvent(ereignis('pointerdown', { pointerId: 8 }));
    expect(klick(1)).toBe(true);
  });
});
