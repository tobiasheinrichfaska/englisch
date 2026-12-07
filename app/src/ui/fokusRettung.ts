import { useEffect } from 'react';
import { fokusEntscheid, FRIST_MS, naechsteFreie } from '../logic/fokus/rettung';

/** Attribute of an area of a page that takes the focus when a pressed button disappears (give it a label). */
export const FOKUS_BEREICH = 'data-fokus-bereich';

/** Attribute of a region that puts the focus back itself (the lesson's bottom bar): the rescue leaves it alone. */
export const FOKUS_EIGEN = 'data-fokus-eigen';

const STEUERUNG = 'button, [role="button"], summary';

interface Beobachtung {
  readonly knopf: HTMLElement;
  /** The button's ancestors at the time of the press: the button itself may be gone from the page later. */
  readonly kette: readonly HTMLElement[];
  readonly start: number;
}

function gesperrt(knopf: HTMLElement) {
  return (knopf instanceof HTMLButtonElement && knopf.disabled) || knopf.getAttribute('aria-disabled') === 'true';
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
 * The control that should take the focus from the pressed one: the next enabled one in the same group (the
 * button's parent, then at most two levels up, up to the first role=group), else undefined (the area takes it).
 */
function nachbarVon(b: Beobachtung, bereich: HTMLElement | undefined): HTMLElement | undefined {
  let stufe = 0;
  for (const vorfahr of b.kette) {
    if (!vorfahr.isConnected) continue;
    if (vorfahr === bereich || stufe++ > 2) break;
    const alle = [...vorfahr.querySelectorAll<HTMLElement>(STEUERUNG)].filter((e) => e.getClientRects().length > 0);
    const i = naechsteFreie(
      alle.map((e) => !gesperrt(e)),
      alle.indexOf(b.knopf),
      b.knopf.isConnected, // it stayed and turned disabled: never step back onto the control before it
    );
    if (i !== undefined) return alle[i];
    if (vorfahr.getAttribute('role') === 'group') break;
  }
  return undefined;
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
    const beachten = (e: MouseEvent | KeyboardEvent) => {
      // A control that acts on the key itself (and cancels the click, like the wheel's „Per QR aufnehmen“) gives no click.
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      const ziel = e.target instanceof Element ? e.target.closest<HTMLElement>(STEUERUNG) : null;
      if (!ziel || document.activeElement !== ziel || ziel.closest(`[${FOKUS_EIGEN}]`)) return;
      laufend?.();
      const kette: HTMLElement[] = [];
      for (let p = ziel.parentElement; p; p = p.parentElement) kette.push(p);
      const b: Beobachtung = { knopf: ziel, kette, start: performance.now() };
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
          if (!bereich.hasAttribute('tabindex')) bereich.tabIndex = -1;
          bereich.style.outline = 'none';
          bereich.focus({ preventScroll: true });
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
      laufend?.();
    };
  }, []);
}
