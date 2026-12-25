import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A red refusal stayed after its cause was gone: „„mia“ ist schon dabei.“ beside a list without Mia, „Wer sagt das?
// Bitte eine Figur antippen.“ after a character was tapped or in „Erzählen“, where there is none to tap (regression).
// No jsdom here: the hooks are stubbed with a small state store and the handlers are called between renders.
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
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => ({ figuren: ['Rex'], eintraege: [{ art: 'beschreibung', von: 'Mia', text: 'It is a sunny day.' }] }),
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
  if (passt(k)) return k;
  return finde(k.props.children, passt);
}

const text = (k: unknown): string =>
  Array.isArray(k) ? k.map(text).join('') : typeof k === 'string' || typeof k === 'number' ? String(k) : k && typeof k === 'object' && 'props' in k ? text((k as Knoten).props.children) : '';
/** The red line without the no-break space that makes a repeat audible. */
const rot = (baum: unknown) => text(finde(baum, (k) => k.props['rolle'] === 'alert')?.props.children).replace(/\u00a0/g, '');
const knopf = (baum: unknown, name: string) => finde(baum, (k) => k.type === 'button' && (k.props['aria-label'] === name || text(k.props.children) === name));

/** A tap long after any step change (the step guard lets it through). */
let uhr = 10_000;
function tippe(handler: unknown): void {
  uhr += 1000;
  vi.stubGlobal('performance', { now: () => uhr + 5 });
  vi.stubGlobal('window', { event: { timeStamp: uhr } });
  (handler as (e: unknown) => void)({ preventDefault: () => undefined });
}
beforeEach(() => {
  stempel = { current: { letzte: null } };
  zustaende = [];
});
afterEach(() => vi.unstubAllGlobals());

describe('a refused name', () => {
  it('„… ist schon dabei.“ goes when a name is removed', async () => {
    const { Teilnehmer } = await import('../../src/ui/uebungen/Teilnehmer');
    let namen: readonly string[] = ['Mia', 'Tom'];
    const zeige = () => {
      platz = 0;
      Teilnehmer({ namen, onNamen: () => undefined, onLos: () => undefined } as unknown as Parameters<typeof Teilnehmer>[0]);
      platz = 0; // a state set while rendering: React renders once more
      return Teilnehmer({ namen, onNamen: (n: readonly string[]) => void (namen = n), onLos: () => undefined } as Parameters<typeof Teilnehmer>[0]);
    };
    const feld = finde(zeige(), (k) => k.type === 'input');
    (feld?.props['onChange'] as (e: unknown) => void)({ target: { value: 'mia' } });
    tippe(finde(zeige(), (k) => k.type === 'form')?.props['onSubmit']);
    expect(rot(zeige())).toBe('„mia“ ist schon dabei.');
    tippe(knopf(zeige(), 'Mia entfernen')?.props['onClick']);
    expect(namen).toEqual(['Tom']);
    expect(rot(zeige())).toBe('');
  });

  it('… and when the teacher\'s device takes that child away', async () => {
    const { Teilnehmer } = await import('../../src/ui/uebungen/Teilnehmer');
    let namen: readonly string[] = ['Mia', 'Tom'];
    const zeige = () => {
      platz = 0;
      Teilnehmer({ namen, onNamen: () => undefined, onLos: () => undefined } as unknown as Parameters<typeof Teilnehmer>[0]);
      platz = 0; // a state set while rendering: React renders once more
      return Teilnehmer({ namen, onNamen: () => undefined, onLos: () => undefined } as unknown as Parameters<typeof Teilnehmer>[0]);
    };
    (finde(zeige(), (k) => k.type === 'input')?.props['onChange'] as (e: unknown) => void)({ target: { value: 'mia' } });
    tippe(finde(zeige(), (k) => k.type === 'form')?.props['onSubmit']);
    namen = ['Mia', 'Tom']; // a new state of the lesson, the same children: the refusal still holds
    expect(rot(zeige())).toBe('„mia“ ist schon dabei.');
    namen = ['Tom'];
    expect(rot(zeige())).toBe('');
  });
});

describe('„Wer sagt das?“ in „Schreiben“', () => {
  const FRAGE = 'Wer sagt das? Bitte eine Figur antippen.';
  async function gefragt(eingabe: string) {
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
    zeige();
    const seite = zustaende.findIndex((z) => z !== null && typeof z === 'object' && 'phase' in z);
    zustaende[seite] = { phase: 'schreiben', loeschen: false };
    tippe(knopf(zeige(), '💬 Jemand sagt etwas')?.props['onClick']);
    (finde(zeige(), (k) => k.type === 'textarea')?.props['onChange'] as (e: unknown) => void)({ target: { value: eingabe } });
    const fertig = finde(zeige(), (k) => k.type === 'button' && text(k.props.children).startsWith('Fertig ✓'));
    tippe(fertig?.props['onClick']);
    return zeige;
  }

  it('goes when a character is tapped', async () => {
    const zeige = await gefragt('Woof!');
    expect(rot(zeige())).toBe(FRAGE);
    tippe(knopf(zeige(), '🐶 Rex')?.props['onClick']);
    expect(rot(zeige())).toBe('');
  });

  it('goes with „Erzählen“, stays with a second tap on „Jemand sagt etwas“', async () => {
    const zeige = await gefragt('Woof!');
    tippe(knopf(zeige(), '💬 Jemand sagt etwas')?.props['onClick']);
    expect(rot(zeige())).toBe(FRAGE);
    tippe(knopf(zeige(), '📝 Erzählen')?.props['onClick']);
    expect(rot(zeige())).toBe('');
  });

  it('every other refusal still holds after a tap on a character', async () => {
    const zeige = await gefragt('  ');
    tippe(knopf(zeige(), '🐶 Rex')?.props['onClick']);
    expect(rot(zeige())).toBe('Bitte zuerst etwas auf Englisch schreiben.');
  });
});
