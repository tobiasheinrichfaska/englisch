// What the system's back gesture does on the full pages that replace the wheel (App.tsx). The wheel's own
// pages are handled by useZurueckGeste in ReibNavi.
import { ausFragment } from '../netz/einladung';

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
 * The one-shot fields of the Netz page that are used up once this device is in a lesson. The page stays open under a
 * task that takes the screen (App keeps `netz`), and when the lesson or the connection ends there the page mounts
 * anew with what App kept — it must come back with its „Verbinde wieder …“, „Wieder beitreten“ or a fresh join page:
 * - `scannen` („Code scannen“ of „Wieder in die Stunde?“, the camera at once): used up with any session — else the
 *   camera would start by itself when the WLAN drops or the teacher's device reloads.
 * - `eingeladen` (the invitation or rejoin code of the camera app's link): used up once this iPad sits in a lesson
 *   — else „Beitreten ▶“ would offer the old invitation after the lesson ended, and a rejoin code would knock at the
 *   ended lesson by itself. A host keeps it: its page warns that it leads a lesson itself and offers to end it.
 * The page itself stays (`{}`); the same object when nothing changes.
 */
export function einmaligesVerbraucht<N extends { readonly scannen?: true; readonly eingeladen?: Uint8Array }>(
  netz: N | null,
  rolle: 'gastgeber' | 'geraet' | undefined,
): N | null {
  const ohneScan = !!netz?.scannen && rolle !== undefined;
  const ohneEinladung = !!netz?.eingeladen && rolle === 'geraet';
  if (!netz || (!ohneScan && !ohneEinladung)) return netz;
  const rest: { -readonly [K in keyof N]?: N[K] } = { ...netz };
  if (ohneScan) delete rest.scannen;
  if (ohneEinladung) delete rest.eingeladen;
  return rest as N;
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

/** The part of window the invitation fragment is taken off: the address and the history. */
export interface Verlaufsfenster {
  readonly location: { readonly hash: string; readonly pathname: string; readonly search: string };
  readonly history: { readonly state: unknown; replaceState(state: unknown, unused: string, url: string): void };
}

/**
 * Takes a used-up invitation fragment (#s=…) off the address of the current entry. The entry's state stays: it
 * may be the {app:'seite'} of the open page, and without it a reload or a forward onto the entry would boot at
 * the wheel above a landing entry (see seiteneintragBeimStart). True when a fragment was there.
 */
export function fragmentAbraeumen(fenster: Verlaufsfenster): boolean {
  if (!fenster.location.hash) return false;
  fenster.history.replaceState(fenster.history.state, '', fenster.location.pathname + fenster.location.search);
  return true;
}

/**
 * Pushes the entry of a page ({app:'seite'}). An invitation fragment stays on the new entry (a reload of the page
 * opens it again) but goes off the entry below: a reload of the used-up page steps back onto that one
 * (seiteneintragBeimStart), and it must not open the invitation a second time. `adresse`: the entry is pushed anew
 * with the address it had.
 */
export function seiteneintragAnlegen(
  fenster: Verlaufsfenster & { readonly history: { pushState(state: unknown, unused: string, url: string): void } },
  adresse = fenster.location.pathname + fenster.location.search + fenster.location.hash,
): void {
  fragmentAbraeumen(fenster);
  fenster.history.pushState({ app: 'seite' }, '', adresse);
}

/**
 * A popstate that is no history traversal but an invitation link opened in this document (a fragment change
 * lands on a new entry without a page state). The system's back never lands on such an entry: the fragment
 * stays only on the entry of the open page, whose state marks it. The hooks must not take it for a back gesture.
 */
export function istEinladungsLink(adresse: string, state: unknown): boolean {
  return !istSeitenzustand(state) && ausFragment(adresse) !== undefined;
}

/**
 * An address change inside the open document (an invitation link pasted into the address bar of the open tab, or
 * tapped in another app that reuses it — no reload, so boot never sees it). Returns the packed invitation when the
 * Netz page may open for it, else undefined (no invitation, or the change must not disturb what is on screen).
 * It must not: a running round, the Meldungen, the Netz page itself, an exercise page of the wheel (its work is
 * not saved), or a traversal onto a page entry (forward after a back; that one steps back at once). The wheel
 * and the rejoin page give way.
 */
export function einladungImOffenenTab(
  adresse: string,
  state: unknown,
  zustand: { readonly seite: Seite | null; readonly radSeiteOffen: boolean },
): Uint8Array | undefined {
  if (!istEinladungsLink(adresse, state)) return undefined;
  if (zustand.seite !== null && zustand.seite !== 'wieder') return undefined;
  if (zustand.seite === null && zustand.radSeiteOffen) return undefined;
  return ausFragment(adresse);
}
