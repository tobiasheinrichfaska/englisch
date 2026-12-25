// The app's one entry in the browser's history: it lies above the wheel's entry while a page is open, so that the
// system's back closes the page instead of leaving the app. Pages only say that they are open (seiteAnmelden, by
// useZurueckGeste); what to do is read off `history.state` of the entry one stands on, never off counted events:
//   {app:'seite'} the page's entry · {app:'link'} a used-up entry an address change added on top · else the wheel's.
// `abgleichen` takes one step (or pushes) whenever pages and entry do not agree, and runs again when the step arrives.
//
// Safari (from iPadOS 16) marks an entry pushed more than 10 s after the last tap, and its „Zurück“ and the edge swipe
// skip marked entries together with the wheel's entry below: they leave the app. So after a back that leaves a page
// open the history goes forward onto the entry again (it keeps its tap) instead of pushing a new one, a page after a
// reload keeps its entry, and an entry pushed without a tap (`ohneTipp`) is pushed anew at the next tap.
import { ausFragment } from '../logic/netz/einladung';
import { fragmentAbraeumen, istLinkzustand, istSeitenzustand, ohneTippGelegt, seiteneintragAnlegen } from '../logic/navigation/zurueckSeite';

/** The system's back on an open page; false: the page stays. */
type Zurueck = () => boolean;

const offene: { readonly zurueck: Zurueck }[] = [];
/** The own step under way (its popstate has not come yet); 0: none. */
let schritt: -1 | 0 | 1 = 0;
let schrittUhr: ReturnType<typeof setTimeout> | undefined;
/** Steps in a row that never arrived. */
let vergeblich = 0;
/** The user went back from the page's entry onto the wheel's: the entry still lies ahead. */
let eintragVoraus = false;
/** The address of the entry that is pushed next (pushed anew, or a link's); unset: the current one. */
let adresse: string | undefined;
let annehmen: ((gepackt: Uint8Array) => boolean) | null = null;
let bestellt = false;

/**
 * A step whose popstate stays out for 2 s (no entry there, a navigation in between) must not block the next ones. In
 * short beats: a device that hangs or sleeps meanwhile spends only one, else a step that is only late would go twice.
 */
const SCHRITT_TAKT_MS = 250;
const SCHRITT_TAKTE = 8;
/** A page that does not close after a back gets its entry again, also when nothing renders. */
const NACHSEHEN_MS = 400;
// A little less than Safari's 10 s: an entry pushed anew needlessly does no harm.
const TIPP_GILT_MS = 8000;
let letzterTipp = -Infinity;
const geradeGetippt = () => performance.now() - letzterTipp < TIPP_GILT_MS;

/** True while any page is open (a page of the wheel or a full page of App). */
export function eineSeiteOffen(): boolean {
  return offene.length > 0;
}

/** Marks a page as open; the returned function takes it off again. */
export function seiteAnmelden(zurueck: Zurueck): () => void {
  const seite = { zurueck };
  offene.push(seite);
  baldAbgleichen();
  return () => {
    offene.splice(offene.indexOf(seite), 1);
    baldAbgleichen();
  };
}

/**
 * Who may open the invitation of a link opened in this tab (App, while its Netz page is closed); true: it opens.
 * Null: the Netz page is open, the fragment of its entry stays.
 */
export function einladungAnnehmen(f: ((gepackt: Uint8Array) => boolean) | null): void {
  annehmen = f;
}

/** Once all effects of a render ran: a page that gives way to another one keeps the entry. */
export function baldAbgleichen(): void {
  if (bestellt || typeof window === 'undefined') return;
  bestellt = true;
  queueMicrotask(() => {
    bestellt = false;
    abgleichen();
  });
}

function abgleichen(): void {
  if (schritt !== 0) return;
  const { state } = window.history;
  if (offene.length === 0) {
    eintragVoraus = false;
    adresse = undefined;
    if (istSeitenzustand(state) || istLinkzustand(state)) gehen(-1);
  } else if (istLinkzustand(state)) gehen(-1);
  else if (istSeitenzustand(state)) adresse = undefined;
  else if (eintragVoraus) gehen(1);
  else {
    // While `annehmen` is set no page holds an invitation: a fragment kept in `adresse` is used up.
    seiteneintragAnlegen(window, annehmen ? undefined : adresse, !geradeGetippt());
    adresse = undefined;
  }
}

function gehen(weite: -1 | 1): void {
  schritt = weite;
  eintragVoraus = false;
  schrittWarten(SCHRITT_TAKTE);
  window.history.go(weite);
}

function schrittWarten(takte: number): void {
  schrittUhr = setTimeout(() => {
    if (takte > 1) {
      schrittWarten(takte - 1);
      return;
    }
    const zurueck = schritt === -1;
    schritt = 0;
    vergeblich += 1;
    // Twice in vain: nothing lies below, this entry has to do for what is on screen. (Nothing ahead: a new one is pushed.)
    if (zurueck && vergeblich > 1) window.history.replaceState(offene.length > 0 ? { app: 'seite' } : null, '');
    abgleichen();
  }, SCHRITT_TAKT_MS);
}

/**
 * The address was changed inside the open document (an invitation link pasted into the address bar, or tapped in
 * another app that reuses the tab): the browser put an entry on top. That one goes again; a page that opens for the
 * link at the wheel gets its own entry with the link's address, so that a reload opens it again. No entry of the wheel
 * ever holds a fragment, so this is never a back.
 */
function linkGeoeffnet(): void {
  const { pathname, search, hash } = window.location;
  eintragVoraus = false;
  vergeblich = 0;
  const amRad = offene.length === 0;
  const gepackt = ausFragment(hash);
  if (gepackt && annehmen?.(gepackt) && amRad) adresse = pathname + search + hash;
  window.history.replaceState({ app: 'link' }, '', pathname + search);
  if (schritt === 0) gehen(-1);
}

function beiPopstate(): void {
  const { state } = window.history;
  const eigener = istSeitenzustand(state) || istLinkzustand(state);
  if (!eigener && window.location.hash) {
    linkGeoeffnet();
    return;
  }
  const angekommen = schritt !== 0;
  schritt = 0;
  vergeblich = 0;
  clearTimeout(schrittUhr);
  if (angekommen || eigener) {
    if (annehmen) fragmentAbraeumen(window); // the invitation of a page closed meanwhile
    abgleichen();
    return;
  }
  const oberste = offene.at(-1);
  if (!oberste) return;
  eintragVoraus = true;
  if (oberste.zurueck()) setTimeout(abgleichen, NACHSEHEN_MS);
  else abgleichen();
}

/** An entry pushed without a tap: off and on again, now it counts as the user's. */
function beimTipp(e: Event): void {
  const { state } = window.history;
  if (!e.isTrusted || schritt !== 0 || offene.length === 0 || !istSeitenzustand(state) || !ohneTippGelegt(state)) return;
  const { pathname, search, hash } = window.location;
  adresse = pathname + search + hash;
  gehen(-1);
}

if (typeof window !== 'undefined') {
  const tippMerken = () => {
    letzterTipp = performance.now();
  };
  for (const art of ['pointerup', 'keydown', 'click']) window.addEventListener(art, tippMerken, true);
  window.addEventListener('click', beimTipp, true);
  window.addEventListener('popstate', beiPopstate);
}
