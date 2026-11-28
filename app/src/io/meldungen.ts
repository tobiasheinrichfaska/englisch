// The pronunciation reports kept on this device (localStorage), read back strictly (logic/meldungen). On the
// teacher's device they also hold what the iPads of the lesson sent. Without storage the list lives as long as
// the page.
import { meldungDazu, meldungenLesen, type Meldung } from '../logic/meldungen/meldungen';
import { lesen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-meldungen';
let imSpeicher: Meldung[] | undefined;
const beobachter = new Set<() => void>();

export function meldungenLaden(): Meldung[] {
  if (imSpeicher) return imSpeicher;
  try {
    const text = lesen(SCHLUESSEL);
    imSpeicher = meldungenLesen(text ? JSON.parse(text) : []);
  } catch {
    imSpeicher = [];
  }
  return imSpeicher;
}

function speichern(liste: Meldung[]): void {
  imSpeicher = liste;
  schreiben(SCHLUESSEL, JSON.stringify(liste)); // storage off: the list lives as long as the page
  for (const f of beobachter) f();
}

export function meldungSpeichern(neu: Omit<Meldung, 'anzahl'> & { readonly anzahl?: number }): void {
  speichern(meldungDazu(meldungenLaden(), neu));
}

export function meldungenLeeren(): void {
  speichern([]);
}

/** Called after every change (for the counter on the page); returns the way to stop listening. */
export function beiMeldungen(f: () => void): () => void {
  beobachter.add(f);
  return () => beobachter.delete(f);
}
