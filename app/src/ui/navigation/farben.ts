import { useEffect, useState } from 'react';
import { bereichVon, wegZu, type Knoten } from '../../logic/navigation/baum';

// Light or dark follows the phone.
function useMedia(query: string): boolean {
  const [treffer, setTreffer] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const liste = window.matchMedia?.(query);
    if (!liste) return;
    const wechsel = (event: MediaQueryListEvent) => setTreffer(event.matches);
    liste.addEventListener('change', wechsel);
    return () => liste.removeEventListener('change', wechsel);
  }, [query]);
  return treffer;
}

export const useDunkel = () => useMedia('(prefers-color-scheme: dark)');
export const useWenigBewegung = () => useMedia('(prefers-reduced-motion: reduce)');

/**
 * One colour per area (nine), in the order of the tree — neighbours on the wheel differ. White piece labels stand on
 * them at `DURCHSICHT` over the page background: every colour keeps 4.5:1 there (WCAG AA), light and dark.
 */
export const BEREICHE = [
  '#af3818',
  '#225bb9',
  '#6e47b5',
  '#166d2f',
  '#9b4708',
  '#0c6780',
  '#a21caf',
  '#41680d',
  '#4338ca',
] as const;

/** Fill opacity of the wheel pieces; the label contrast is pinned for exactly this value. */
export const DURCHSICHT = 0.84;

export function bereichsfarbe(index: number): string {
  return BEREICHE[((index % BEREICHE.length) + BEREICHE.length) % BEREICHE.length] ?? BEREICHE[0];
}

/** Fields below an area: the area's colour, a little darker for each further field. */
export function feldfarbe(farbe: string, index: number): string {
  const anteil = [100, 84, 70][index % 3] ?? 100;
  if (anteil === 100) return farbe;
  // Computed, not `color-mix()`: Safari below 16.2 would drop the whole declaration and show no colour.
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(farbe);
  if (!hex) return farbe;
  const kanal = (h: string | undefined) => Math.round((parseInt(h ?? '0', 16) * anteil) / 100).toString(16).padStart(2, '0');
  return `#${kanal(hex[1])}${kanal(hex[2])}${kanal(hex[3])}`;
}

export interface Flaechen {
  readonly grund: string;
  readonly linie: string;
  readonly leer: string;
  readonly zurueck: string;
  readonly text: string;
  readonly leise: string;
}

export function flaechen(dunkel: boolean): Flaechen {
  return dunkel
    ? {
        grund: '#0d1117',
        linie: '#0d1117',
        leer: '#161b22',
        zurueck: '#30363d',
        text: '#e6edf3',
        leise: '#9da7b3',
      }
    : {
        grund: '#f6f8fa',
        linie: '#f6f8fa',
        leer: '#e9edf1',
        zurueck: '#d5dbe1',
        text: '#1d232a',
        leise: '#5b6672',
      };
}

/** Colour of a node: its area's colour, fields below the start a little darker each. */
export function farbeIn(baum: Knoten, knoten: Knoten): string {
  const bereich = bereichVon(baum, knoten.id);
  const basis = bereichsfarbe((baum.kinder ?? []).indexOf(bereich));
  if (bereich === knoten || bereich === baum) return basis;
  const eltern = wegZu(baum, knoten.id).at(-2);
  return feldfarbe(basis, (eltern?.kinder ?? []).indexOf(knoten));
}

/**
 * Fields are shapes, not boxes: Safari's tap highlight and the focus ring both draw the element's box — a rectangle
 * around a wheel piece. Both off; a field reached by keyboard shows it in its own outline instead
 * (`fokusMarke`).
 */
export const OHNE_KASTEN = { WebkitTapHighlightColor: 'transparent', outline: 'none' } as const;

/** Focus from the keyboard (not from a tap), which deserves a visible mark. */
export function tastaturFokus(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

/**
 * Marks (or unmarks) the keyboard focus on a field. Only a focus from the keyboard shows anything, so a tap leaves no
 * ring. An SVG piece gets a stroke on its own shape (not a box), a real button an outline. Written through the CSSOM
 * (`el.style`), which the CSP allows; removing the property restores what the element's attributes say. Its colour is the
 * text colour around it (`currentColor`): it follows a switch between light and dark while the focus rests here
 * (regression: the mark kept the old colour, dark on dark).
 */
export function fokusMarke(el: Element, an: boolean): void {
  const stil = (el as HTMLElement | SVGElement).style;
  if (!stil) return;
  if (an && !tastaturFokus(el)) return;
  if (el instanceof SVGElement) {
    const form = el.querySelector('path, circle');
    const f = (form as SVGElement | null)?.style;
    if (!f) return;
    if (an) {
      f.stroke = 'currentColor';
      f.strokeOpacity = '1';
      f.strokeWidth = '3.5';
    } else {
      f.removeProperty('stroke');
      f.removeProperty('stroke-opacity');
      f.removeProperty('stroke-width');
    }
  } else if (an) {
    stil.outline = '2px solid currentColor';
    stil.outlineOffset = '-2px';
  } else {
    stil.outline = 'none';
    stil.removeProperty('outline-offset');
  }
}

export interface Getriebefarben {
  readonly hell: string;
  readonly mittel: string;
  readonly dunkel: string;
  /** The background the shaft fades into behind the wheels. */
  readonly nebel: string;
}

/** Steel greys for the gears and the shaft of the Reibräder, light or dark. */
export function getriebeFarben(dunkel: boolean, grund: string): Getriebefarben {
  return dunkel
    ? { hell: '#8b949e', mittel: '#484f58', dunkel: '#21262d', nebel: grund }
    : { hell: '#eef1f4', mittel: '#a3acb6', dunkel: '#57606a', nebel: grund };
}
