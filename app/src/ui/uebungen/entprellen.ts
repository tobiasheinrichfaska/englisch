import { createContext, useContext, useRef, type RefObject } from 'react';
import { eingabeZeit, schrittVersuch, wiederholteTaste, type Stempel } from '../../logic/navigation/entprellen';

/**
 * The stamp of the step changes lives per exercise page (UebungSeite), not in the round: a jump to the next level
 * or to new words mounts a fresh round, which must still know that a change has just happened. Without a provider
 * (a round on its own) every round keeps its own stamp.
 */
export const StempelKontext = createContext<RefObject<Stempel> | null>(null);

/**
 * Guard for the step changes of a round. Every change stamps the time; one with `pruefen` is refused while the
 * previous change is younger than `SCHRITT_SPERRE_MS` (a double tap then moves one step, not two; a held key is
 * cut off earlier, see `wiederholteTaste`). Call it first in the function that changes the step. Pass `false`
 * for a jump back to the start page („Level“ button, „Noch einmal“): that one is wanted at any time, but still
 * stamps, so a second tap landing on „Los ▶“ is refused.
 */
export function useSchrittSperre(): (pruefen: boolean) => boolean {
  const eigener = useRef<Stempel>({ letzte: null });
  const stempel = useContext(StempelKontext) ?? eigener;
  return (pruefen) => schrittVersuch(stempel.current, pruefen, schrittZeit());
}

/**
 * The time a step change is asked for: when the event being handled happened (`window.event`, the tap or key behind
 * the click), not when its handler runs — see `eingabeZeit`. Outside an event: now. Every stamp of the step guard
 * uses this clock.
 */
export function schrittZeit(): number {
  return eingabeZeit(performance.now(), window.event?.timeStamp);
}

/** Capture-phase key handler for the root of a round: drops the auto-repeat of Enter/Space on its buttons and summaries (a held Enter would toggle a <details> again and again). */
export function ohneTastenwiederholung(e: { repeat: boolean; key: string; target: EventTarget; preventDefault: () => void }): void {
  if (wiederholteTaste(e) && e.target instanceof Element && e.target.closest('button, summary, [role=button]')) e.preventDefault();
}
