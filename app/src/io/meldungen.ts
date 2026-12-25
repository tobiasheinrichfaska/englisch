// The pronunciation reports kept on this device (localStorage), read back strictly (logic/meldungen). On the
// teacher's device they also hold what the iPads of the lesson sent. Without storage the list lives as long as
// the page.
import { meldungDazu, meldungenLesen, type Meldung } from '../logic/meldungen/meldungen';
import { beiFremderAenderung, lesen, schreiben } from './speicher';

const SCHLUESSEL = 'englisch-meldungen';
/** The list while this browser refused to keep it; undefined while the storage holds it (another tab adds there too). */
let imSpeicher: Meldung[] | undefined;
const beobachter = new Set<() => void>();

export function meldungenLaden(): Meldung[] {
  if (imSpeicher) return imSpeicher;
  try {
    const text = lesen(SCHLUESSEL);
    return meldungenLesen(text ? JSON.parse(text) : []);
  } catch {
    return [];
  }
}

function speichern(liste: Meldung[]): void {
  imSpeicher = schreiben(SCHLUESSEL, JSON.stringify(liste)) ? undefined : liste;
  for (const f of beobachter) f();
}

export function meldungSpeichern(neu: Omit<Meldung, 'anzahl'> & { readonly anzahl?: number }): void {
  speichern(meldungDazu(meldungenLaden(), neu));
}

export function meldungenLeeren(): void {
  speichern([]);
}

/** Called after every change, also one of another tab; returns the way to stop listening. */
export function beiMeldungen(f: () => void): () => void {
  beobachter.add(f);
  const fremd = beiFremderAenderung(SCHLUESSEL, f);
  return () => {
    beobachter.delete(f);
    fremd();
  };
}
