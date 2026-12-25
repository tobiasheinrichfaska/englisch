import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The last name takes the story along (io/namen.ts). A child that corrected a typo in the only name lost the story without a
// word (R103-U1): the ✕ asks first, like „Neue Geschichte“. No jsdom here: the hooks are stubbed with a small state store.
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
      return [zustaende[i], (neu: unknown) => (zustaende[i] = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(zustaende[i]) : neu)];
    },
    useRef: (start?: unknown) => ({ current: start ?? null }),
    useEffect: () => undefined,
    useId: () => 'id',
    useContext: () => stempel,
  };
});
let schreiber: readonly string[] = [];
const vergessen = vi.fn(() => {
  schreiber = [];
  return true;
});
vi.mock('../../src/io/geschichte', () => ({ geschichteSchreiber: () => schreiber, geschichteVergessen: () => vergessen() }));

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

let namen: readonly string[] = [];
async function knopf(name: string) {
  const { Teilnehmer } = await import('../../src/ui/uebungen/Teilnehmer');
  const zeichnen = () => {
    platz = 0;
    return Teilnehmer({ uebung: 'Schreiben', namen, onNamen: (n) => void (namen = n), onLos: () => undefined });
  };
  zeichnen(); // a changed list is taken in while rendering
  return finde(zeichnen(), (k) => k.type === 'button' && (k.props['aria-label'] === name || k.props.children === name));
}
async function tippe(name: string, zeit: number) {
  const k = await knopf(name);
  expect(k, name).toBeDefined();
  vi.stubGlobal('performance', { now: () => zeit + 5 });
  vi.stubGlobal('window', { event: { timeStamp: zeit } });
  (k?.props['onClick'] as () => void)();
}
const JA = 'Ja, Geschichte löschen';

describe('✕ on the last name while a story is kept (R103-U1)', () => {
  beforeEach(() => {
    stempel = { current: { letzte: null } };
    zustaende = [];
    schreiber = ['Mai'];
    vergessen.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks first; „Nein“ keeps the name and the story', async () => {
    namen = ['Mai'];
    await tippe('Mai entfernen', 1000);
    expect(namen).toEqual(['Mai']);
    await tippe('Nein', 2000);
    expect(await knopf(JA)).toBeUndefined();
    expect(namen).toEqual(['Mai']);
    expect(vergessen).not.toHaveBeenCalled();
  });

  it('„Ja“ removes both, but not as the second tap of a double tap on the ✕', async () => {
    namen = ['Mai'];
    await tippe('Mai entfernen', 1000);
    await tippe(JA, 1120);
    expect(namen).toEqual(['Mai']);
    await tippe(JA, 2000);
    expect(namen).toEqual([]);
    expect(vergessen).toHaveBeenCalledTimes(1);
    expect(await knopf(JA)).toBeUndefined();
  });

  it('asks nothing while another name stays (the way to correct a name) or without a story', async () => {
    namen = ['Mai', 'Mia'];
    await tippe('Mai entfernen', 1000);
    expect(namen).toEqual(['Mia']);
    schreiber = [];
    await tippe('Mia entfernen', 2000);
    expect(namen).toEqual([]);
    expect(vergessen).not.toHaveBeenCalled();
  });

  it('the question goes when the list changes meanwhile (the teacher seats another child)', async () => {
    namen = ['Mai'];
    await tippe('Mai entfernen', 1000);
    expect(await knopf(JA)).toBeDefined();
    namen = ['Mai', 'Tom'];
    expect(await knopf(JA)).toBeUndefined();
  });
});
