// Zahlen und Preise: laying an amount with coins, choosing its number, the check and the round's tasks (pure).
// Amounts are whole pence. The tasks come with what is read aloud (python build.py, `preis_sprechen`).
import { zufall } from '../uebungen/runde';
import type { MuenzLevel, PreisAufgabe } from '../uebungen/typen';

/** £1.00 for a pound or more, 50p below. */
export function betragAnzeige(pence: number): string {
  return pence >= 100 ? `£${(pence / 100).toFixed(2)}` : `${pence}p`;
}

/** A coin by its face: 5p, 50p, £1, £2. */
export const muenzeAnzeige = (pence: number): string => (pence >= 100 ? `£${pence / 100}` : `${pence}p`);

/**
 * A coin's accessible name: its face first (Label in Name, WCAG 2.5.3 — Voice Control says „Tippe £1“), then the
 * German words. `tat` is what a tap does: „Münze“ (the coin on the shelf) or „wieder wegnehmen“ (on the tray).
 */
export const muenzeName = (pence: number, tat: 'Münze' | 'wieder wegnehmen' = 'Münze'): string =>
  `${muenzeAnzeige(pence)} – ${pence >= 100 ? `${pence / 100} Pfund` : `${pence} Pence`} ${tat}`;

export const summe = (muenzen: readonly number[]): number => muenzen.reduce((a, b) => a + b, 0);

export type Urteil = 'richtig' | 'zuwenig' | 'zuviel';

export function urteil(gelegt: number, betrag: number): Urteil {
  return gelegt === betrag ? 'richtig' : gelegt < betrag ? 'zuwenig' : 'zuviel';
}

/** The amounts of one round: the level's tasks in a shuffled order, `anzahl` of them (all if none given). */
export function aufgabenFuerRunde(level: MuenzLevel, seed: number): PreisAufgabe[] {
  const r = zufall(seed);
  const mischung = [...level.aufgaben];
  for (let i = mischung.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [mischung[i], mischung[j]] = [mischung[j] as PreisAufgabe, mischung[i] as PreisAufgabe];
  }
  return mischung.slice(0, level.anzahl ?? mischung.length);
}

/**
 * Three numbers to choose from: the amount and two that are easy to mix up — fifty and fifteen, swapped digits,
 * a pound or ten pence more or less, the pence alone. All multiples of 5 pence, positive, never the same twice.
 * Where the right number ranks among the three (smallest, middle, largest) is drawn by `seed` and the amount, so
 * a child cannot score by tapping the middle one; the distractors are the most likely mix-ups on the needed side.
 * The order shown is shuffled by `seed` as well.
 */
export function zahlOptionen(betrag: number, seed: number): number[] {
  const pfund = Math.floor(betrag / 100);
  const rest = betrag % 100;
  const zehner = Math.floor(rest / 10);
  const einer = rest % 10;
  const kandidaten = [
    // fifty / fifteen: „-ty“ and „-teen“ swap
    rest % 10 === 0 && rest >= 30 ? pfund * 100 + 10 + rest / 10 : undefined,
    zehner === 1 && einer !== 0 ? pfund * 100 + einer * 10 : undefined,
    // swapped digits of the pence (£2.05 heard as £2.50)
    einer !== 0 && zehner !== einer ? pfund * 100 + einer * 10 + zehner : undefined,
    betrag + 100,
    betrag - 100,
    betrag + 10,
    betrag - 10,
    // pounds and pence mixed up: only the pence, only the pounds, pence read as tens of pence
    pfund > 0 ? rest : undefined,
    pfund > 0 && rest > 0 ? pfund * 100 : undefined,
    betrag / 10,
    betrag + 5,
    betrag - 5,
    betrag + 15,
    betrag - 15,
    betrag + 50,
    betrag - 50,
    betrag + 200,
    betrag - 200,
    betrag + 20,
    betrag - 20,
  ];
  const andere: number[] = [];
  for (const k of kandidaten) {
    if (k !== undefined && k > 0 && k % 5 === 0 && k !== betrag && k < 100000 && !andere.includes(k)) andere.push(k);
  }
  const r = zufall(seed + betrag);
  const drunter = andere.filter((k) => k < betrag);
  const drueber = andere.filter((k) => k > betrag);
  // wanted rank 0 = the right one is the smallest, 2 = the largest; when the amount cannot give that (5p has nothing
  // below), the next rank that can is taken
  const gewuenscht = Math.floor(r() * 3);
  const zweites = (gewuenscht + 1 + Math.floor(r() * 2)) % 3;
  const reihenfolge = [gewuenscht, zweites, 3 - gewuenscht - zweites];
  const rang = reihenfolge.find((k) => drunter.length >= k && drueber.length >= 2 - k) ?? 1;
  const optionen = [betrag, ...drunter.slice(0, rang), ...drueber.slice(0, 2 - rang)];
  for (let i = optionen.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [optionen[i], optionen[j]] = [optionen[j] as number, optionen[i] as number];
  }
  return optionen;
}
