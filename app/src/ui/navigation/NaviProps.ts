import type { ReactNode } from 'react';
import type { Knoten, SeitenId } from '../../logic/navigation/baum';

/** What the Reibräder take. */
export interface NaviProps {
  readonly baum: Knoten;
  /** Every way forward or back. */
  readonly onSchritt: () => void;
  /** A page at the end of the tree is shown. */
  readonly onSeite: (seite: SeitenId) => void;
  /** Closes the navigation; the app's navigation has no close. */
  readonly onSchliessen?: (() => void) | undefined;
  /** A line shown at the top. */
  readonly uebung?: string | undefined;
  /** Shown on a placeholder page. */
  readonly hinweis?: string | undefined;
  /** The area the wheels open on. */
  readonly startBereich?: string | undefined;
  /** The page for this page id, or none (then a placeholder). */
  readonly seiteZeigen?: ((seite: SeitenId) => ReactNode | undefined) | undefined;
  /** The page divides the whole height itself: no margins, no scrolling of the sheet. */
  readonly seiteGanz?: ((seite: SeitenId) => boolean) | undefined;
  /** Label of the lower hub, which opens the exercise at the contact. */
  readonly mitte?: string | undefined;
  /** A button in the upper wheel's middle („Per QR aufnehmen“). */
  readonly obenMitte?: { readonly name: string; readonly kurz: string; readonly onTippen: () => void } | undefined;
  /** Node id of a page open from the start (where the app was); wins over `startBereich`. */
  readonly startKnoten?: string | undefined;
  /** The open page changed (node id, null = the wheel). */
  readonly onOrt?: ((knoten: string | null) => void) | undefined;
  /** A short line in the top bar. */
  readonly status?: string | undefined;
}
