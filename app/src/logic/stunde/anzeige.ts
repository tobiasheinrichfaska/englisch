import type { RundenLevel } from '../uebungen/typen';
import type { Kind, LaufendeUebung, Stand } from './stunde';
import { ausgewaehlt, geraetVon, istGastgeber, kannSchnappen, kinderAn, kinderDerAufgabe, leserBei, schnappenDarf } from './stunde';

/** Why no task can be given with nobody ticked: what the teacher has to do first, by who sits where. */
export function ohneKinderHinweis(stand: Stand): string {
  // Without a child at an iPad there is no tick box (regression: „Alle iPads mit Kindern machen schon eine Aufgabe.“).
  if (!stand.geraete.slice(1).some((g) => kinderAn(stand, g.id).length > 0)) return 'Erst oben ein Kind an ein iPad setzen.';
  if (ausgewaehlt(stand, new Set()).length === 0) return 'Alle iPads mit Kindern machen schon eine Aufgabe.';
  return 'Erst oben ein Kind an einem iPad ankreuzen.';
}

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
 * Who looks at a card still open to grab („Schnappen“): a device with a child who may grab it (`kannSchnappen`), the
 * teacher's device while children can grab it, the teacher's device when none can (`niemand`: the children left their
 * iPads — only the teacher can give the card or turn on), or when none is left in the task (`leer`), or an iPad without one (all its children read this round).
 */
export type OffenFuer = 'schnappen' | 'gastgeber' | 'niemand' | 'leer' | 'zusehen';

/** What device `ich` makes of the current card of task `u`: false when it is not open to grab. */
export function offenFuer(stand: Stand, ich: string, u: LaufendeUebung): OffenFuer | false {
  if (u.modus !== 'schnappen' || leserBei(stand, u.karte, u.aufgabe)) return false;
  if (istGastgeber(stand, ich) && kinderDerAufgabe(stand, u.aufgabe).length === 0) return 'leer';
  if (istGastgeber(stand, ich)) return schnappenDarf(stand, u.aufgabe).length > 0 ? 'gastgeber' : 'niemand';
  return kannSchnappen(stand, ich, u.aufgabe) ? 'schnappen' : 'zusehen';
}

/** A task whose children all left the lesson. */
export const KEIN_KIND_DABEI = 'Bei dieser Aufgabe ist kein Kind mehr dabei.';

/**
 * The pill above a card of a shared round. The reader is named even when the child sits at no iPad
 * (then only the teacher's device can go on); without a reader the task has no child left — others may
 * well sit at iPads (regression: „Niemand sitzt an einem Gerät.“). An open card asks to grab it
 * only where „Ich lese!“ is (regression: the teacher's device and an iPad whose children all read were told
 * „Schnapp dir den Text!“ without a button).
 */
export function dranZeile(leser: Kind | undefined, hatGeraet: boolean, meinZug: boolean, verb: string, offen: OffenFuer | false): string {
  if (offen === 'schnappen') return `Wer ${verb}? Schnapp dir den Text!`;
  if (offen === 'gastgeber') return `Wer ${verb}? Noch offen – die Kinder schnappen.`;
  if (offen === 'niemand') return 'Noch offen – kein Kind kann schnappen. Unten ein Kind wählen oder weiterblättern.';
  if (offen === 'zusehen') return `Wer ${verb}? Noch offen.`;
  if (offen === 'leer' || !leser) return KEIN_KIND_DABEI;
  if (meinZug) return `Du bist dran, ${leser.name}!`;
  if (!hatGeraet) return `${leser.name} ${verb} – ohne iPad. Weiter geht es nur am Lehrergerät.`;
  return `${leser.name} ${verb}`;
}

/** „Ich lese!“ in the first person of the verb (liest, rechnet, übt, erklärt, spricht; wählt at a story's choice). */
const ICH: Readonly<Record<string, string>> = { liest: 'Ich lese!', rechnet: 'Ich rechne!', übt: 'Ich übe!', erklärt: 'Ich erkläre!', spricht: 'Ich spreche!', wählt: 'Ich wähle!' };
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
