import { Component, type RefObject } from 'react';
import { rollArt, rollWeg } from '../../logic/stunde/rollen';
import { scrollVerhalten } from '../../logic/uebungen/bewegung';
import { FOKUS_EIGEN } from '../fokusRettung';
import { schrittDurchMeinenTipp } from './fussTipp';

/** Attribute of an area the teacher works in while a task runs („Weitere Aufgabe“ = „oben“, above the card; the order and the next cards). */
export const ARBEITSFELD = 'data-arbeitsfeld';

/** Space kept above and below the newest line of a conversation. */
const RAND = 16;

interface Props {
  /** The line „exercise · level · card“ above the card. */
  readonly kopf: RefObject<HTMLElement | null>;
  /** The step itself without the conversation so far: the answers to choose from. */
  readonly zug: RefObject<HTMLElement | null>;
  readonly aufgabe: string;
  readonly karte: number;
  readonly fertig: boolean;
  readonly gastgeber: boolean;
  readonly gespraech: boolean;
  /** What else brings new lines of a conversation on an iPad (its turn, „Vorgelesen ✓“). */
  readonly inhalt: string;
}

interface Vorher {
  readonly kopfSichtbar: boolean;
  readonly feld?: { readonly element: Element; readonly oben: number };
}

/** The part of the page above the sticky bottom bar. */
function sichtVon(seite: HTMLElement) {
  const rand = seite.getBoundingClientRect();
  return { oben: rand.top, unten: seite.querySelector(`[${FOKUS_EIGEN}]`)?.getBoundingClientRect().top ?? rand.bottom };
}

/**
 * Scrolls the page of a shared round when its card turns (rules: logic/stunde/rollen.ts). A class: only
 * getSnapshotBeforeUpdate sees the page as it was, before the new card moves everything below it. Draws nothing; stands
 * last in the page, so the refs it gets are set when it mounts. Never touches the focus.
 */
export class RundenRollen extends Component<Props> {
  private seite() {
    return this.props.kopf.current?.closest<HTMLElement>('main') ?? undefined;
  }

  private neu(alt: Props) {
    const p = this.props;
    return alt.aufgabe !== p.aufgabe || alt.karte !== p.karte || alt.inhalt !== p.inhalt;
  }

  override componentDidMount() {
    this.rollen(true, { kopfSichtbar: true });
  }

  override getSnapshotBeforeUpdate(alt: Props): Vorher | null {
    const seite = this.seite();
    if (!seite || !this.neu(alt)) return null;
    const sicht = sichtVon(seite);
    const mitteSichtbar = (e: Element) => {
      const r = e.getBoundingClientRect();
      const mitte = (r.top + r.bottom) / 2;
      return r.height > 0 && mitte > sicht.oben && mitte < sicht.unten;
    };
    const kopf = this.props.kopf.current;
    const feld = [...seite.querySelectorAll(`[${ARBEITSFELD}]`)].find((f) => [...f.querySelectorAll('button, select, input')].some(mitteSichtbar));
    return {
      kopfSichtbar: !!kopf && mitteSichtbar(kopf),
      ...(feld ? { feld: { element: feld, oben: feld.getBoundingClientRect().top } } : {}),
    };
  }

  override componentDidUpdate(alt: Props, _: unknown, vorher: Vorher | null) {
    if (!vorher) return;
    // On the teacher's device another task, or a round begun again after its end („Noch einmal ▶“), is its own doing.
    const neueRunde = alt.aufgabe !== this.props.aufgabe || (alt.fertig && !this.props.fertig);
    // The position of the last round counts for nothing.
    const seite = this.seite();
    if (neueRunde && seite) seite.scrollTop = 0;
    this.rollen(neueRunde || schrittDurchMeinenTipp(alt.karte), vorher);
  }

  private rollen(eigen: boolean, { kopfSichtbar, feld }: Vorher) {
    const { gastgeber, gespraech } = this.props;
    const seite = this.seite();
    if (!seite) return;
    const geblieben = feld?.element.isConnected ? feld : undefined;
    const art = rollArt({ gastgeber, eigen, gespraech, kopfSichtbar, arbeitet: geblieben !== undefined });
    if (art === 'halten' && geblieben) {
      seite.scrollTop += geblieben.element.getBoundingClientRect().top - geblieben.oben;
    } else if (art === 'zug') {
      const teil = this.props.zug.current?.getBoundingClientRect();
      if (!teil) return;
      const sicht = sichtVon(seite);
      const weg = rollWeg({ oben: teil.top, unten: teil.bottom }, { oben: sicht.oben + RAND, unten: sicht.unten - RAND });
      if (weg !== 0) seite.scrollTo({ top: seite.scrollTop + weg, behavior: scrollVerhalten(window.matchMedia('(prefers-reduced-motion: reduce)').matches) });
    } else if (art === 'oben') {
      // With „Weitere Aufgabe“ open the card starts below it.
      const kopf = this.props.kopf.current;
      const offen = seite.querySelector(`[${ARBEITSFELD}="oben"]`);
      if (offen && kopf) seite.scrollTop += kopf.getBoundingClientRect().top - sichtVon(seite).oben - RAND;
      else seite.scrollTop = 0;
    }
  }

  override render() {
    return null;
  }
}
