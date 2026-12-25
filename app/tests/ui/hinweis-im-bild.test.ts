import { beforeEach, describe, expect, it, vi } from 'vitest';

// A clip that failed said so below a long card, a refused name above the list: out of sight, the child saw nothing
// (regression). Every new message comes into sight, but only as the answer to the last press on the same block. No jsdom
// here: a small stand-in keeps refs and effect dependencies between the renders.
const h = vi.hoisted(() => ({ zellen: [] as unknown[], stelle: 0, effekte: [] as (() => unknown)[] }));
vi.mock('react', async (original) => {
  const zelle = <T,>(neu: () => T): { wert: T } => (h.zellen[h.stelle++] ??= { wert: neu() }) as { wert: T };
  return {
    ...(await original<typeof import('react')>()),
    useRef: (start?: unknown) => zelle(() => ({ current: start ?? null })).wert,
    useEffect: (tu: () => unknown, abhaengig: readonly unknown[]) => {
      const z = zelle<readonly unknown[] | undefined>(() => undefined);
      if (!z.wert || abhaengig.some((a, i) => !Object.is(a, z.wert?.[i]))) h.effekte.push(tu);
      z.wert = abhaengig;
    },
  };
});
const { druckMerken, useInSicht } = await import('../../src/ui/inSicht');

const imBlock = {} as EventTarget;
const woanders = {} as EventTarget;
const gerollt = vi.fn();
const zeichne = (nr: number, da: boolean) => {
  h.stelle = 0;
  h.effekte = [];
  const ref = useInSicht(nr, da) as { current: unknown };
  ref.current = { parentElement: { contains: (e: unknown) => e === imBlock }, scrollIntoView: gerollt };
  for (const e of h.effekte) e();
};
const ereignis = (type: string, target: EventTarget, isPrimary?: boolean) =>
  druckMerken({ type, target, ...(isPrimary === undefined ? {} : { isPrimary }) });
const tippe = (ziel: EventTarget) => {
  for (const art of ['pointerdown', 'pointerup', 'click']) ereignis(art, ziel);
};

describe('a new message comes into sight', () => {
  beforeEach(() => {
    h.zellen = [];
    gerollt.mockClear();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    tippe(imBlock);
  });
  it('once per message, again for the same words, not when it goes or is there at the mount', () => {
    zeichne(3, true);
    zeichne(3, false);
    zeichne(3, true);
    expect(gerollt).not.toHaveBeenCalled();
    zeichne(4, true);
    zeichne(4, true);
    expect(gerollt).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'auto' });
    zeichne(4, false);
    expect(gerollt).toHaveBeenCalledTimes(1);
    zeichne(5, true);
    expect(gerollt).toHaveBeenCalledTimes(2);
  });
  it.each<[string, () => void]>([
    ['the last press was elsewhere (the teacher works on below the card)', () => tippe(woanders)],
    ['a finger is down (a coin is dragged), also when a second one is lifted', () => { ereignis('pointerdown', imBlock, true); ereignis('pointerup', imBlock, false); }],
    ['the person scrolls by finger', () => { ereignis('pointerdown', imBlock); ereignis('pointercancel', imBlock); }],
    ['the person scrolls with the wheel', () => ereignis('wheel', imBlock)],
  ])('not when %s', (_, tu) => {
    zeichne(0, false);
    tu();
    zeichne(1, true);
    ereignis('pointerup', imBlock);
    expect(gerollt).not.toHaveBeenCalled();
    tippe(imBlock);
    zeichne(1, true);
    expect(gerollt).not.toHaveBeenCalled();
  });
});
