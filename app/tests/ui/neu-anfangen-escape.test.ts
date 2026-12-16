import { describe, expect, it, vi } from 'vitest';

// With „Neu anfangen?“ open and focus on the „Level N“ button itself (inside the wrapper, outside the question's
// group), Escape did nothing: the group's own key handler did not see it and the document listener left it to the
// popup. No jsdom here: the hooks are stubbed and the wrapper's key handler is called directly.
const setzen = vi.fn();
const fokus = vi.fn();
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  let erster = true;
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
    useRef: () => ({ current: { focus: fokus } }),
    useEffect: () => undefined,
    useContext: () => ({ current: { letzte: null } }),
  };
});
vi.mock('../../src/ui/navigation/innereEbenen', () => ({ useInnereEbene: () => undefined }));

interface Knoten {
  type: unknown;
  props: { onKeyDown?: (e: unknown) => void; children?: unknown };
}

describe('„Neu anfangen?“: Escape on the Level button', () => {
  it('closes the open question and keeps focus on the button', async () => {
    const { NeuAnfangen } = await import('../../src/ui/uebungen/NeuAnfangen');
    const huelle = NeuAnfangen({ levelNr: 2, index: 1, onNeu: () => undefined }) as unknown as Knoten;
    expect(huelle.type).toBe('span');
    const halt = vi.fn();
    // The event bubbles from the button to the wrapper (the button has no handler of its own).
    huelle.props.onKeyDown?.({ key: 'Escape', target: { name: 'Level 3' }, stopPropagation: halt });
    expect(setzen).toHaveBeenCalledWith(null);
    expect(fokus).toHaveBeenCalled();
    expect(halt).toHaveBeenCalled();
  });
  it('other keys leave it open', async () => {
    setzen.mockClear();
    const { NeuAnfangen } = await import('../../src/ui/uebungen/NeuAnfangen');
    const huelle = NeuAnfangen({ levelNr: 2, index: 1, onNeu: () => undefined }) as unknown as Knoten;
    huelle.props.onKeyDown?.({ key: 'Tab', stopPropagation: () => undefined });
    expect(setzen).not.toHaveBeenCalled();
  });
});
