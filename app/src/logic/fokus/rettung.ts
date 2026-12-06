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
