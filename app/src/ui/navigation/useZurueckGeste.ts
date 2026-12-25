// The system's back (Android's back gesture or button, a swipe in the iPhone app) while a page is open (a page
// of the wheel, or a full page of App.tsx): one level back, not out of the app. Opening a page leaves one
// entry in the browser's history; closing it by the app's own „Zurück“ takes that entry away again.
// A view open inside the page (innereEbenen) closes first.
import { useEffect, useRef } from 'react';
import { istEinladungsLink, seiteneintragAnlegen, vorwaertsAufSeitenEintrag } from '../../logic/navigation/zurueckSeite';
import { fokusNachRueckgeste } from '../fokusRettung';
import { innereEbeneSchliessen } from './innereEbenen';

// Safari (from iPadOS 16) marks an entry pushed more than 10 s after the last tap, and its „Zurück“ and the edge
// swipe skip marked entries together with the wheel's entry below: they leave the app. So a swallowed gesture goes
// forward onto the entry again (it keeps its tap) instead of pushing a new one, and an entry pushed without a tap
// (a task that arrives, a reload) is pushed anew at the next tap.

// Own steps in the history (back -1, forward 1) whose popstate has not come yet, one after the other. Several hooks
// listen (the wheel's and App's): the popstate of such a step belongs to none of them. The first listener takes it
// and marks the event for the others.
const eigeneSpruenge: number[] = [];
let verbraucht: Event | null = null;

function eigenesPopstate(e: Event): boolean {
  if (verbraucht === e) return true;
  if (eigeneSpruenge.length === 0) return false;
  eigeneSpruenge.shift();
  verbraucht = e;
  if (eigeneSpruenge.length > 0) history.go(eigeneSpruenge[0]);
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

function eigenerSprung(weite: -1 | 1): void {
  eigeneSpruenge.push(weite);
  if (eigeneSpruenge.length === 1) history.go(weite);
}

function eigenZurueck(): void {
  eigenerSprung(-1);
}

/** Stops waiting for the push of the entry; true when it was still waiting (the entry was never pushed). */
function warteEnde(wartet: { current: (() => void) | null }): boolean {
  if (!wartet.current) return false;
  window.removeEventListener('popstate', wartet.current);
  wartet.current = null;
  return true;
}

/** Pushes the entry (with `adresse`, else the current one) once the own steps under way have arrived. */
function spaeterAnlegen(wartet: { current: (() => void) | null }, adresse?: string): void {
  const spaeter = () => {
    if (eigeneSpruenge.length > 0) return;
    warteEnde(wartet);
    seiteneintragAnlegen(window, adresse);
  };
  wartet.current = spaeter;
  window.addEventListener('popstate', spaeter);
}

// The last tap or key press. A little less than Safari's 10 s: an entry renewed needlessly does no harm.
const TIPP_GILT_MS = 8000;
let letzterTipp = -Infinity;
const tippMerken = () => {
  letzterTipp = performance.now();
};
if (typeof window !== 'undefined') {
  for (const art of ['pointerup', 'keydown', 'click']) window.addEventListener(art, tippMerken, true);
}
const geradeGetippt = () => performance.now() - letzterTipp < TIPP_GILT_MS;

/**
 * While `offen`, the system's back calls `zurueck`. When `zurueck` returns false the page stays: the gesture
 * is swallowed and the history goes forward onto the entry again.
 */
export function useZurueckGeste(offen: string | null, zurueck: () => unknown): void {
  const eintrag = useRef(false);
  const ohneTipp = useRef(false);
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
      ohneTipp.current = uebernehmen || !geradeGetippt();
      if (uebernehmen) {
        uebernehmen = false; // the entry of the reload is this page's entry
      } else if (eigeneSpruenge.length > 0) {
        // Another hook is just taking its entry away (the wheel, covered by this page): push after that.
        spaeterAnlegen(wartet);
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
          verbraucht = e;
          eigenZurueck();
        }
        return;
      }
      verbraucht = e; // the step forward below is another event: the other hooks must not take this one for it
      if (innereEbeneSchliessen()) {
        // a view inside the page closed — the page stays, and so does its entry
        eigenerSprung(1);
        return;
      }
      eintrag.current = false;
      if (aktuell.current() === false) {
        eigenerSprung(1);
        eintrag.current = true;
      } else {
        fokusNachRueckgeste();
      }
    };
    // An entry pushed without a tap: off and on again, now it counts as the user's.
    const beimTipp = (e: Event) => {
      if (!e.isTrusted || !eintrag.current || !ohneTipp.current || eigeneSpruenge.length > 0) return;
      ohneTipp.current = false;
      const { pathname, search, hash } = window.location;
      eigenZurueck();
      spaeterAnlegen(wartet, pathname + search + hash);
    };
    window.addEventListener('popstate', zurueckGeste);
    window.addEventListener('click', beimTipp, true);
    alleEintraege.add(eintrag);
    return () => {
      window.removeEventListener('popstate', zurueckGeste);
      window.removeEventListener('click', beimTipp, true);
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
