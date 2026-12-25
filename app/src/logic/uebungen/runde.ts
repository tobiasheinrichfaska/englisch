// A round of one level of an exercise: at the start the app asks who takes part;
// then one person after the other gets a step — a card, or in a story a choice — never all together
// (always one person reads). Several people may share an iPad: every
// name gets its own turns. The names and the level last used are kept on the device (io/namen.ts,
// io/level.ts). What a card hides and reads aloud comes with the data (typen.ts).
import type { GeschichtsLevel, Karte, KartenLevel, KartenZeile, Rolle, RundenLevel, Wahl } from './typen';

export const MAX_NAME = 20;
export const MAX_TEILNEHMER = 30;
export const FALSCHE_ZEICHEN = 'Im Namen stehen Zeichen, die nicht gehen.';

/**
 * Characters that must not be in a name: control characters, lone surrogates, format characters (zero-width,
 * bidi controls, soft hyphen, …) and blank-looking fillers. Kept: the zero-width joiner U+200D, the variation
 * selector U+FE0F and the tag characters U+E0020–E007F, which emoji sequences (family, flags) are made of.
 * The zero-width NON-joiner U+200C is allowed too (Persian, Kurdish and Indic names use it) but only between
 * characters, see `zwnjFalsch`. This list is only a first filter; what makes a
 * name usable is the positive rule below.
 */
export const UNSICHTBAR = /[\p{Cc}\p{Cs}\u2800\u115F\u1160\u3164\uFFA0]|(?!\u200C|\u200D|[\u{E0020}-\u{E007F}])\p{Cf}/u;
/** A ZWNJ that does not sit after a letter, digit or mark and before a letter or digit (leading, trailing, doubled). */
const ZWNJ_VORHER = /^[\p{L}\p{N}\p{M}]$/u;
const ZWNJ_NACHHER = /^[\p{L}\p{N}]$/u;
// No lookbehind in the pattern: Safari below 16.4 cannot even parse one and the page would stay blank.
const zwnjFalsch = (name: string): boolean => {
  const zeichen = [...name];
  return zeichen.some(
    (z, i) => z === '\u200C' && !(ZWNJ_VORHER.test(zeichen[i - 1] ?? '') && ZWNJ_NACHHER.test(zeichen[i + 1] ?? '')),
  );
};
/** Tag characters U+E0020–E007F: only inside a flag sequence (black flag, tags, cancel tag), see `tagsFalsch`. */
const TAG = /[\u{E0020}-\u{E007F}]/u;
const tagsFalsch = (name: string): boolean => {
  const zeichen = [...name];
  for (let i = 0; i < zeichen.length; i++) {
    if (!TAG.test(zeichen[i] ?? '')) continue;
    // a run of tags must follow U+1F3F4 and end with the cancel tag U+E007F (no lookbehind: Safari below 16.4)
    if (i === 0 || !(zeichen[i - 1] === '\u{1F3F4}' || TAG.test(zeichen[i - 1] ?? ''))) return true;
    if (!TAG.test(zeichen[i + 1] ?? '') && zeichen[i] !== '\u{E007F}') return true;
  }
  return false;
};
/** Emoji glue and marks that show nothing by themselves (joiner, variation selectors, Khmer/Mongolian invisibles). */
const NUR_ZUSATZ = /\u200D|[\uFE00-\uFE0F]|\u034F|[\u17B4\u17B5]|[\u180B-\u180D]|[\u{E0020}-\u{E007F}]/gu;
/** The same without the tag range: tags tell the flags of England and Scotland apart, so they stay in the key. */
const NUR_ZUSATZ_SCHLUESSEL = /\u200D|[\uFE00-\uFE0F]|\u034F|[\u17B4\u17B5]|[\u180B-\u180D]/gu;
/** Something to see on its own: a letter, digit, symbol (emoji), or punctuation. Marks (\p{M}) never count. */
const SICHTBAR = /[\p{L}\p{N}\p{S}\p{P}\p{Extended_Pictographic}]/u;

/** A name as it is kept: spaces squeezed and trimmed, canonically composed (NFC) so that é and e+U+0301 are one. */
export const nameNormal = (eingabe: string): string => eingabe.normalize('NFC').replace(/\s+/g, ' ').trim();

/** A name usable at all: nothing invisible, and at least one visible base character besides glue and marks. */
export const nameSauber = (name: string): boolean => !UNSICHTBAR.test(name) && !zwnjFalsch(name) && !tagsFalsch(name) && SICHTBAR.test(name.replace(NUR_ZUSATZ, ''));

/** The name by which two names count as the same: any case, NFC, without glue and marks that show nothing by themselves (a ZWNJ does count: Persian words differ by it). */
export const namenSchluessel = (name: string): string => name.normalize('NFC').replace(NUR_ZUSATZ_SCHLUESSEL, '').toLocaleLowerCase('de');

export type NamenErgebnis =
  | { readonly ok: true; readonly namen: readonly string[] }
  | { readonly ok: false; readonly fehler: string };

/** Adds a name typed in: trimmed, not empty, not too long, not twice (any case). */
export function nameHinzufuegen(namen: readonly string[], eingabe: string): NamenErgebnis {
  const name = nameNormal(eingabe);
  if (name === '') return { ok: false, fehler: 'Bitte einen Namen eintippen.' };
  if ([...name].length > MAX_NAME) {
    return { ok: false, fehler: `Höchstens ${MAX_NAME} Zeichen – ein Vorname oder Spitzname reicht.` };
  }
  if (!nameSauber(name)) return { ok: false, fehler: FALSCHE_ZEICHEN };
  if (namen.some((n) => namenSchluessel(n) === namenSchluessel(name))) {
    return { ok: false, fehler: `„${name}“ ist schon dabei.` };
  }
  if (namen.length >= MAX_TEILNEHMER) {
    return { ok: false, fehler: `Mehr als ${MAX_TEILNEHMER} Personen gehen nicht.` };
  }
  return { ok: true, namen: [...namen, name] };
}

export function nameEntfernen(namen: readonly string[], index: number): readonly string[] {
  return namen.filter((_, i) => i !== index);
}

/**
 * Names kept on the device (locally), so they are not typed again for every exercise. Whatever was stored is read with
 * the same rules as typing: invalid entries and duplicates drop out, never more than allowed.
 */
export function namenLesen(gespeichert: unknown): readonly string[] {
  if (!Array.isArray(gespeichert)) return [];
  let namen: readonly string[] = [];
  for (const eintrag of gespeichert) {
    if (typeof eintrag !== 'string') continue;
    const r = nameHinzufuegen(namen, eintrag);
    if (r.ok) namen = r.namen;
  }
  return namen;
}

/**
 * A change of the names (`gezeigt` → `neu`) made on the list stored now: another tab may have changed it since the page
 * read it. What was added and removed here counts; the names the other tab removed do not come back.
 */
export function namenZusammen(gespeichert: readonly string[], gezeigt: readonly string[], neu: readonly string[]): readonly string[] {
  if (gleicheNamen(gespeichert, gezeigt)) return neu;
  const bleiben = gespeichert.filter((n) => neu.includes(n) || !gezeigt.includes(n));
  return namenLesen([...bleiben, ...neu.filter((n) => !gezeigt.includes(n))]);
}

/** The same names in the same order. */
export const gleicheNamen = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((n, i) => n === b[i]);

/** Who has card `karte`: the names in turn, from the first again after the last. */
export function sprecher(namen: readonly string[], karte: number): string | undefined {
  if (namen.length === 0 || karte < 0) return undefined;
  return namen[karte % namen.length];
}

/**
 * The line on the end page: only true when every name had a turn. Steps are given out in turn from the first name, so
 * with more names than steps the later names never came up.
 */
export function drangekommenText(anzahlNamen: number, anzahlSchritte: number): string {
  if (anzahlNamen <= anzahlSchritte) return 'Alle sind drangekommen.';
  return `${anzahlSchritte} von ${anzahlNamen} sind drangekommen.`;
}

/**
 * The instruction above a choice in a conversation. In listening mode the sentences are covered, so there is nothing
 * to read aloud yet: the child picks a sentence by ear and says it.
 */
export function gespraechAnweisung(hoeren: boolean): string {
  return hoeren ? 'Was sagst du? Wähle einen Satz und sag ihn.' : 'Was sagst du? Wähle einen Satz und lies ihn vor.';
}

/** One card forward or back, never past the first or the last. */
export function schritt(index: number, anzahl: number, richtung: -1 | 1): number {
  return Math.min(Math.max(index + richtung, 0), Math.max(anzahl - 1, 0));
}

/** A small deterministic random sequence (mulberry32): the same seed gives the same round. */
export function zufall(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The cards of a round: a story all in order; a shuffled exercise `anzahl` cards in a shuffled order,
 * each card once per pass as long as there are enough.
 */
export function kartenFuerRunde(level: KartenLevel, seed: number): Karte[] {
  if (!level.mischen) return [...level.karten].slice(0, level.anzahl ?? level.karten.length);
  const r = zufall(seed);
  const anzahl = level.anzahl ?? level.karten.length;
  const ergebnis: Karte[] = [];
  // No cards: nothing can fill the round (the loop would never end).
  while (level.karten.length > 0 && ergebnis.length < anzahl) {
    const runde = [...level.karten];
    for (let i = runde.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [runde[i], runde[j]] = [runde[j] as Karte, runde[i] as Karte];
    }
    ergebnis.push(...runde.slice(0, anzahl - ergebnis.length));
  }
  return ergebnis;
}

/** What is uncovered on one card: words by „zeile:wort“, and per row with `einesZeigen` the word shown. */
export interface KartenStand {
  readonly aufgedeckt: ReadonlySet<string>;
  readonly gezeigt: ReadonlyMap<number, number>;
}

export function kartenStand(karte: Karte, r: () => number): KartenStand {
  const gezeigt = new Map<number, number>();
  karte.zeilen.forEach((z, i) => {
    if (z.einesZeigen) gezeigt.set(i, Math.floor(r() * z.tokens.length));
  });
  return { aufgedeckt: new Set(), gezeigt };
}

export interface WortZustand {
  readonly enVerdeckt: boolean;
  readonly deVerdeckt: boolean;
}

export function wortZustand(karte: Karte, stand: KartenStand, z: number, t: number): WortZustand {
  const zeile = karte.zeilen[z];
  const token = zeile?.tokens[t];
  if (!zeile || !token || stand.aufgedeckt.has(`${z}:${t}`)) return { enVerdeckt: false, deVerdeckt: false };
  const nichtGezeigt = !!zeile.einesZeigen && stand.gezeigt.get(z) !== t;
  return { enVerdeckt: token.verdeckt === 'en' || token.verdeckt === 'beide' || nichtGezeigt, deVerdeckt: token.verdeckt === 'de' };
}

const verdeckt = (w: WortZustand) => w.enVerdeckt || w.deVerdeckt;

export function aufdecken(stand: KartenStand, z: number, t: number): KartenStand {
  return { ...stand, aufgedeckt: new Set([...stand.aufgedeckt, `${z}:${t}`]) };
}

export function allesAufdecken(karte: Karte, stand: KartenStand): KartenStand {
  const alle = karte.zeilen.flatMap((zeile, z) => zeile.tokens.map((_, t) => `${z}:${t}`));
  return { ...stand, aufgedeckt: new Set(alle) };
}

export function zeileVerdeckt(karte: Karte, stand: KartenStand, z: number): boolean {
  return (karte.zeilen[z]?.tokens ?? []).some((_, t) => verdeckt(wortZustand(karte, stand, z, t)));
}

export function etwasVerdeckt(karte: Karte, stand: KartenStand): boolean {
  return karte.zeilen.some((_, z) => zeileVerdeckt(karte, stand, z));
}

/**
 * What „🔊“ reads for a row now: the whole row, or — while an English word is hidden — its shorter
 * text. Hidden German changes nothing (regression: a vocabulary card lost its 🔊 while
 * the German was still covered).
 */
export function zeilenText(karte: Karte, stand: KartenStand, z: number): string | undefined {
  const zeile: KartenZeile | undefined = karte.zeilen[z];
  if (!zeile) return undefined;
  const englischVerdeckt = zeile.tokens.some((_, t) => wortZustand(karte, stand, z, t).enVerdeckt);
  return englischVerdeckt ? zeile.sprechenVerdeckt : zeile.sprechen;
}

/**
 * A row's name for a screen reader (each row of a card with several rows is a named group): its `name`,
 * else its label, else „Satz N“ — numbered among the rows without either (regression: the explain card
 * announced the word as „Satz 1“ and its sentences as „Satz 3“, „Satz 4“, skipping 2).
 */
export function zeilenName(karte: Karte, z: number): string {
  const zeile = karte.zeilen[z];
  if (zeile?.name !== undefined) return zeile.name;
  if (zeile?.label !== undefined) return zeile.label;
  const n = karte.zeilen.slice(0, z + 1).filter((x) => x.name === undefined && x.label === undefined).length;
  return `Satz ${n}`;
}

/** One turn of a round: a card — or, in a story, a choice (with the option chosen, once chosen). */
export type Schritt =
  | { readonly art: 'karte'; readonly karte: Karte }
  | {
      readonly art: 'wahl';
      readonly wahl: Wahl;
      readonly gewaehlt?: number;
      /** Who speaks (a conversation's step). */
      readonly rolle?: Rolle;
      /** The option chosen ends the conversation. */
      readonly ende?: boolean;
    };

/**
 * The steps of a story so far: the cards of every scene on the way, after a scene with a choice the
 * choice, then the scene of the reaction chosen — up to the first open choice or an ending.
 * `wahlen` = the options chosen, in order (they steer the story).
 */
export function geschichtsSchritte(level: GeschichtsLevel, wahlen: readonly number[]): Schritt[] {
  const schritte: Schritt[] = [];
  const gesehen = new Set<string>();
  let id: string | undefined = level.start;
  let n = 0;
  while (id !== undefined && !gesehen.has(id)) {
    gesehen.add(id);
    const szene = level.szenen.get(id);
    if (!szene) break;
    for (const karte of szene.karten) schritte.push({ art: 'karte', karte });
    if (!szene.wahl) {
      id = szene.weiter;
      continue;
    }
    const gewaehlt = wahlen[n];
    const option = gewaehlt === undefined ? undefined : szene.wahl.optionen[gewaehlt];
    schritte.push({
      art: 'wahl',
      wahl: szene.wahl,
      ...(option && gewaehlt !== undefined ? { gewaehlt, ...(option.ziel === undefined ? { ende: true } : {}) } : {}),
      ...(szene.rolle ? { rolle: szene.rolle } : {}),
    });
    id = option?.ziel;
    n += 1;
  }
  return schritte;
}

/** All steps of a round: the cards of a card level (shuffled by the seed), or the story so far. */
export function rundenSchritte(level: RundenLevel, seed: number, wahlen: readonly number[]): Schritt[] {
  if (level.art === 'geschichte') return geschichtsSchritte(level, wahlen);
  return kartenFuerRunde(level, seed).map((karte) => ({ art: 'karte', karte }));
}

/**
 * What the child on turn does at step `schritt`: at a story's choice (no role speaking) it chooses — „wählt“ —
 * otherwise the level's verb (liest, spricht …). The single round and the shared round say the same.
 */
export const verbBei = (level: RundenLevel, schritt: Schritt | undefined): string =>
  schritt?.art === 'wahl' && !schritt.rolle ? 'wählt' : level.verb;

/**
 * Choosing `option` at the choice that is step `index`: earlier choices stay, later ones are dropped. The
 * answer already chosen changes nothing.
 */
export function waehlen(schritte: readonly Schritt[], wahlen: readonly number[], index: number, option: number): number[] {
  const vorher = schritte.slice(0, index).filter((s) => s.art === 'wahl').length;
  if (wahlen[vorher] === option) return [...wahlen];
  return [...wahlen.slice(0, vorher), option];
}

/** A tap on an answer: another one changes the way on, so the cards after it start afresh. */
export function nachWahl(
  schritte: readonly Schritt[],
  wahlen: readonly number[],
  staende: ReadonlyMap<number, KartenStand>,
  index: number,
  option: number,
): { readonly wahlen: readonly number[]; readonly staende: ReadonlyMap<number, KartenStand> } {
  const s = schritte[index];
  if (s?.art === 'wahl' && s.gewaehlt === option) return { wahlen, staende };
  return { wahlen: waehlen(schritte, wahlen, index, option), staende: new Map([...staende].filter(([i]) => i <= index)) };
}

/**
 * A round is done after its last step if that step is a card, or a conversation's line that ends it (a
 * choice still waiting for an answer is never the end).
 */
export function fertigNach(schritte: readonly Schritt[], index: number): boolean {
  const s = schritte[index];
  return index === schritte.length - 1 && (s?.art === 'karte' || (s?.art === 'wahl' && s.ende === true));
}

/** The level of an exercise last used on this device: a known number, else the first. */
export function levelLesen(gespeichert: unknown, uebungId: string, anzahl: number): number {
  if (typeof gespeichert !== 'object' || gespeichert === null || Array.isArray(gespeichert)) return 0;
  const nr = (gespeichert as Record<string, unknown>)[uebungId];
  return typeof nr === 'number' && Number.isInteger(nr) && nr >= 0 && nr < anzahl ? nr : 0;
}

/** The stored levels with this exercise's level set (other exercises keep theirs; junk is dropped). */
export function levelMerken(gespeichert: unknown, uebungId: string, nr: number): Record<string, number> {
  const alt = typeof gespeichert === 'object' && gespeichert !== null && !Array.isArray(gespeichert) ? gespeichert : {};
  const neu: Record<string, number> = {};
  for (const [id, wert] of Object.entries(alt as Record<string, unknown>)) {
    if (typeof wert === 'number' && Number.isInteger(wert) && wert >= 0) neu[id] = wert;
  }
  neu[uebungId] = nr;
  return neu;
}

/**
 * What an iPad remembers of the names the teacher's device holds for it (`amGeraet`, undefined outside a
 * lesson). Before the host answered, an empty list is no reason to forget the stored names; after it had
 * children there, an empty list is the host's word (regression: the last name could not be removed) —
 * and so it is once the device itself forgot them (`gespeichert` empty: back in a lesson whose host took all
 * children off, regression).
 */
export function namenNachgefuehrt(
  amGeraet: readonly string[] | undefined,
  zuletzt: string | undefined,
  gespeichert?: readonly string[],
): { readonly zuletzt: string | undefined; readonly lokal?: readonly string[] } | undefined {
  if (amGeraet === undefined) return zuletzt === undefined ? undefined : { zuletzt: undefined };
  const text = amGeraet.join('\n');
  if (text === zuletzt || (text === '' && zuletzt === undefined && gespeichert?.length !== 0)) return undefined;
  return { zuletzt: text, lokal: amGeraet };
}
