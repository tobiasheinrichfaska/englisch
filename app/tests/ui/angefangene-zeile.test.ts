import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// „Geschichte beenden“ with a typed line not yet taken in with „Fertig ✓“ showed the story without that line and said
// nothing about it (regression). No jsdom here: the hooks are stubbed with a small state store and the handlers are
// called between renders; the browser check (pruefen.mjs) does the real taps.
let zustaende: unknown[] = [];
let platz = 0;
let eintraege: unknown[] = [];
const stempel = { current: { letzte: null as number | null } };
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
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => ({ figuren: ['Rex'], eintraege }),
  geschichteSpeichern: () => true,
  geschichteNurAufDerSeite: () => false,
}));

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
  vi.stubGlobal('window', { event: { timeStamp: uhr } });
  const knopf = finde(baum, (k) => k.type === 'button' && text(k.props.children) === name);
  expect(knopf, name).toBeDefined();
  (knopf?.props['onClick'] as () => void)();
}

async function schreibseite(eingabe: string) {
  const { SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde');
  const zeige = () => {
    platz = 0;
    return SchreibRunde({
      level: { figuren: [{ name: 'Rex', bild: '🐶' }] } as never,
      levelNr: 0,
      levelNamen: [{ name: 'A' }] as never,
      onLevel: () => undefined,
      namen: ['Mia', 'Ben'],
      onNamen: () => undefined,
    });
  };
  tippe(zeige(), eintraege.length > 0 ? 'Weiterschreiben ▶' : 'Los ▶');
  const feld = finde(zeige(), (k) => k.type === 'textarea');
  (feld?.props['onChange'] as (e: unknown) => void)({ target: { value: eingabe } });
  return zeige;
}

const FEHLT = 'Die angefangene Zeile fehlt hier noch.';

describe('„Geschichte beenden“ with a line not taken in', () => {
  beforeEach(() => {
    stempel.current = { letzte: null };
    zustaende = [];
    eintraege = [{ art: 'beschreibung', von: 'Mia', text: 'It is a sunny day.' }];
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the end page says that the line is missing, and „Weiterschreiben ▶“ has it again', async () => {
    const zeige = await schreibseite('The dog is');
    tippe(zeige(), 'Geschichte beenden');
    expect(text(zeige())).toContain('Unsere Geschichte 🎉');
    expect(text(zeige())).toContain(`${FEHLT} „Weiterschreiben ▶“ bringt dich zu ihr zurück.`);
    tippe(zeige(), 'Weiterschreiben ▶');
    expect(finde(zeige(), (k) => k.type === 'textarea')?.props['value']).toBe('The dog is');
  });

  it('names the button the page shows when the story has no part yet', async () => {
    eintraege = [];
    const zeige = await schreibseite('The dog is');
    tippe(zeige(), 'Geschichte beenden');
    expect(text(zeige())).toContain(`${FEHLT} „Los ▶“ bringt dich zu ihr zurück.`);
  });

  it('says nothing for an empty or blank field', async () => {
    const zeige = await schreibseite('  ');
    tippe(zeige(), 'Geschichte beenden');
    expect(text(zeige())).not.toContain(FEHLT);
  });
});
