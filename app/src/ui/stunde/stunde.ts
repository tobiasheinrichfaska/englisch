// The lesson across several devices as the pages see it (provider: StundeKontext.tsx).
import { createContext, useContext } from 'react';
import type { Kanal } from '../../io/netz';
import type { VorlesErgebnis } from '../../io/vorlesen';
import type { Meldung } from '../../logic/meldungen/meldungen';
import type { Anfrage } from '../../logic/stunde/nachrichten';
import type { FremdeDaten } from '../../logic/stunde/passung';
import type { Modus, Stand } from '../../logic/stunde/stunde';
import type { Ausweis } from '../../logic/stunde/wieder';

/** One device the host took on: its channel, how it was reached, what the ping test showed. */
export interface Verbunden {
  readonly id: string;
  readonly name: string;
  readonly weg: string;
  readonly getrennt: boolean;
  readonly log: readonly string[];
  /** What its app said about its exercise data on this connection (passung.ts). */
  readonly daten?: FremdeDaten;
}

export type Sitzung =
  | { readonly rolle: 'gastgeber'; readonly ich: string; readonly stand: Stand }
  | { readonly rolle: 'geraet'; readonly ich: string; readonly name: string; readonly gastgeber: string; readonly stand: Stand | undefined };

export interface StundeApi {
  readonly sitzung: Sitzung | null;
  /** The host's devices — on an iPad its one connection to the host. */
  readonly verbunden: readonly Verbunden[];
  /** Why the last request was refused, or what went wrong. */
  readonly meldung: string | undefined;
  /** Counts every `meldung` that is set; pass it to `hoerbar()` so a repeated identical message is announced again. */
  readonly meldungNr: number;
  /** `meldung` was set less than MELDUNG_FRISCH_MS ago: news for the wheel and the choice page, not an old word. */
  readonly meldungFrisch: boolean;
  /** An iPad out of the lesson (reloaded, connection lost) that may take its old place again. */
  readonly ausweis: Ausweis | undefined;
  /** The number the next new iPad gets („iPad 3“) — an iPad that comes back keeps its own. */
  readonly naechste: number;
  /** The host opens the lesson (the first „Einladen“). */
  eroeffnen(): void;
  /** The host took a device on: its first message says whether it comes back (same place) or is new. */
  aufnehmen(kanal: Kanal, platzFuer?: string): void;
  /** An iPad is connected to the host: it says who it was, the host's greeting tells it its name. */
  beitreten(kanal: Kanal): void;
  /** A request: on the host applied at once, on an iPad sent to the host. False when the teacher's device refused it (`meldung` says why); an iPad only sends, so true. */
  anfragen(anfrage: Anfrage): boolean;
  /**
   * The host gives a task to chosen children (their ids): only their devices show it until it is done; several
   * tasks run side by side. `ersetzt`: the task this one replaces („Noch einmal“, „Nächstes Level“). True when it
   * started — the host then looks at it.
   */
  starten(
    uebungId: string,
    level: number,
    zuhoeren: boolean,
    kinder: readonly string[],
    mehr?: { readonly modus?: Modus; readonly ersetzt?: string },
  ): boolean;
  /** The host ends one task; the others run on. Ignored for a moment after one ended (`beendenGesperrt`). */
  beenden(aufgabe: string): void;
  readonly beendenGesperrt: boolean;
  /** The task the host looks at (its tab) — the first one when this one is not running (any more). */
  readonly ansicht: string | undefined;
  ansehen(aufgabe: string): void;
  /**
   * „🔊 Für alle“ (synchronous playback on all devices): the host has the clip played on
   * every iPad of the task and here at the same moment, a little ahead (logic/stunde/uhr.ts). Elsewhere: only here.
   * `spaet`: as in io/vorlesen.ts (the clip sounds here after all, after it resolved 'fehler').
   */
  fuerAlle(aufgabe: string, text: string, spaet?: () => void): Promise<VorlesErgebnis>;
  /** „Klingt falsch?“ on an iPad in the lesson: passed on to the teacher's device, which keeps it under the iPad's name. */
  melden(m: Meldung): void;
  ping(geraetId: string): void;
  /** The host takes a device out for good (its children are then without a device). */
  geraetEntfernen(geraetId: string): void;
  /** The host closes the lesson: every device forgets it, nothing stays stored. */
  stundeBeenden(): void;
  /** An iPad gives up its old place. */
  ohneStunde(): void;
}

export const Kontext = createContext<StundeApi | null>(null);

export function useStunde(): StundeApi {
  const api = useContext(Kontext);
  if (!api) throw new Error('useStunde außerhalb von StundeAnbieter');
  return api;
}
