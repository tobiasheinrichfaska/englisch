/**
 * Where the page of a shared round goes when a card turns. Pure rules; the measuring is in ui/stunde/RundenRollen.tsx.
 *  - „oben“: the start of the card. „zug“: the newest line of a conversation, which grows downwards.
 *  - „halten“: what the teacher is working on stays under the finger. „bleiben“: nothing moves.
 */
export type RollArt = 'oben' | 'zug' | 'halten' | 'bleiben';

export interface RollLage {
  readonly gastgeber: boolean;
  /** This device did it itself: its own „Weiter ▶“ / „◀ Zurück“, a task tab, a new round. */
  readonly eigen: boolean;
  readonly gespraech: boolean;
  /** Before the change: the start of the card was in view. */
  readonly kopfSichtbar: boolean;
  /** Before the change: a control of „Weitere Aufgabe“ or of the order list was in view. */
  readonly arbeitet: boolean;
}

/** An iPad always follows the round; the teacher's device lets another device's step take nothing away. */
export function rollArt({ gastgeber, eigen, gespraech, kopfSichtbar, arbeitet }: RollLage): RollArt {
  if (gastgeber && !eigen) {
    if (!gespraech && kopfSichtbar) return 'bleiben';
    if (arbeitet) return 'halten';
  }
  return gespraech ? 'zug' : 'oben';
}

/** How far to scroll so that a part is in view: not at all when it is, by its start when it is too tall. */
export function rollWeg(teil: { oben: number; unten: number }, sicht: { oben: number; unten: number }): number {
  if (teil.oben < sicht.oben || teil.unten - teil.oben > sicht.unten - sicht.oben) return teil.oben - sicht.oben;
  return Math.max(0, teil.unten - sicht.unten);
}
