import { describe, expect, it, vi } from 'vitest';
import { OBEN, gliederung } from '../../src/logic/navigation/ring';
import { BAUM } from '../logic/navigation/beispielBaum';

// A screen reader's or voice control's press on a wheel button opened the exercise at the window's top left corner, or
// nothing: Chromium sends pointerdown and pointerup to the button's <g> at (0, 0) (a group has no layout box) and then a
// click with `detail` 1. The wheel looked for a piece at (0, 0), and the button took only clicks with `detail` 0. No jsdom
// here: the hooks are stubbed and the handlers are called in the browser's order (bubbling: the button, then the SVG).
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: (start?: unknown) => ({ current: start ?? null }),
}));
const { useGriff } = await import('../../src/ui/navigation/lage');
const { Ring } = await import('../../src/ui/navigation/Ring');

interface Knoten { type: unknown; props: Record<string, unknown> & { children?: unknown } }
function finde(k: unknown, passt: (k: Knoten) => boolean): Knoten | undefined {
  if (Array.isArray(k)) {
    for (const x of k) {
      const t = finde(x, passt);
      if (t) return t;
    }
    return undefined;
  }
  if (!k || typeof k !== 'object' || !('props' in k)) return undefined;
  return passt(k as Knoten) ? (k as Knoten) : finde((k as Knoten).props.children, passt);
}

function rad() {
  const rufe: string[] = [];
  const gl = gliederung(BAUM);
  const lage = { t: 0, jetzt: { current: 0 }, setT: vi.fn(), anhalten: vi.fn(), gleiten: vi.fn(), auslaufen: vi.fn(), bewegt: () => false };
  const griff = useGriff(gl, lage, () => ({ cx: 100, cy: 100, lage: OBEN, einrasten: (t) => t, tippen: () => rufe.push('tippen') }), false);
  const ring = Ring({
    stuecke: [{ id: 'a', knoten: BAUM, keil: { mitte: 0, breite: 1 }, farbe: '#000', waehlen: () => rufe.push('waehlen') }],
    cx: 100, cy: 100, innen: 40, aussen: 90, schriftGrund: 15, f: { grund: '#fff', text: '#000' } as never,
  });
  const klick = finde(ring, (k) => k.props.role === 'button')?.props.onClick as (e: unknown) => void;
  const svg = { getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: vi.fn() };
  const druck = (ziel: string, x: number, y: number, detail: number, zeiger = true) => {
    const e = (timeStamp: number) => ({ target: { nodeName: ziel }, currentTarget: svg, clientX: x, clientY: y, pointerId: 1, timeStamp }) as never;
    if (zeiger) {
      griff.onPointerDown(e(1000));
      griff.onPointerUp(e(1000));
    }
    klick({ target: { nodeName: ziel }, detail });
  };
  return { rufe, druck, lage };
}

describe('wheel buttons pressed by assistive technology', () => {
  it('Chromium: pointer events on the group at (0, 0) and a click with detail 1 open this button, once', () => {
    const { rufe, druck, lage } = rad();
    druck('g', 0, 0, 1);
    expect(rufe).toEqual(['waehlen']);
    expect(lage.anhalten).not.toHaveBeenCalled();
  });

  it('a press on the name inside the button does the same', () => {
    const { rufe, druck } = rad();
    druck('text', 0, 0, 1);
    expect(rufe).toEqual(['waehlen']);
  });

  it('a click without pointer events opens it: Enter, Safari (detail 0), and detail 1 aimed at the group', () => {
    for (const [ziel, detail] of [['g', 0], ['path', 0], ['g', 1]] as const) {
      const { rufe, druck } = rad();
      druck(ziel, 100, 40, detail, false);
      expect(rufe, `${ziel} ${detail}`).toEqual(['waehlen']);
    }
  });

  it('a real tap hits the drawn shape and acts once, through the wheel', () => {
    const { rufe, druck } = rad();
    druck('path', 100, 40, 1);
    expect(rufe).toEqual(['tippen']);
  });
});
