// What the system's back gesture does on the full pages that replace the wheel (App.tsx). The wheel's own
// pages are handled by useZurueckGeste in ReibNavi.

export type Seite = 'runde' | 'meldungen' | 'netz' | 'wieder';

export interface Seiten {
  /** A task of the lesson takes the screen (GemeinsameRunde). */
  readonly inRunde: boolean;
  readonly meldungen: boolean;
  readonly netz: boolean;
  /** The iPad out of its lesson asks whether it joins again (WiederBeitreten). */
  readonly wieder: boolean;
}

/** The full page on screen, in the order App renders them; null: the wheel. */
export function seiteVon(s: Seiten): Seite | null {
  if (s.inRunde) return 'runde';
  if (s.meldungen) return 'meldungen';
  if (s.wieder) return 'wieder';
  if (s.netz) return 'netz';
  return null;
}

/**
 * „schliessen“: the same as the page's own „Zurück“. „bleiben“: the page has no harmless way back (a running
 * round must neither end nor drop its connection; the rejoin page has only „Nicht mehr in der Stunde“), so
 * the gesture does nothing.
 */
export function zurueckAuf(seite: Seite): 'schliessen' | 'bleiben' {
  return seite === 'meldungen' || seite === 'netz' ? 'schliessen' : 'bleiben';
}

/** True for the state a page entry carries ({app:'seite'}, see useZurueckGeste). */
export function istSeitenzustand(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { app?: unknown }).app === 'seite';
}

/**
 * What boot does with the history entry of a page that was open before a reload (state {app:'seite'}): the entry
 * and its state survive the reload, but the app boots at the wheel and has no page to close, so the first system
 * back would do nothing on screen. 'zurueck': step back onto the entry below (the same wheel) so that the next back
 * leaves the app. 'uebernehmen': the address holds an invitation fragment, so the Netz page opens again at boot;
 * it takes the entry over instead of pushing another one (else every reload would grow the history by one).
 * 'nichts': an ordinary entry.
 */
export function seiteneintragBeimStart(state: unknown, hash: string): 'nichts' | 'uebernehmen' | 'zurueck' {
  if (!istSeitenzustand(state)) return 'nichts';
  return hash ? 'uebernehmen' : 'zurueck';
}

/**
 * A popstate onto an entry with a page state while no page is open (forward after a back that closed the page):
 * the entry would show the wheel with a page state, and the next back would do nothing on screen. 'zurueck':
 * step back onto the entry below at once. 'nichts': anything else.
 */
export function vorwaertsAufSeitenEintrag(state: unknown, seiteOffen: boolean): 'nichts' | 'zurueck' {
  return !seiteOffen && istSeitenzustand(state) ? 'zurueck' : 'nichts';
}
