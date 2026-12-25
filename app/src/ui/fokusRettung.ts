import { useEffect } from 'react';
import { ersteFreie, fokusEntscheid, FRIST_MS, naechsteFreie, neuFreigegeben, ohneDruckRetten, zielOhneDruck, type Halt } from '../logic/fokus/rettung';

/** Attribute of an area of a page that takes the focus when a pressed button disappears (give it a label). */
export const FOKUS_BEREICH = 'data-fokus-bereich';

/**
 * Attribute of a region that puts the focus back itself after a press (the lesson's bottom bar): the rescue of a press
 * leaves it alone. A focus lost there without a press (another device turned the card) goes to the region itself (give it
 * a label), never further out: when the region went too, nothing takes the focus.
 */
export const FOKUS_EIGEN = 'data-fokus-eigen';

/**
 * Attribute of a control that is never an automatic focus target: it goes backwards or ends or discards something
 * („◀ Zurück“, „Neu anfangen“, the header's level and „Namen ändern“, „Geschichte beenden“, „Aufgabe beenden“, „Stunde beenden“, „⚑ Klingt falsch?“, „Liste leeren“) or starts a round for every
 * device („Nächstes Level ▶“, „Noch einmal ▶“ of the shared round). The next Enter on it would
 * do harm, so when no forward control is left the area takes the focus instead.
 */
export const FOKUS_NIE = 'data-fokus-nie';

/** Moves the focus to an area of the page (made focusable, no ring), e.g. when the focused control goes away. */
export function bereichFokussieren(bereich: HTMLElement) {
  if (!bereich.hasAttribute('tabindex')) bereich.tabIndex = -1;
  bereich.style.outline = 'none';
  bereich.focus({ preventScroll: true });
}

/**
 * Attribute of a control or one of its ancestors (read at the press, so it still counts when that element is gone
 * from the page afterwards): a CSS selector naming where the focus goes when no neighbour of the pressed control is
 * left in its group (the last coin taken off the tray, „Leeren“, the last name removed): the first usable match on
 * the page, before the area itself. Neighbours always win; the target may be anything focusable (an input too).
 */
export const FOKUS_WEITER = 'data-fokus-weiter';

/**
 * Attribute of a row whose controls belong to one thing that moves (a child's ↑/↓ in the order list): when the
 * pressed control turns disabled (the child reached the end), the focus goes to the usable control of the same row,
 * never to another row's control that woke up at the same time. A row control that woke up never takes the focus
 * from a control elsewhere either (removing the reader under „Weitere Aufgabe“ enables the new first child's ↑).
 */
export const FOKUS_ZEILE = 'data-fokus-zeile';

const STEUERUNG = 'button, [role="button"], summary';

interface Beobachtung {
  readonly knopf: HTMLElement;
  /** The button's ancestors at the time of the press: the button itself may be gone from the page later. */
  readonly kette: readonly HTMLElement[];
  /** The controls of each ancestor as they were at the press, in document order: a vanished button keeps its place. */
  readonly ebenen: ReadonlyMap<HTMLElement, readonly HTMLElement[]>;
  /** The controls after the pressed one at the press (document order): whether each could be used then. */
  readonly danach: ReadonlyMap<HTMLElement, boolean>;
  readonly start: number;
}

/** Any form control counts, not only buttons: the tick „iPad 1 macht mit“ is disabled when the last child leaves its iPad. */
function gesperrt(knopf: HTMLElement) {
  return knopf.matches(':disabled') || knopf.getAttribute('aria-disabled') === 'true';
}

function bereichVon(b: Beobachtung): HTMLElement | undefined {
  const verbunden = b.kette.filter((e) => e.isConnected);
  return (
    verbunden.find((e) => e.hasAttribute(FOKUS_BEREICH)) ??
    verbunden.find((e) => e.tagName === 'MAIN') ??
    verbunden.find((e) => e.getAttribute('role') === 'dialog') ??
    // The whole page was swapped (wheel to the join page): no ancestor is left, so the new page's area takes it.
    document.querySelector<HTMLElement>(`[${FOKUS_BEREICH}]`) ??
    document.querySelector<HTMLElement>('main') ??
    document.querySelector<HTMLElement>('[role="dialog"]') ??
    document.querySelector<HTMLElement>('h1') ??
    undefined
  );
}

/**
 * After the system's back closed a page (no button was pressed, so the rescue below never runs): when the focus fell
 * to the page, it goes to the same area the rescue picks for a vanished button of a swapped page. Waits for the
 * commit and the new page's own focus effects; a focus the page set itself stays.
 */
export function fokusNachRueckgeste() {
  window.setTimeout(() => {
    const aktiv = document.activeElement;
    if (aktiv && aktiv !== document.body && aktiv !== document.documentElement) return;
    const bereich =
      document.querySelector<HTMLElement>(`[${FOKUS_BEREICH}]`) ??
      document.querySelector<HTMLElement>('main') ??
      document.querySelector<HTMLElement>('[role="dialog"]') ??
      document.querySelector<HTMLElement>('h1');
    if (bereich) bereichFokussieren(bereich);
  }, 60);
}

const GRUPPE = '[role="group"], [role="radiogroup"], [role="list"], ol, ul';

const sichtbar = (e: HTMLElement) => e.isConnected && e.getClientRects().length > 0;

/** Controls of a container in document order (visible ones only). */
function steuerungen(wurzel: ParentNode) {
  return [...wurzel.querySelectorAll<HTMLElement>(STEUERUNG)].filter((e) => e.getClientRects().length > 0);
}

/**
 * The control that should take the focus from the pressed one. One rule for button gone and button disabled:
 *  1. a control after it that could not be used at the press and can now („Weiter“ after the right answer), in
 *     the area (one before it that woke up, like „◀ Zurück“ on the next step, is a side effect, not the way on;
 *     so is a FOKUS_ZEILE row's ↑/↓ that woke up because the order changed, e.g. after a child was removed);
 *  2. the next usable control after the pressed one in its group (the button's parent, then at most two levels
 *     up, up to the area or the first role=group), the group as it stood at the press so a vanished button
 *     still has its place;
 *  3. only in a group of equal choices or a list (picture or number choices, the names' „✕“): the nearest usable
 *     one before it. Elsewhere controls before it are other actions (header, „◀ Zurück“) and never take it;
 *  Controls marked FOKUS_NIE (backwards or ending ones) are skipped by every step above.
 *  4. else the explicit target (FOKUS_WEITER) of the pressed control or an ancestor, when it names one;
 *  5. else undefined: the area takes it.
 */
function nachbarVon(b: Beobachtung, bereich: HTMLElement | undefined): HTMLElement | undefined {
  const zeile = b.kette.find((e) => e.hasAttribute(FOKUS_ZEILE));
  if (zeile?.isConnected) {
    const eigene = steuerungen(zeile);
    const i = eigene.findIndex((e) => !gesperrt(e) && !e.hasAttribute(FOKUS_NIE));
    if (i >= 0) return eigene[i];
  }
  const jetzt = steuerungen(bereich ?? document);
  const neu = neuFreigegeben(
    jetzt.map((e) => b.danach.get(e)),
    jetzt.map((e) => !gesperrt(e) && !e.hasAttribute(FOKUS_NIE)),
    jetzt.map((e) => e.closest(`[${FOKUS_ZEILE}]`) !== null),
  );
  if (neu !== undefined) return jetzt[neu];
  let stufe = 0;
  for (const vorfahr of b.kette) {
    if (!vorfahr.isConnected) continue;
    if (vorfahr === bereich || stufe++ > 2) break;
    const alle = b.ebenen.get(vorfahr);
    if (!alle) break;
    const i = naechsteFreie(
      alle.map((e) => sichtbar(e) && !gesperrt(e) && !e.hasAttribute(FOKUS_NIE)),
      alle.indexOf(b.knopf),
      vorfahr.matches(GRUPPE),
    );
    if (i !== undefined) return alle[i];
    if (vorfahr.getAttribute('role') === 'group') break;
  }
  return weiterZiel(b);
}

/** The explicit fallback (FOKUS_WEITER) of the pressed control or its nearest ancestor that names one. */
function weiterZiel(b: Beobachtung): HTMLElement | undefined {
  const quelle = [b.knopf, ...b.kette].find((e) => e.hasAttribute(FOKUS_WEITER));
  const waehler = quelle?.getAttribute(FOKUS_WEITER);
  if (!waehler) return undefined;
  const treffer = [...document.querySelectorAll<HTMLElement>(waehler)];
  const i = ersteFreie(treffer.map((e) => sichtbar(e) && !gesperrt(e) && !e.hasAttribute(FOKUS_NIE)));
  return i === undefined ? undefined : treffer[i];
}

/** What a remembered ancestor is for a focus lost without a press (see `haltOhneDruck`). */
function haltArt(e: HTMLElement): Halt {
  if (e.hasAttribute(FOKUS_BEREICH)) return 'bereich';
  if (e.tagName === 'MAIN' || e.getAttribute('role') === 'dialog') return 'seite';
  const rolle = e.getAttribute('role');
  const benannt = e.hasAttribute('aria-label') || e.hasAttribute('aria-labelledby');
  if (benannt && (rolle === 'group' || rolle === 'region' || e.tagName === 'SECTION')) return 'gruppe';
  return undefined;
}

/** The focused element and its ancestors as they were when it took the focus (it may be gone from the page later). */
interface Gefokusst {
  readonly element: HTMLElement;
  readonly kette: readonly HTMLElement[];
  /** It lost the focus while gone or disabled (it may be back and usable by the time the rescue looks). */
  verloren: boolean;
}

/**
 * App-wide: when the button a person has just pressed (focused at the press) disappears or becomes disabled and
 * the focus falls to the page, it moves to the next enabled control after it in its group (before it only when it is gone), else to the nearest area
 * ([data-fokus-bereich], else <main>, else the dialog) that still exists. Only within a second of the person's own press, so an update from another device never takes the focus;
 * a button the page handles itself (focus moved on) is left alone. A tap that focuses nothing changes nothing.
 */
export function useFokusRettung() {
  useEffect(() => {
    let laufend: (() => void) | undefined;
    // Without a press (an answer read by the camera, a connection that ended, a retry by itself) the focused control
    // can go too, and the focus falls to the top of the page: it goes to the nearest region that is still there.
    let zuletzt: Gefokusst | undefined;
    let ohneDruckTimer: number | undefined;
    const fokusGenommen = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || el === document.body) return;
      const eigen = el.closest<HTMLElement>(`[${FOKUS_EIGEN}]`);
      const kette: HTMLElement[] = [];
      // Not beyond a FOKUS_EIGEN region: the lesson's bar goes when another device ends the round, which takes no focus.
      for (let p = el === eigen ? null : el.parentElement; p && p !== document.body; p = p.parentElement) {
        kette.push(p);
        if (p === eigen) break;
      }
      zuletzt = { element: el, kette, verloren: false };
    };
    const fokusAbgegeben = (e: FocusEvent) => {
      const z = zuletzt;
      if (!z || e.target !== z.element) return;
      // Looked at once the change is done (a browser that blurs a removed element does so before removing it): gone
      // or disabled, a loss to repair; still there and usable with nothing focused, the person moved the focus away
      // (a tap on nothing). Another control that took the focus has replaced `zuletzt` already.
      window.setTimeout(() => {
        // A loss already seen stays one: a connection back within milliseconds has the control usable again by now.
        if (zuletzt !== z || z.verloren) return;
        if (!sichtbar(z.element) || gesperrt(z.element)) z.verloren = true;
        else if (document.activeElement !== z.element) zuletzt = undefined;
      }, 0);
    };
    const ohneDruckPruefen = () => {
      const z = zuletzt;
      if (!z) return;
      const aktiv = document.activeElement;
      const retten = ohneDruckRetten({
        druckLaeuft: laufend !== undefined,
        weg: z.verloren || !sichtbar(z.element) || gesperrt(z.element),
        aufSeite: !aktiv || aktiv === document.body || aktiv === document.documentElement,
        aufIhm: aktiv === z.element,
      });
      if (!retten) return;
      const ziel = zielOhneDruck(
        sichtbar(z.element) && !gesperrt(z.element),
        z.kette.map((e) => ({ art: haltArt(e), da: sichtbar(e) })),
      );
      if (ziel === 'selbst' && aktiv === z.element) {
        z.verloren = false; // disabled and back before the browser dropped the focus: it is still there, keep watching
        return;
      }
      zuletzt = undefined;
      if (ziel === 'selbst') z.element.focus({ preventScroll: true });
      else if (ziel !== undefined) bereichFokussieren(z.kette[ziel] as HTMLElement);
    };
    const ohneDruckBeobachter = new MutationObserver(() => {
      if (!zuletzt || laufend) return;
      // Seen gone or disabled right after the change (a browser may drop the focus without a focusout).
      if (!sichtbar(zuletzt.element) || gesperrt(zuletzt.element)) zuletzt.verloren = true;
      window.clearTimeout(ohneDruckTimer);
      // After the commit and the page's own focus effects.
      ohneDruckTimer = window.setTimeout(ohneDruckPruefen, 60);
    });
    ohneDruckBeobachter.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'hidden'],
    });
    document.addEventListener('focusin', fokusGenommen);
    document.addEventListener('focusout', fokusAbgegeben);
    const beachten = (e: MouseEvent | KeyboardEvent) => {
      // A control that acts on the key itself (and cancels the click, like the wheel's „Per QR aufnehmen“) gives no click.
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      const ziel = e.target instanceof Element ? e.target.closest<HTMLElement>(STEUERUNG) : null;
      if (!ziel || document.activeElement !== ziel || ziel.closest(`[${FOKUS_EIGEN}]`)) return;
      laufend?.();
      const kette: HTMLElement[] = [];
      for (let p = ziel.parentElement; p; p = p.parentElement) kette.push(p);
      const ebenen = new Map<HTMLElement, readonly HTMLElement[]>();
      for (const vorfahr of kette.slice(0, 8)) {
        ebenen.set(vorfahr, steuerungen(vorfahr));
        if (vorfahr.hasAttribute(FOKUS_BEREICH)) break;
      }
      const alle = steuerungen(document);
      const danach = new Map(alle.slice(alle.indexOf(ziel) + 1).map((e) => [e, !gesperrt(e)] as const));
      const b: Beobachtung = { knopf: ziel, kette, ebenen, danach, start: performance.now() };
      let timer: number | undefined;
      const beobachter = new MutationObserver(() => planen());
      const beenden = () => {
        beobachter.disconnect();
        window.clearTimeout(timer);
        window.clearTimeout(ende);
        if (laufend === beenden) laufend = undefined;
      };
      const pruefen = () => {
        const aktiv = document.activeElement;
        const entscheid = fokusEntscheid({
          vergangenMs: performance.now() - b.start,
          aufSeite: !aktiv || aktiv === document.body || aktiv === document.documentElement,
          aufKnopf: aktiv === b.knopf,
          knopfVerbunden: b.knopf.isConnected,
          knopfGesperrt: gesperrt(b.knopf),
        });
        if (entscheid === 'fertig') return beenden();
        if (entscheid !== 'retten') return;
        const bereich = bereichVon(b);
        const nachbar = nachbarVon(b, bereich);
        if (nachbar) {
          nachbar.focus({ preventScroll: true });
        } else if (bereich) {
          bereichFokussieren(bereich);
        }
        beenden();
      };
      // After the commit and the page's own focus effects, which run later than the mutation callback.
      const planen = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(pruefen, 30);
      };
      beobachter.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'hidden', 'aria-disabled'],
      });
      const ende = window.setTimeout(beenden, FRIST_MS + 100);
      laufend = beenden;
      planen();
    };
    document.addEventListener('click', beachten, true);
    document.addEventListener('keydown', beachten, true);
    return () => {
      document.removeEventListener('click', beachten, true);
      document.removeEventListener('keydown', beachten, true);
      document.removeEventListener('focusin', fokusGenommen);
      document.removeEventListener('focusout', fokusAbgegeben);
      ohneDruckBeobachter.disconnect();
      window.clearTimeout(ohneDruckTimer);
      laufend?.();
    };
  }, []);
}
