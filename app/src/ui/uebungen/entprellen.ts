import { useRef } from 'react';
import { schrittErlaubt } from '../../logic/navigation/entprellen';

/**
 * Guard for the step changes of a round. Every change stamps the time; one with `pruefen` is refused while the
 * previous change is younger than `SCHRITT_SPERRE_MS` (a double tap or a held key then moves one step, not two).
 * Call it first in the function that changes the step. Pass `false` for a jump back to the start page („Level“
 * button, „Noch einmal“): that one is wanted at any time, but still stamps, so a second tap landing on „Los ▶“
 * is refused.
 */
export function useSchrittSperre(): (pruefen: boolean) => boolean {
  const letzte = useRef<number | null>(null);
  return (pruefen) => {
    const jetzt = performance.now();
    if (pruefen && !schrittErlaubt(letzte.current, jetzt)) return false;
    letzte.current = jetzt;
    return true;
  };
}
