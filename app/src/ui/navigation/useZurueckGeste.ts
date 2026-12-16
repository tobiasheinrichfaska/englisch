// The system's back (Android's back gesture or button, a swipe in the iPhone app) while a page is open (a page
// of the wheel, or a full page of App.tsx): one level back, not out of the app. Opening a page leaves one
// entry in the browser's history; closing it by the app's own „Zurück“ takes that entry away again.
// A view open inside the page (innereEbenen) closes first.
import { useEffect, useRef } from 'react';
import { istEinladungsLink, seiteneintragAnlegen, vorwaertsAufSeitenEintrag } from '../../logic/navigation/zurueckSeite';
import { fokusNachRueckgeste } from '../fokusRettung';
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

// Every hook's `eintrag`: a forward onto a page entry is stale only when no hook has a page open.
const alleEintraege = new Set<{ current: boolean }>();
let normalisiert: Event | null = null;
let linkEreignis: Event | null = null;

/** True while any hook has a page open (a page of the wheel or a full page of App). */
export function eineSeiteOffen(): boolean {
  return [...alleEintraege].some((r) => r.current);
}

// Set at boot when a reload left a page entry whose page opens again at once (an invitation link): the first
// page takes that entry over instead of pushing a new one.
let uebernehmen = false;

/** Boot: the entry the reload left is the entry of the page that opens next. */
export function eintragUebernehmen(): void {
  uebernehmen = true;
}

/**
 * Called once the first page had its chance to open. When none took the entry (the fragment was no invitation),
 * it holds a stale page state: step back onto the entry below like the boot does without a fragment.
 */
export function uebernahmeEnde(): void {
  if (!uebernehmen) return;
  uebernehmen = false;
  eigenZurueck();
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
      if (uebernehmen) {
        uebernehmen = false; // the entry of the reload is this page's entry
      } else if (eigeneRuecksprunge > 0) {
        // Another hook is just taking its entry away (the wheel, covered by this page): push after that.
        const spaeter = () => {
          if (eigeneRuecksprunge > 0) return;
          warteEnde(wartet);
          if (eintrag.current) seiteneintragAnlegen(window);
        };
        wartet.current = spaeter;
        window.addEventListener('popstate', spaeter);
      } else {
        seiteneintragAnlegen(window);
      }
    } else if (!offen && eintrag.current) {
      // closed in the app: the entry goes, the popstate it causes is ours
      eintrag.current = false;
      if (!warteEnde(wartet)) eigenZurueck();
    }
  });
  useEffect(() => {
    const zurueckGeste = (e: Event) => {
      // An invitation link opened in this tab is no back: it is not one of our own `history.back()` calls either,
      // and the other listeners of the event must not count it as one (App strips the fragment meanwhile).
      if (linkEreignis === e || istEinladungsLink(window.location.href, (e as PopStateEvent).state)) {
        if (linkEreignis !== e) {
          linkEreignis = e;
          // The page stays (App decides about the invitation); the entry the link added goes again, so that the
          // next back still closes this page.
          if (eineSeiteOffen()) eigenZurueck();
        }
        return;
      }
      if (eigenesPopstate(e)) return;
      if (!eintrag.current) {
        // Forward onto a page entry after its page was closed: the wheel stays, the entry goes back below.
        if (normalisiert !== e && vorwaertsAufSeitenEintrag((e as PopStateEvent).state, [...alleEintraege].some((r) => r.current)) === 'zurueck') {
          normalisiert = e;
          eigenZurueck();
        }
        return;
      }
      if (innereEbeneSchliessen()) {
        // a view inside the page closed — the page stays, and so does its entry
        seiteneintragAnlegen(window);
        return;
      }
      eintrag.current = false;
      if (aktuell.current() === false) {
        seiteneintragAnlegen(window);
        eintrag.current = true;
      } else {
        fokusNachRueckgeste();
      }
    };
    window.addEventListener('popstate', zurueckGeste);
    alleEintraege.add(eintrag);
    return () => {
      window.removeEventListener('popstate', zurueckGeste);
      alleEintraege.delete(eintrag);
    };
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
