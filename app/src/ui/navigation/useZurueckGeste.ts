// The system's back (Android's back gesture or button, a swipe in the iPhone app) while a page is open (a page
// of the wheel, or a full page of App.tsx): one level back, not out of the app. The history entry a page needs for
// that is kept by io/seitenVerlauf.ts; a view open inside the page (innereEbenen) closes first.
import { useEffect, useRef } from 'react';
import { baldAbgleichen, seiteAnmelden } from '../../io/seitenVerlauf';
import { fokusNachRueckgeste } from '../fokusRettung';
import { innereEbeneSchliessen } from './innereEbenen';

/** While `offen`, the system's back calls `zurueck`. When `zurueck` returns false the page stays. */
export function useZurueckGeste(offen: string | null, zurueck: () => unknown): void {
  const aktuell = useRef(zurueck);
  useEffect(() => {
    aktuell.current = zurueck;
  });
  useEffect(() => {
    if (!offen) {
      baldAbgleichen(); // a reload may have left the entry of a page that is not open any more
      return undefined;
    }
    return seiteAnmelden(() => {
      if (innereEbeneSchliessen() || aktuell.current() === false) return false;
      fokusNachRueckgeste();
      return true;
    });
  }, [offen]);
}
