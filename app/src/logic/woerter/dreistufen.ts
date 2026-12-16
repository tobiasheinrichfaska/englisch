// Wörter in drei Schritten (the three-period lesson), pure: three words at a time, each in three steps —
// 1 „Das ist …“ (see and hear it), 2 „Zeig mir …“ (hear it, tap its picture among three), 3 „Was ist das?“ (say it).
// Nothing has to be read: the words are heard, the pictures do the work.
import { zufall } from '../uebungen/runde';
import { verwechselbar, type Begriff, type BegriffeLevel } from '../uebungen/typen';

export type Stufe = 1 | 2 | 3;

export interface WortSchritt {
  readonly stufe: Stufe;
  /** Index into the round's words. */
  readonly wort: number;
  /** Step 2: the three words to choose from (indices into the round's words), in the order shown. */
  readonly optionen: readonly number[];
}

export interface WortRunde {
  readonly woerter: readonly Begriff[];
  readonly schritte: readonly WortSchritt[];
}

export const STUFEN_NAMEN: Readonly<Record<Stufe, string>> = { 1: 'Das ist …', 2: 'Zeig mir …', 3: 'Was ist das?' };

function mischen<T>(liste: readonly T[], r: () => number): T[] {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/**
 * The words of a round: `anzahl` of the level's words, in groups of three whose pictures and words all differ
 * (two words with one picture could not be told apart) and that share no near-set (house/home: both pictures fit either word), taken in a shuffled order. Fewer if the level has no more
 * words that differ.
 */
export function wortGruppen(level: BegriffeLevel, seed: number): Begriff[][] {
  const r = zufall(seed);
  const gruppenZahl = Math.floor((level.anzahl ?? 3) / 3);
  let beste: Begriff[][] = [];
  // A greedy pass in one shuffled order can strand the only valid triple (a word taken early may block the others),
  // so it is tried again in other orders; the first pass is the same as before, so good levels do not change.
  for (let versuch = 0; versuch < MAX_VERSUCHE; versuch++) {
    const gruppen = gierig(mischen(level.begriffe, r), gruppenZahl);
    if (gruppen.length > beste.length) beste = gruppen;
    if (beste.length >= gruppenZahl) break;
  }
  return beste;
}

const MAX_VERSUCHE = 60;

/** Groups of three that differ in picture, word and near-set, taken greedily in the given order (a word that fits no group stays for the next one). */
function gierig(rest: Begriff[], gruppenZahl: number): Begriff[][] {
  const gruppen: Begriff[][] = [];
  while (gruppen.length < gruppenZahl) {
    const gruppe: Begriff[] = [];
    for (let i = 0; i < rest.length && gruppe.length < 3; ) {
      const b = rest[i] as Begriff;
      if (gruppe.every((g) => !verwechselbar(g, b))) {
        gruppe.push(b);
        rest.splice(i, 1);
      } else i += 1;
    }
    if (gruppe.length < 3) break;
    gruppen.push(gruppe);
  }
  return gruppen;
}

/** The steps of a round: for every group the three steps, each with its three words in another order. */
export function wortRunde(level: BegriffeLevel, seed: number): WortRunde {
  const r = zufall(seed + 1);
  const woerter: Begriff[] = [];
  const schritte: WortSchritt[] = [];
  for (const gruppe of wortGruppen(level, seed)) {
    const nr = gruppe.map((b) => {
      woerter.push(b);
      return woerter.length - 1;
    });
    for (const stufe of [1, 2, 3] as const) {
      for (const wort of mischen(nr, r)) {
        schritte.push({ stufe, wort, optionen: stufe === 2 ? mischen(nr, r) : [] });
      }
    }
  }
  return { woerter, schritte };
}
