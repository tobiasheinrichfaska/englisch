import { useEffect } from 'react';
import { fokusEntscheid, FRIST_MS } from '../logic/fokus/rettung';

/** Attribute of an area of a page that takes the focus when a pressed button disappears (give it a label). */
export const FOKUS_BEREICH = 'data-fokus-bereich';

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
  return verbunden.find((e) => e.hasAttribute(FOKUS_BEREICH)) ?? verbunden.find((e) => e.tagName === 'MAIN');
}

/**
 * App-wide: when the button a person has just pressed (focused at the press) disappears or becomes disabled and
 * the focus falls to the page, it moves to the nearest area ([data-fokus-bereich], else <main>) that still
 * exists. Only within a second of the person's own press, so an update from another device never takes the focus;
 * a button the page handles itself (focus moved on) is left alone. A tap that focuses nothing changes nothing.
 */
export function useFokusRettung() {
  useEffect(() => {
    let laufend: (() => void) | undefined;
    const beachten = (e: MouseEvent) => {
      const ziel = e.target instanceof Element ? e.target.closest<HTMLElement>(STEUERUNG) : null;
      if (!ziel || document.activeElement !== ziel) return;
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
        if (bereich) {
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
    return () => {
      document.removeEventListener('click', beachten, true);
      laufend?.();
    };
  }, []);
}
