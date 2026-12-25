import { FALSCHE_ZEICHEN, MAX_NAME, UNSICHTBAR, nameNormal, nameSauber, namenSchluessel } from '../uebungen/runde';

export { FALSCHE_ZEICHEN, UNSICHTBAR };

export const MAX_GERAETE = 20;
export const MAX_KARTEN = 500;
/** Levels of an exercise and choices along a story — far more than the data has. */
export const MAX_LEVEL = 50;
export const MAX_WAHLEN = 20;
export const MAX_OPTIONEN = 3;
/** Seeds are 32-bit numbers, as `zufall` in runde.ts takes them. */
export const MAX_SEED = 2 ** 32 - 1;
/** Every task needs an iPad of its own when it starts: never more tasks than iPads can be. */
export const MAX_AUFGABEN = MAX_GERAETE - 1;
/**
 * Readers set per card (`vergeben`) are kept from this many cards back (who read lately: the round of
 * „Schnappen“, going back, the cards locked before a new order) up to `VORAUS` cards ahead (given by the
 * teacher) — the state stays small however long a task runs.
 */
export const RUECKBLICK = 40;
export const VORAUS = 20;
export const MAX_VERGEBEN = RUECKBLICK + 1 + VORAUS;

export const UNBEKANNTES_GERAET = 'Dieses Gerät ist nicht in der Stunde.';
export const UNBEKANNTES_KIND = 'Dieses Kind gibt es in der Stunde nicht.';
export const KEINE_UEBUNG = 'Gerade läuft keine Übung.';
export const KEINE_AUFGABE = 'Diese Aufgabe läuft nicht mehr.';
export const WELCHE_AUFGABE = 'Welche Aufgabe? Bitte oben eine Aufgabe wählen.';
export const AM_LEHRERGERAET = 'Am Lehrergerät sitzen keine Kinder – bitte ein iPad wählen.';
export const NUR_LEHRERGERAET = 'Das geht nur am Lehrergerät.';

export const KENNUNG = /^[A-Za-z0-9_-]{1,64}$/;
export const KIND_ID = /^k[1-9][0-9]{0,5}$/;
export const AUFGABE_ID = /^a[1-9][0-9]?$/;

export interface Geraet {
  readonly id: string;
  readonly name: string;
}

export interface Kind {
  /** Given by the host: k1, k2, … */
  readonly id: string;
  readonly name: string;
}

/** „Reihum“: the order of the task decides who reads; „Schnappen“: who taps „Ich lese!“ first. */
export type Modus = 'reihum' | 'schnappen';
export const MODI: readonly Modus[] = ['reihum', 'schnappen'];

export interface LaufendeUebung {
  /** The task among those running: a1, a2 … (given by the host, the smallest free one). */
  readonly aufgabe: string;
  /** The exercise's id in uebungen.json, its level, and how many steps this round has (a story: so far). */
  readonly id: string;
  readonly level: number;
  readonly karten: number;
  /** Every device builds the same cards from it (`kartenFuerRunde`, `kartenStand`). */
  readonly seed: number;
  /** The card all devices of the task show; `karten` = done („Geschafft!“). */
  readonly karte: number;
  /**
   * The children of the task. „Reihum“: in the order of their turns (`reiheFuer`) — card k is read by child
   * k mod n of those still in the lesson, unless the card is `vergeben`. „Schnappen“: who may grab.
   */
  readonly reihe: readonly string[];
  /** A story's choices so far, one option per choice, in order (`rundenSchritte` in runde.ts). */
  readonly wahlen: readonly number[];
  /**
   * „Erst zuhören“: the other devices show the picture only and listen to the child that
   * reads; once that child confirmed „Vorgelesen ✓“ (`vorgelesen`, per card) every device shows the text
   * (no separate uncovering needed).
   */
  readonly zuhoeren: boolean;
  readonly vorgelesen: boolean;
  readonly modus: Modus;
  /**
   * Card (its index as text) → the child that reads it, set by hand: given by the teacher, grabbed, or
   * locked before the order changed. Comes before the order (`leserBei`). Kept near the current card only.
   */
  readonly vergeben: Readonly<Record<string, string>>;
  /**
   * „Schnappen“: the first card of the current round (regression: counted from a window that moved with the
   * card, the rounds split wrongly past card 40). A round ends when every child of the task at a device has read —
   * or when it has lasted RUECKBLICK cards (the readers before stay for going back, not for the round). After going
   * back it may stand ahead of the current card: the rounds before are over, their cards count for nobody any more.
   * „Reihum“: the first card the order `reihe` counts from — the teacher set it anew, or a child left; who reads the
   * cards before is written down in `vergeben`, from there on an entry is a card given by hand. Only the host reads it
   * (`turnusLeser`).
   */
  readonly rundeAb: number;
}

/**
 * A step of the running exercise as the host knows it from the exercise data. `geheim`: a card of a secret level
 * (Tabu) — only the explainer sees it, so there is nothing to read out first („Erst zuhören“ does not apply).
 */
export type SchrittArt =
  | { readonly art: 'karte'; readonly geheim?: true }
  | { readonly art: 'wahl'; readonly optionen: number; readonly gewaehlt?: number };

/**
 * The steps of an exercise's level with the choices made so far — from the exercise data, on the host
 * (a story runs up to its first open choice). Undefined: no such exercise or level.
 */
export type Ablauf = (uebungId: string, level: number, seed: number, wahlen: readonly number[]) => readonly SchrittArt[] | undefined;

export interface Stand {
  /** This opening of the lesson (random): a host that starts again is told apart despite its lower version. */
  readonly kennung: string;
  /** One more with every change; a device drops a state that is not newer than the one it shows. */
  readonly version: number;
  /** The devices that joined; the first is the host. */
  readonly geraete: readonly [Geraet, ...Geraet[]];
  /** In the order they were registered. */
  readonly kinder: readonly Kind[];
  /** Child id → the device it sits at (never the host); a child without an entry has no device. */
  readonly sitzt: Readonly<Record<string, string>>;
  /** The tasks running side by side, in the order they started; a device takes part in one at most. */
  readonly aufgaben: readonly LaufendeUebung[];
}

export type Ergebnis = { readonly ok: true; readonly stand: Stand } | { readonly ok: false; readonly fehler: string };

/** A child and the device it sits at. */
export interface Platz {
  readonly kind: Kind;
  readonly geraet: Geraet;
}

export type Name = { readonly ok: true; readonly name: string } | { readonly ok: false; readonly fehler: string };
export type Aenderung = Partial<Pick<Stand, 'geraete' | 'kinder' | 'sitzt' | 'aufgaben'>>;

export const ja = (stand: Stand): Ergebnis => ({ ok: true, stand });
export const nein = (fehler: string): Ergebnis => ({ ok: false, fehler });
export const normal = nameNormal;

export const istKennung = (x: unknown): x is string => typeof x === 'string' && KENNUNG.test(x);
export const istKindId = (x: unknown): x is string => typeof x === 'string' && KIND_ID.test(x);
export const istAufgabeId = (x: unknown): x is string => typeof x === 'string' && AUFGABE_ID.test(x);
export const ganzeZahl = (x: unknown, von: number, bis: number): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= von && x <= bis;
export const gleicherName = (a: string, b: string): boolean => namenSchluessel(a) === namenSchluessel(b);
/** A name as the host keeps it: trimmed, 1 to MAX_NAME characters, nothing invisible. */
export const istName = (x: unknown): x is string =>
  typeof x === 'string' && x !== '' && normal(x) === x && [...x].length <= MAX_NAME && nameSauber(x);

/** „Aufgabe 1“ for a1 — how the teacher's device names a task. */
export const aufgabeName = (aufgabe: string): string => `Aufgabe ${aufgabe.slice(1)}`;
