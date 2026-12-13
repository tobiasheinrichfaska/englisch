import { createContext, useContext, type RefObject } from 'react';
import { eingabeZeit, schrittErlaubt, schrittVersuch, wiederholteTaste, type Stempel } from '../../logic/navigation/entprellen';

/**
 * The stamp of the last step change. One for the whole app: a double tap that changes the page, the level or the step
 * lands its second tap on whatever the new view shows there — another page's button, a level, a remove button — so
 * every guard must know the change, wherever it happened. A jump to the next level or to new words mounts a fresh
 * round, which must still know that a change has just happened. A provider is only for tests.
 */
const APP_STEMPEL: RefObject<Stempel> = { current: { letzte: null } };
export const StempelKontext = createContext<RefObject<Stempel>>(APP_STEMPEL);

/**
 * Guard for a step change: every button that changes the page, the step or the level, or removes or deletes
 * something, calls it first and stops when it answers false. Every change stamps the time; one with `pruefen` is
 * refused while the previous change is younger than `SCHRITT_SPERRE_MS` (a double tap then moves one step, not two;
 * a held key is cut off earlier, see `wiederholteTaste`). Pass `false` only for a jump back that is wanted at any
 * time („Level“ button of a running round): it still stamps, so a second tap landing on the page shown in its place is
 * refused.
 */
export function useSchrittSperre(): (pruefen: boolean) => boolean {
  const stempel = useContext(StempelKontext);
  return (pruefen) => schrittVersuch(stempel.current, pruefen, schrittZeit());
}

/**
 * Is the input being handled within `SCHRITT_SPERRE_MS` of the last step change? Asks without stamping: for an input
 * that is no step itself and is not a click, so the click filter (`useKlickSperre`) does not see it — a coin laid by
 * pointer events, where the second tap of a double tap on „Los ▶“ landed.
 */
export function useGleichNachSchritt(): () => boolean {
  const stempel = useContext(StempelKontext);
  return () => !schrittErlaubt(stempel.current.letzte, schrittZeit());
}

/**
 * Capture-phase click handler for an exercise page: drops every tap on a button that comes within `SCHRITT_SPERRE_MS`
 * of the last step change. The second tap of a double tap on a step button lands on whatever the new view shows there —
 * a coin, an answer, a covered word, a figure, „⚑ Klingt falsch?“ — and must not press it. The step buttons ask the
 * guard themselves as well (and stamp it); this catches all the others in one place. Only taps (`detail` > 0) on
 * buttons: Enter in a field (a form's submit) and form controls are left alone, a held key is cut off by
 * `ohneTastenwiederholung`. Capture phase: it runs before the button's own handler, so the tap that stamps is judged
 * against the change before it.
 */
export function useKlickSperre(): (e: { detail: number; target: EventTarget; timeStamp: number; preventDefault: () => void; stopPropagation: () => void }) => void {
  const stempel = useContext(StempelKontext);
  return (e) => {
    if (e.detail === 0 || !(e.target instanceof Element) || !e.target.closest('button, [role=button], summary')) return;
    if (schrittErlaubt(stempel.current.letzte, eingabeZeit(performance.now(), e.timeStamp))) return;
    e.preventDefault();
    e.stopPropagation();
  };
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
