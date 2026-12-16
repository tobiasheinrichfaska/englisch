// Which step of „Geschichten schreiben“ shows, with what belongs to that screen only.

export type Phase = 'start' | 'schreiben' | 'ende';

export interface SchreibSeite {
  readonly phase: Phase;
  readonly fehler?: string | undefined;
  /** „Neue Geschichte“ was tapped: the button now deletes („Ja, Geschichte löschen“). */
  readonly loeschen: boolean;
}

/**
 * Leaving a screen (another step, or „Namen ändern“ on the same one): an old error does not follow, and
 * deleting must be asked for again (regression: one tap on the end page deleted the story).
 */
export function zuPhase(seite: SchreibSeite, phase: Phase = seite.phase): SchreibSeite {
  return { phase, fehler: undefined, loeschen: false };
}
