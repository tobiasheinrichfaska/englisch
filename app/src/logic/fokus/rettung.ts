/**
 * Focus rescue (pure part). After a person activates a button, the button may vanish or become disabled (a page
 * replaced by the next step, an answer used up). The browser then drops the focus to the page, and a keyboard or
 * screen-reader user starts again from the top. `fokusEntscheid` says what the rescue does at one check.
 */

/** How long after a local activation a lost focus is still ours to repair (remote updates later are not). */
export const FRIST_MS = 1000;

export interface FokusLage {
  /** Milliseconds since the activation. */
  readonly vergangenMs: number;
  /** The focus sits on the page itself (nothing focused). */
  readonly aufSeite: boolean;
  /** The focus still sits on the activated button. */
  readonly aufKnopf: boolean;
  readonly knopfVerbunden: boolean;
  readonly knopfGesperrt: boolean;
}

/** 'retten': move the focus now; 'warten': nothing lost (yet); 'fertig': stop watching (focus went elsewhere or time is up). */
export type FokusEntscheid = 'retten' | 'warten' | 'fertig';

export function fokusEntscheid(l: FokusLage): FokusEntscheid {
  if (l.vergangenMs > FRIST_MS) return 'fertig';
  const verloren = l.aufSeite || (l.aufKnopf && (!l.knopfVerbunden || l.knopfGesperrt));
  if (verloren) return 'retten';
  // The focus is on another element: the page moved it itself (or the person did), so there is nothing to repair.
  return l.aufKnopf ? 'warten' : 'fertig';
}

/**
 * Which control of a group takes the focus when the pressed one is gone or disabled. `frei[i]` says whether the
 * i-th control (document order, as at the press) can take it now; `pos` is where the pressed one sat. The next
 * free control after it wins. A control before it counts only when `rueckwaerts` (a group of equal choices or a
 * list: the nearest free one before it); elsewhere the controls before the pressed one are other actions
 * (a header's „Level 1“, „◀ Zurück“), and landing there would trigger them by the next Enter. Undefined: the
 * area of the page takes the focus.
 */
export function naechsteFreie(frei: readonly boolean[], pos: number, rueckwaerts: boolean): number | undefined {
  for (let i = Math.max(pos + 1, 0); i < frei.length; i++) if (frei[i]) return i;
  if (!rueckwaerts) return undefined;
  for (let i = Math.min(pos, frei.length) - 1; i >= 0; i--) if (frei[i]) return i;
  return undefined;
}

/**
 * A control that could not be used at the press and can now („Weiter“ after the right answer): it is what the
 * person wants next, so it comes before any neighbour. `vorher[i]` is undefined for a control that did not exist
 * at the press (new content never counts). `zeile[i]` marks a control of a row that moves (a child's ↑/↓ in the
 * order list): it wakes up when the order changes, a side effect of the press, and the next Enter would reorder the
 * children, so it never counts. Returns the first such index.
 */
export function neuFreigegeben(
  vorher: readonly (boolean | undefined)[],
  jetzt: readonly boolean[],
  zeile: readonly boolean[] = [],
): number | undefined {
  for (let i = 0; i < jetzt.length; i++) if (vorher[i] === false && jetzt[i] && !zeile[i]) return i;
  return undefined;
}

/** The first free candidate (explicit fallback targets, document order), or undefined when none is usable. */
export function ersteFreie(frei: readonly boolean[]): number | undefined {
  const i = frei.indexOf(true);
  return i < 0 ? undefined : i;
}

/**
 * Kind of an ancestor of the focused control, for a focus lost without a press: 'bereich' (an area that takes the
 * focus, data-fokus-bereich), 'gruppe' (a labelled group or region: an invitation, a connection card), 'seite' (the
 * page itself: <main> or a dialog), or undefined (any other element).
 */
export type Halt = 'bereich' | 'gruppe' | 'seite' | undefined;

export interface HaltLage {
  readonly art: Halt;
  /** Still in the page and shown. */
  readonly da: boolean;
}

/**
 * The focused control went away (or was disabled) without a press of this person — an answer read by the camera, a
 * connection that ended, a retry by itself — and the focus fell to the page. `kette` is its ancestors from the
 * nearest outwards, as they were when it took the focus. The nearest one of them that is an area, a labelled group
 * or the page and is still there takes the focus. The page is the last: when it went too, the whole page was
 * swapped, and the new page decides (undefined).
 */
export function haltOhneDruck(kette: readonly HaltLage[]): number | undefined {
  for (let i = 0; i < kette.length; i++) {
    const k = kette[i];
    if (!k?.art) continue;
    if (k.da) return i;
    if (k.art === 'seite') return undefined;
  }
  return undefined;
}

export interface OhneDruckLage {
  /** A press of this person is being looked after (the rescue above): it decides. */
  readonly druckLaeuft: boolean;
  /** The control sits in a region that puts the focus back itself (the lesson's bottom bar). */
  readonly eigen: boolean;
  /** The control left the page or was disabled (now, or when it lost the focus). */
  readonly weg: boolean;
  /** The focus sits on the page itself (nothing focused). */
  readonly aufSeite: boolean;
  /** The focus still sits on the control (WebKit keeps it on a disabled button). */
  readonly aufIhm: boolean;
}

/** Whether a focus lost without a press is moved to the nearest stable region (`haltOhneDruck`). */
export function ohneDruckRetten(l: OhneDruckLage): boolean {
  return !l.druckLaeuft && !l.eigen && l.weg && (l.aufSeite || l.aufIhm);
}

/**
 * Where a focus lost without a press goes: back to the control itself when it is usable again by now (a connection
 * that ended and came back re-enables „Ping senden“), else the nearest stable region (`haltOhneDruck`), else nowhere.
 */
export function zielOhneDruck(wiederDa: boolean, kette: readonly HaltLage[]): 'selbst' | number | undefined {
  return wiederDa ? 'selbst' : haltOhneDruck(kette);
}
