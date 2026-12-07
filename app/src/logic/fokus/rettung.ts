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
 * i-th control (document order) can take it; `pos` is where the pressed one sat (-1 when it is gone from the
 * page). The next free control after it wins, else the nearest free one before it; undefined when none is free.
 * `nurDanach`: the pressed control stays in place (it only turned disabled, e.g. „Weiter“ → „Erst wählen“), so
 * going back to a control before it would land on a different action (usually „◀ Zurück“): only later ones count.
 */
export function naechsteFreie(frei: readonly boolean[], pos: number, nurDanach = false): number | undefined {
  for (let i = Math.max(pos + 1, 0); i < frei.length; i++) if (frei[i]) return i;
  if (nurDanach) return undefined;
  for (let i = Math.min(pos, frei.length) - 1; i >= 0; i--) if (frei[i]) return i;
  return undefined;
}
