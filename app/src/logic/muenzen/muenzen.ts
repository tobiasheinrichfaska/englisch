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
 * Three numbers to choose from: the amount and two that are easy to mix up — fifty and fifteen, a pound or
 * ten pence more or less. All multiples of 5 pence, positive, never the same twice. The order is shuffled by `seed`.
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
    betrag + 100,
    betrag - 100,
    betrag + 10,
    betrag - 10,
    betrag + 5,
    betrag - 5,
  ];
  const andere: number[] = [];
  for (const k of kandidaten) {
    if (k !== undefined && k > 0 && k % 5 === 0 && k !== betrag && k < 100000 && !andere.includes(k)) andere.push(k);
    if (andere.length === 2) break;
  }
  const optionen = [betrag, ...andere];
  const r = zufall(seed + betrag);
  for (let i = optionen.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [optionen[i], optionen[j]] = [optionen[j] as number, optionen[i] as number];
  }
  return optionen;
}
