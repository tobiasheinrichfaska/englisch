import type { RundenLevel } from '../uebungen/typen';
import type { Kind, LaufendeUebung, Stand } from './stunde';
import { geraetVon, kinderDerAufgabe } from './stunde';

/** What a click on a clip reports: undefined = it played, else the hint under the card. */
export function meldungZu(ergebnis: 'mp3' | 'fehlt' | 'fehler', text: string): string | undefined {
  if (ergebnis === 'mp3') return undefined;
  if (ergebnis === 'fehlt') return `Für „${text}“ fehlt die Aufnahme.`;
  return 'Vorlesen hat nicht geklappt. Ist der Ton an? Bitte noch einmal tippen.';
}

/**
 * A clip that sounds after all, after its hint was shown (io/vorlesen.ts, `spaet`): the state update that takes the
 * hint back — only while that hint still shows, a newer message stays.
 */
export function hinweisZuruecknehmen(hinweis: string | undefined): (jetzt: string | undefined) => string | undefined {
  return (jetzt) => (hinweis !== undefined && jetzt === hinweis ? undefined : jetzt);
}

/**
 * After „Aufgabe beenden“ the button rests this long: the next running task moves into the same place, and a
 * second quick tap must not end it too.
 */
export const BEENDEN_SPERRE_MS = 800;

/**
 * A message of the lesson („Das Lehrergerät hat die Stunde beendet.“) is news this long: the wheel and the choice
 * page of „Gerät aufnehmen“ show it until then, not until the next lesson.
 */
export const MELDUNG_FRISCH_MS = 20_000;

/**
 * The join page's step: an iPad that is back by itself needs the camera, an old error or a pending answer
 * (QR code, waiting text) no longer.
 */
export const phaseNach = <P extends string>(phase: P, inStunde: boolean): P | 'verbunden' =>
  inStunde && ['scannen', 'hoeren', 'fehler', 'antwort', 'warten', 'bereit'].includes(phase) ? 'verbunden' : phase;

/**
 * Is this iPad still part of a lesson, or on its way back into it? False after the host ended the lesson (its
 * entries stay as `getrennt`, but the stored place is gone): there is nothing to rejoin, the join page starts anew.
 */
export const beitrittBesteht = (verbunden: readonly { readonly getrennt: boolean }[], ausweis: unknown): boolean =>
  verbunden.some((v) => !v.getrennt) || ausweis !== undefined;

/** „Mia (iPad 1)“ — a child with the device it sits at. */
export function mitGeraet(stand: Stand, kind: Kind): string {
  const g = geraetVon(stand, kind.id);
  return `${kind.name} (${g ? g.name : 'kein Gerät'})`;
}

/**
 * The pill above a card of a shared round. The reader is named even when the child sits at no iPad
 * (then only the teacher's device can go on); „Niemand“ only when nobody has the card.
 */
export function dranZeile(leser: Kind | undefined, hatGeraet: boolean, meinZug: boolean, verb: string, offen: boolean): string {
  if (offen) return `Wer ${verb}? Schnapp dir den Text!`;
  if (!leser) return 'Niemand sitzt an einem Gerät.';
  if (meinZug) return `Du bist dran, ${leser.name}!`;
  if (!hatGeraet) return `${leser.name} ${verb} – ohne iPad. Weiter geht es nur am Lehrergerät.`;
  return `${leser.name} ${verb}`;
}

/** „Ich lese!“ in the first person of the level's verb (liest, rechnet, übt, erklärt, spricht). */
const ICH: Readonly<Record<string, string>> = { liest: 'Ich lese!', rechnet: 'Ich rechne!', übt: 'Ich übe!', erklärt: 'Ich erkläre!', spricht: 'Ich spreche!' };
export const ichTue = (verb: string) => (Object.hasOwn(ICH, verb) ? (ICH[verb] as string) : 'Ich bin dran!');

/** Who reads card `karte` by the order alone — as if nobody had been given it by hand. */
export function naechster(stand: Stand, u: LaufendeUebung, karte: number): Kind | undefined {
  const reihe = kinderDerAufgabe(stand, u.aufgabe);
  return reihe.length > 0 ? reihe[karte % reihe.length] : undefined;
}

/**
 * Whether this device must not show the card at all: a secret level (Tabu) shows its card — the word to
 * guess, the forbidden words, the picture — only to the child whose turn it is and to the teacher's device.
 * Not even „Vorgelesen ✓“ or „Schnappen“ (a card nobody has yet) may reveal it to the guessers.
 */
export const kartenVerborgen = (level: RundenLevel, meinZug: boolean, gastgeber: boolean): boolean =>
  level.art === 'karten' && level.geheim === true && !meinZug && !gastgeber;
