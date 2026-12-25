import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Two tabs of the app on one iPad (every link the camera app scans opens a new one) share one stored story. This page
// read it once and wrote its whole copy back: the next „Fertig ✓“ deleted the other tab's lines, or brought a deleted
// story back. No jsdom here: the hooks are stubbed with a small state store, and the „other tab“ writes between the
// render and the tap; the browser check (pruefen.mjs) uses two real pages.
let zustaende: unknown[] = [];
let platz = 0;
const stempel = { current: { letzte: null as number | null } };
const m = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => m.get(k) ?? null,
  setItem: (k: string, v: string) => void m.set(k, v),
  removeItem: (k: string) => void m.delete(k),
};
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
  return passt(k) ? k : finde(k.props.children, passt);
}

const text = (k: unknown): string =>
  Array.isArray(k) ? k.map(text).join('') : typeof k === 'string' || typeof k === 'number' ? String(k) : k && typeof k === 'object' && 'props' in k ? text((k as Knoten).props.children) : '';

/** A tap long after any step change (the step guard lets it through). */
let uhr = 10_000;
function tippe(baum: unknown, name: string): void {
  uhr += 1000;
  vi.stubGlobal('performance', { now: () => uhr + 5 });
  vi.stubGlobal('window', { event: { timeStamp: uhr }, localStorage });
  const knopf = finde(baum, (k) => k.type === 'button' && text(k.props.children) === name);
  expect(knopf, name).toBeDefined();
  (knopf?.props['onClick'] as () => void)();
}

const S = 'englisch-geschichte';
const zeile = (text: string, von = 'Mia') => ({ art: 'beschreibung', text, von });
const speichere = (texte: string[], figuren: string[] = ['Rex']) => m.set(S, JSON.stringify({ figuren, eintraege: texte.map((t) => zeile(t)) }));
const gespeichert = () => {
  const s = JSON.parse(m.get(S) ?? '{"figuren":[],"eintraege":[]}') as { figuren: string[]; eintraege: { text: string }[] };
  return { figuren: s.figuren, texte: s.eintraege.map((e) => e.text) };
};

describe('„Geschichten schreiben“ in two tabs', () => {
  beforeEach(() => {
    stempel.current = { letzte: null };
    zustaende = [];
    m.clear();
    speichere(['One.', 'Two.']);
    vi.stubGlobal('window', { localStorage });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function oeffne() {
    const { SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde');
    const zeige = () => {
      platz = 0;
      return SchreibRunde({
        level: { figuren: [{ name: 'Rex', bild: '🐶' }, { name: 'Bobo', bild: '🐵' }] } as never,
        levelNr: 0,
        levelNamen: [{ name: 'A' }] as never,
        onLevel: () => undefined,
        namen: ['Mia'],
        onNamen: () => undefined,
      });
    };
    zeige();
    return zeige;
  }
  const schreibe = (zeige: () => unknown, eingabe: string) => {
    const feld = finde(zeige(), (k) => k.type === 'textarea');
    (feld?.props['onChange'] as (e: unknown) => void)({ target: { value: eingabe } });
  };
  const FERTIG = 'Fertig ✓ – weiter: Mia ▶';

  it('„Fertig ✓“ adds to the lines the other tab wrote', async () => {
    const zeige = await oeffne();
    tippe(zeige(), 'Weiterschreiben ▶');
    speichere(['One.', 'Two.', 'Three, other tab.']);
    schreibe(zeige, 'Four.');
    tippe(zeige(), FERTIG);
    expect(gespeichert().texte).toEqual(['One.', 'Two.', 'Three, other tab.', 'Four.']);
  });

  it('a story deleted in the other tab does not come back', async () => {
    const zeige = await oeffne();
    tippe(zeige(), 'Weiterschreiben ▶');
    m.delete(S);
    schreibe(zeige, 'New.');
    tippe(zeige(), FERTIG);
    expect(gespeichert().texte).toEqual(['New.']);
  });

  it('„Letzten Teil zurücknehmen“ takes the line shown, never one of the other tab not seen yet', async () => {
    const zeige = await oeffne();
    tippe(zeige(), 'Weiterschreiben ▶');
    speichere(['One.', 'Two.', 'Three, other tab.']);
    tippe(zeige(), '↩ Letzten Teil zurücknehmen');
    expect(gespeichert().texte).toEqual(['One.', 'Two.', 'Three, other tab.']);
    expect(text(finde(zeige(), (k) => k.type === 'button' && text(k.props.children).startsWith('↩')))).not.toBe('');
    tippe(zeige(), '↩ Letzten Teil zurücknehmen'); // shown now: a second, deliberate press takes it
    expect(gespeichert().texte).toEqual(['One.', 'Two.']);
  });

  it('a character chosen here keeps the other tab\'s lines and characters', async () => {
    const zeige = await oeffne();
    const vorher = zeige();
    speichere(['One.', 'Two.', 'Three, other tab.'], []);
    const bobo = finde(vorher, (k) => k.type === 'button' && text(k.props.children).endsWith('Bobo'));
    (bobo?.props['onClick'] as () => void)();
    expect(gespeichert()).toEqual({ figuren: ['Bobo'], texte: ['One.', 'Two.', 'Three, other tab.'] });
  });
});
