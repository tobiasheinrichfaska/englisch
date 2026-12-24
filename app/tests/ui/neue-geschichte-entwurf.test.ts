import { afterEach, describe, expect, it, vi } from 'vitest';

// „Neue Geschichte“ → „Ja, Geschichte löschen“ emptied the story but kept the draft: the new story opened with the
// deleted story's half line, in „💬 Jemand sagt etwas“ mode with the old figure, and one „Fertig ✓“ saved it as its
// first part. No jsdom here: the hooks are stubbed, the start page is rendered once with the question open and the
// „Ja“ button's handler is called directly; the browser check (pruefen.mjs) does the real taps.
interface Zustand {
  start: unknown;
  ohneStart: boolean;
  setzen: ReturnType<typeof vi.fn>;
}
const zustaende: Zustand[] = [];
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (...args: unknown[]) => {
      const start = args[0];
      const setzen = vi.fn();
      zustaende.push({ start, ohneStart: args.length === 0, setzen });
      // The page state: the start page with „Neue Geschichte“ already asked.
      if (start && typeof start === 'object' && 'phase' in start) return [{ phase: 'start', loeschen: true }, setzen];
      // A draft from the deleted story: half a line of speech by Rex, the whole story shown.
      if (start === 'beschreibung') return ['rede', setzen];
      if (args.length === 0) return ['Rex', setzen];
      if (start === '') return ['Woof! I am', setzen];
      return [typeof start === 'function' ? (start as () => unknown)() : start, setzen];
    },
    useRef: (start?: unknown) => ({ current: start ?? null }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useId: () => 'id',
    // The step guard's stamp (ui/uebungen/entprellen.ts): a fresh one, nothing changed before.
    useContext: () => ({ current: { letzte: null } }),
  };
});
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => ({ figuren: ['Rex'], eintraege: [{ art: 'beschreibung', von: 'Mia', text: 'It is a sunny day.' }] }),
  geschichteSpeichern: () => true,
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

describe('„Ja, Geschichte löschen“ clears the draft', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('the new story starts with an empty field in „Erzählen“ mode, no figure and the story hidden', async () => {
    // „Ja“ asks the step guard, whose clock reads window.event.
    vi.stubGlobal('window', { event: undefined });
    const { SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde');
    const baum = SchreibRunde({
      level: { figuren: [{ name: 'Rex', bild: '🐶' }] } as never,
      levelNr: 0,
      levelNamen: [{ name: 'A' }, { name: 'B' }] as never,
      onLevel: () => undefined,
      namen: ['Mia', 'Ben'],
      onNamen: () => undefined,
    });
    const ja = finde(baum, 'Ja, Geschichte löschen');
    expect(ja).toBeDefined();
    ja?.props.onClick?.();
    const zustand = (passt: (z: Zustand) => boolean) => zustaende.find(passt)?.setzen;
    expect(zustand((z) => z.start === '')).toHaveBeenCalledWith('');
    expect(zustand((z) => z.start === 'beschreibung')).toHaveBeenCalledWith('beschreibung');
    expect(zustand((z) => z.ohneStart)).toHaveBeenCalledWith(undefined);
    // alleZeigen is the first false state after the text.
    const textNr = zustaende.findIndex((z) => z.start === '');
    expect(zustaende.slice(textNr + 1).find((z) => z.start === false)?.setzen).toHaveBeenCalledWith(false);
  });
});
