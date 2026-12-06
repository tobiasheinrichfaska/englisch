// The system's back (Android's back gesture or button, a swipe in the iPhone app) while a page is open (a page
// of the wheel, or a full page of App.tsx): one level back, not out of the app. Opening a page leaves one
// entry in the browser's history; closing it by the app's own „Zurück“ takes that entry away again.
// A view open inside the page (innereEbenen) closes first.
import { useEffect, useRef } from 'react';
import { innereEbeneSchliessen } from './innereEbenen';

// `history.back()` calls of the hooks whose popstate has not come yet. Several hooks listen (the wheel's and
// App's): the popstate of such a call belongs to none of them. The first listener takes it and marks the event
// for the others.
let eigeneRuecksprunge = 0;
let verbraucht: Event | null = null;

function eigenesPopstate(e: Event): boolean {
  if (verbraucht === e) return true;
  if (eigeneRuecksprunge <= 0) return false;
  eigeneRuecksprunge -= 1;
  verbraucht = e;
  return true;
}

function eigenZurueck(): void {
  eigeneRuecksprunge += 1;
  history.back();
}

/** Stops waiting for the push of the entry; true when it was still waiting (the entry was never pushed). */
function warteEnde(wartet: { current: (() => void) | null }): boolean {
  if (!wartet.current) return false;
  window.removeEventListener('popstate', wartet.current);
  wartet.current = null;
  return true;
}

/**
 * While `offen`, the system's back calls `zurueck`. When `zurueck` returns false the page stays: the gesture
 * is swallowed and the entry put back.
 */
export function useZurueckGeste(offen: string | null, zurueck: () => unknown): void {
  const eintrag = useRef(false);
  const wartet = useRef<(() => void) | null>(null);
  const aktuell = useRef(zurueck);
  useEffect(() => {
    aktuell.current = zurueck;
  });
  // After every render: a page switching to another page keeps its entry, but one that came back after a
  // gesture (a page closed, the next one below it open) needs a new one.
  useEffect(() => {
    if (offen && !eintrag.current) {
      eintrag.current = true;
      if (eigeneRuecksprunge > 0) {
        // Another hook is just taking its entry away (the wheel, covered by this page): push after that.
        const spaeter = () => {
          if (eigeneRuecksprunge > 0) return;
          warteEnde(wartet);
          if (eintrag.current) history.pushState({ app: 'seite' }, '');
        };
        wartet.current = spaeter;
        window.addEventListener('popstate', spaeter);
      } else {
        history.pushState({ app: 'seite' }, '');
      }
    } else if (!offen && eintrag.current) {
      // closed in the app: the entry goes, the popstate it causes is ours
      eintrag.current = false;
      if (!warteEnde(wartet)) eigenZurueck();
    }
  });
  useEffect(() => {
    const zurueckGeste = (e: Event) => {
      if (eigenesPopstate(e)) return;
      if (!eintrag.current) return;
      if (innereEbeneSchliessen()) {
        // a view inside the page closed — the page stays, and so does its entry
        history.pushState({ app: 'seite' }, '');
        return;
      }
      eintrag.current = false;
      if (aktuell.current() === false) {
        history.pushState({ app: 'seite' }, '');
        eintrag.current = true;
      }
    };
    window.addEventListener('popstate', zurueckGeste);
    return () => window.removeEventListener('popstate', zurueckGeste);
  }, []);
  // The page is taken away (a task starts, the connection drops): its entry goes too, else the next „back“
  // would do nothing.
  useEffect(
    () => () => {
      const gewartet = warteEnde(wartet);
      if (!eintrag.current) return;
      eintrag.current = false;
      if (!gewartet) eigenZurueck();
    },
    [],
  );
}
