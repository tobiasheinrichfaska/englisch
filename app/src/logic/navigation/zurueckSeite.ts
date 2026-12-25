// What the system's back gesture does on the full pages that replace the wheel (App.tsx). The wheel's own
// pages are handled by useZurueckGeste in ReibNavi. Also what marks the history entries (io/seitenVerlauf.ts).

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

/** True for the state a page's entry carries ({app:'seite'}, see io/seitenVerlauf.ts). */
export function istSeitenzustand(state: unknown): boolean {
  return appMarke(state)?.app === 'seite';
}

/** True for the state of a used-up entry above the others, added by an address change ({app:'link'}). */
export function istLinkzustand(state: unknown): boolean {
  return appMarke(state)?.app === 'link';
}

/** True for the state of a page's entry that was pushed without a tap (it survives a reload with the entry). */
export function ohneTippGelegt(state: unknown): boolean {
  return appMarke(state)?.ohneTipp === true;
}

function appMarke(state: unknown): { readonly app?: unknown; readonly ohneTipp?: unknown } | undefined {
  return typeof state === 'object' && state !== null ? state : undefined;
}

/** The part of window the invitation fragment is taken off: the address and the history. */
export interface Verlaufsfenster {
  readonly location: { readonly hash: string; readonly pathname: string; readonly search: string };
  readonly history: { readonly state: unknown; replaceState(state: unknown, unused: string, url: string): void };
}

/**
 * Takes a used-up invitation fragment (#s=…) off the address of the current entry. The entry's state stays: it
 * may be the {app:'seite'} of the open page, which tells it from the wheel's entry. True when a fragment was there.
 */
export function fragmentAbraeumen(fenster: Verlaufsfenster): boolean {
  if (!fenster.location.hash) return false;
  fenster.history.replaceState(fenster.history.state, '', fenster.location.pathname + fenster.location.search);
  return true;
}

/**
 * Pushes the entry of a page ({app:'seite'}). An invitation fragment stays on the new entry (a reload of the page
 * opens it again) but goes off the entry below: the user ends there, and it must not open the invitation a second
 * time. `adresse`: the entry is pushed anew with the address it had. `ohneTipp`: no tap or key press just before.
 */
export function seiteneintragAnlegen(
  fenster: Verlaufsfenster & { readonly history: { pushState(state: unknown, unused: string, url: string): void } },
  adresse = fenster.location.pathname + fenster.location.search + fenster.location.hash,
  ohneTipp = false,
): void {
  fragmentAbraeumen(fenster);
  fenster.history.pushState(ohneTipp ? { app: 'seite', ohneTipp } : { app: 'seite' }, '', adresse);
}

/**
 * An invitation link opened inside the open document (no reload, so boot never sees it): whether the Netz page may open
 * for it. It must not disturb a running round, the Meldungen, the Netz page itself or an exercise page of the wheel (its
 * work is not saved). The wheel and the rejoin page give way.
 */
export function einladungImOffenenTab(zustand: { readonly seite: Seite | null; readonly radSeiteOffen: boolean }): boolean {
  return zustand.seite === 'wieder' || (zustand.seite === null && !zustand.radSeiteOffen);
}
