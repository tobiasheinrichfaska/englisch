import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Uebung } from '../../src/logic/uebungen/typen';

// After „Namen ändern“ and „Los geht's“ (at the bottom of a scrolled names page) the card kept that scroll position: its
// picture and word were out of sight (regression). The round stays mounted, so its own jump to the top (a new step) does
// not run. No jsdom here: a small stand-in keeps state, refs and effect dependencies between the renders.
const h = vi.hoisted(() => ({ zellen: [] as unknown[], stelle: 0, effekte: [] as (() => unknown)[] }));
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  const zelle = <T,>(neu: () => T): { wert: T } => (h.zellen[h.stelle++] ??= { wert: neu() }) as { wert: T };
  return {
    ...echt,
    useState: (start: unknown) => {
      const z = zelle(() => (typeof start === 'function' ? (start as () => unknown)() : start));
      return [z.wert, (neu: unknown) => void (z.wert = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(z.wert) : neu)];
    },
    useRef: (start?: unknown) => zelle(() => ({ current: start ?? null })).wert,
    useEffect: (tu: () => unknown, abhaengig?: readonly unknown[]) => {
      const z = zelle<readonly unknown[] | undefined>(() => undefined);
      if (!z.wert || !abhaengig || abhaengig.some((a, i) => !Object.is(a, z.wert?.[i]))) h.effekte.push(tu);
      z.wert = abhaengig;
    },
    useContext: () => ({ current: { letzte: null } }),
  };
});
vi.mock('../../src/io/level', () => ({ levelLaden: () => 0, levelSpeichern: () => true }));
vi.mock('../../src/io/vorlesen', () => ({ anhalten: () => undefined, ortSetzen: () => undefined }));

interface Knoten {
  props: Record<string, unknown> & { children?: unknown };
}
const knoten = (k: unknown): Knoten[] =>
  Array.isArray(k) ? k.flatMap(knoten) : k && typeof k === 'object' && 'props' in k ? [k as Knoten, ...knoten((k as Knoten).props.children)] : [];

describe('the names page and the round begin at the top', () => {
  beforeEach(() => {
    h.zellen = [];
    vi.stubGlobal('document', { activeElement: {}, body: {} });
    vi.stubGlobal('window', { event: undefined });
  });
  it('after „Namen ändern“ and after „Los geht\'s“, not at a change of the names', async () => {
    const { UebungSeite } = await import('../../src/ui/uebungen/UebungSeite');
    const uebung = { id: 'x', name: 'X', level: [{ art: 'karten', name: 'A', karten: [] }] } as unknown as Uebung;
    const behaelter = { scrollTop: 0 };
    let namen: readonly string[] = ['Mia', 'Tom'];
    const zeichne = () => {
      h.stelle = 0;
      h.effekte = [];
      const baum = knoten(UebungSeite({ uebung, namen, onNamen: (neu) => void (namen = neu) }));
      for (const k of baum) if (k.props.ref) (k.props.ref as { current: unknown }).current = { closest: () => behaelter, focus: () => undefined };
      for (const e of h.effekte) e();
      const mit = (name: string) => baum.map((k) => k.props).find((p) => typeof p[name] === 'function');
      return { names: mit('onLos'), runde: mit('onNeu') };
    };
    const runde = zeichne().runde;
    behaelter.scrollTop = 40;
    (runde?.onNamen as () => void)();
    const seite = zeichne().names;
    expect(behaelter.scrollTop).toBe(0);
    behaelter.scrollTop = 323;
    (seite?.onNamen as (n: readonly string[]) => void)(['Mia', 'Tom', 'Lea']);
    expect(zeichne().names).toBeDefined();
    expect(behaelter.scrollTop).toBe(323);
    (seite?.onLos as () => void)();
    expect(zeichne().names).toBeUndefined();
    expect(behaelter.scrollTop).toBe(0);
  });
});
