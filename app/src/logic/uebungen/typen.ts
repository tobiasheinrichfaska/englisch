// The exercise data written by `python build.py` (src/logic/app_export.py) into src/daten/.
// Every exercise has levels; a level is a list of
// cards (one per turn) or a story of scenes joined by choices. The app only shows cards and choices.
// Read strictly: a broken file shows its problem instead of an empty or half page.

/** A word pair: the English word and what stands under it (German, or a part of the sum). */
export interface Token {
  readonly en: string;
  readonly de: string;
  /** What a tap on the word reads aloud; none for a dash or a lone sign. */
  readonly wort?: string;
  /**
   * Hidden until uncovered: `en` the English (the German stays — say it in English first), `beide` the
   * English with what stands under it (the result of a sum; a tense to be said without German), `de` the German.
   */
  readonly verdeckt?: 'en' | 'de' | 'beide';
}

export interface KartenZeile {
  readonly tokens: readonly Token[];
  /** What „🔊“ reads for the whole row. */
  readonly sprechen?: string;
  /** What it reads while an English word of the row is hidden (none: nothing until uncovered). */
  readonly sprechenVerdeckt?: string;
  readonly label?: string;
  /** The label in parts when some of it is English (joined they are `label`). */
  readonly labelTeile?: readonly NamenTeil[];
  /** The row's name for a screen reader when the label does not say what the row is (not shown). */
  readonly name?: string;
  readonly gross?: boolean;
  /** Words to pick from (each a chip), not a sentence. */
  readonly liste?: boolean;
  /** Show one of the words at random, the others hidden (irregular verbs). */
  readonly einesZeigen?: boolean;
  /** Forbidden words (Tabu): red chips. */
  readonly verboten?: boolean;
  /** The label of the „🔊“ button („Alle drei anhören“), else „Anhören“. */
  readonly knopf?: string;
}

export interface Karte {
  readonly bild?: string;
  readonly zeilen: readonly KartenZeile[];
}

export interface Option {
  readonly zeile: KartenZeile;
  /** The scene this reaction leads to; none = it ends the conversation (Gespräche). */
  readonly ziel?: string;
  /** Pictures of what the sentence is about (conversations), so it can be told apart without reading. */
  readonly bild?: string;
}

export interface Wahl {
  /** The question (stories); a conversation's step has none — its options are what the role says. */
  readonly frage?: KartenZeile;
  readonly optionen: readonly Option[];
}

export type Rolle = 'A' | 'B';

export interface Szene {
  readonly id: string;
  /** A conversation's step has no cards, only its choice. */
  readonly karten: readonly Karte[];
  /** Who speaks in a conversation's step. */
  readonly rolle?: Rolle;
  /** After the last card: a choice … */
  readonly wahl?: Wahl;
  /** … or the next scene; neither = an ending. */
  readonly weiter?: string;
}

/** A stretch of a level name; `en` = English (the page marks it lang="en"). */
export interface NamenTeil {
  readonly t: string;
  readonly en?: true;
}

interface LevelBasis {
  /** Shown in the level list („Level 3 · Bis 20, ohne Zehnerübergang“). */
  readonly name: string;
  /** The name in parts when some of it is English (the parts joined are `name`); absent = all German. */
  readonly nameTeile?: readonly NamenTeil[];
  /** „liest“, „rechnet“ … — in „Jetzt liest: Mia“. */
  readonly verb: string;
  readonly titel?: readonly Token[];
}

export interface KartenLevel extends LevelBasis {
  readonly art: 'karten';
  readonly karten: readonly Karte[];
  /** Cards per round (none = all); `mischen` = in a shuffled order. */
  readonly anzahl?: number;
  readonly mischen?: boolean;
  /** Tabu: the card names the word to guess, so only the child who explains sees it (never the other iPads). */
  readonly geheim?: boolean;
}

export interface GeschichtsLevel extends LevelBasis {
  readonly art: 'geschichte';
  readonly start: string;
  readonly szenen: ReadonlyMap<string, Szene>;
  /** A conversation (Gespräche): the picture of each role; none for a story. */
  readonly rollen?: Readonly<Record<Rolle, string>>;
}

export interface Figur {
  readonly name: string;
  readonly bild: string;
}

/** Writing a story in turns: the characters and, by level, sentence starters and a word bank (taps insert). */
export interface SchreibLevel extends LevelBasis {
  readonly art: 'schreiben';
  readonly figuren: readonly Figur[];
  readonly anfaenge?: { readonly beschreibung: readonly (readonly Token[])[]; readonly rede: readonly (readonly Token[])[] };
  readonly woerter?: readonly Token[];
}

/** How an amount is practised: laid with coins by dragging or by tapping, the number chosen, or the price said. */
export type PreisModus = 'ziehen' | 'tippen' | 'zahl' | 'sagen';

/** An amount in pence and what is read aloud for it („two pounds fifty“). */
export interface PreisAufgabe {
  readonly betrag: number;
  readonly sprechen: string;
}

/** Zahlen und Preise: amounts to lay with coins (or to choose, or to say); none of it is cards or a story. */
export interface MuenzLevel extends LevelBasis {
  readonly art: 'muenzen';
  readonly modus: PreisModus;
  /** The coins in pence (5, 10, 20, 50, 100, 200); none for choosing and saying. */
  readonly muenzen: readonly number[];
  readonly aufgaben: readonly PreisAufgabe[];
  /** Amounts per round (none = all), in a shuffled order. */
  readonly anzahl?: number;
}

/** A word of the three-period lesson: picture, English, German and what is read aloud. */
export interface Begriff {
  readonly en: string;
  readonly de: string;
  readonly bild: string;
  readonly sprechen: string;
  /** Near-sets (ids from the data): two words sharing one are never in one group (both pictures would fit either word). */
  readonly nah?: readonly string[];
}

/** Wörter in drei Schritten: „Das ist …“, „Zeig mir …“, „Was ist das?“ — three words at a time, without reading. */
export interface BegriffeLevel extends LevelBasis {
  readonly art: 'begriffe';
  readonly begriffe: readonly Begriff[];
  /** Words per round (groups of three); none = three. */
  readonly anzahl?: number;
}

/** A level played as a round of steps (cards, or a story with choices). */
export type RundenLevel = KartenLevel | GeschichtsLevel;
export type Level = RundenLevel | SchreibLevel | MuenzLevel | BegriffeLevel;

export interface Uebung {
  readonly id: string;
  readonly name: string;
  readonly level: readonly Level[];
}

export interface Bereich {
  readonly id: string;
  readonly name: string;
  readonly uebungen: readonly Uebung[];
}

export interface AppDaten {
  readonly titel: string;
  readonly bereiche: readonly Bereich[];
}

type Roh = Record<string, unknown>;

const istObjekt = (x: unknown): x is Roh => typeof x === 'object' && x !== null && !Array.isArray(x);
const istText = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const VERDECKT = new Set(['en', 'de', 'beide']);

function tokens(x: unknown, wo: string): Token[] {
  if (!Array.isArray(x) || x.length === 0) throw new Error(`${wo}: keine Wörter`);
  return x.map((t, i) => {
    if (!istObjekt(t) || !istText(t.en) || !istText(t.de)) throw new Error(`${wo}: Wort ${i + 1} unvollständig`);
    if (t.verdeckt !== undefined && !VERDECKT.has(t.verdeckt as string)) {
      throw new Error(`${wo}: Wort ${i + 1} – verdeckt ist en, de oder beide`);
    }
    return {
      en: t.en,
      de: t.de,
      ...(istText(t.wort) ? { wort: t.wort } : {}),
      ...(t.verdeckt !== undefined ? { verdeckt: t.verdeckt as 'en' | 'de' | 'beide' } : {}),
    };
  });
}

function zeile(x: unknown, wo: string): KartenZeile {
  if (!istObjekt(x)) throw new Error(`${wo}: unlesbar`);
  return {
    tokens: tokens(x.tokens, wo),
    ...(istText(x.sprechen) ? { sprechen: x.sprechen } : {}),
    ...(istText(x.sprechenVerdeckt) ? { sprechenVerdeckt: x.sprechenVerdeckt } : {}),
    ...(istText(x.label) ? { label: x.label } : {}),
    ...(istText(x.label) && x.labelTeile !== undefined ? { labelTeile: namenTeile(x.labelTeile, x.label, wo) } : {}),
    ...(istText(x.name) ? { name: x.name } : {}),
    ...(x.gross === true ? { gross: true } : {}),
    ...(x.liste === true ? { liste: true } : {}),
    ...(x.einesZeigen === true ? { einesZeigen: true } : {}),
    ...(x.verboten === true ? { verboten: true } : {}),
    ...(istText(x.knopf) ? { knopf: x.knopf } : {}),
  };
}

function karten(x: unknown, ort: string, leerErlaubt = false): Karte[] {
  if (!Array.isArray(x) || (x.length === 0 && !leerErlaubt)) throw new Error(`${ort}: keine Karten`);
  return x.map((k, i): Karte => {
    if (!istObjekt(k) || !Array.isArray(k.zeilen) || k.zeilen.length === 0) {
      throw new Error(`${ort}, Karte ${i + 1}: keine Zeilen`);
    }
    const zeilen = k.zeilen.map((z, j) => zeile(z, `${ort}, Karte ${i + 1}, Zeile ${j + 1}`));
    return istText(k.bild) ? { bild: k.bild, zeilen } : { zeilen };
  });
}

function wahl(x: unknown, ort: string): Wahl {
  if (!istObjekt(x) || !Array.isArray(x.optionen) || x.optionen.length < 2) {
    throw new Error(`${ort}: eine Wahl braucht eine Frage und mindestens zwei Antworten`);
  }
  return {
    ...(x.frage !== undefined ? { frage: zeile(x.frage, `${ort}, Frage`) } : {}),
    optionen: x.optionen.map((o, i) => {
      if (!istObjekt(o) || (o.ziel !== undefined && !istText(o.ziel))) throw new Error(`${ort}, Antwort ${i + 1}: Ziel ungültig`);
      return {
        zeile: zeile(o.zeile, `${ort}, Antwort ${i + 1}`),
        ...(istText(o.ziel) ? { ziel: o.ziel } : {}),
        ...(istText(o.bild) ? { bild: o.bild } : {}),
      };
    }),
  };
}

/** The scenes by id; every way leads to known scenes, all are reached from the start, none runs in a circle. */
function szenen(x: unknown, start: unknown, ort: string): { start: string; szenen: Map<string, Szene> } {
  if (!Array.isArray(x) || x.length === 0) throw new Error(`${ort}: keine Szenen`);
  const alle = new Map<string, Szene>();
  for (const [i, s] of x.entries()) {
    if (!istObjekt(s) || !istText(s.id)) throw new Error(`${ort}, Szene ${i + 1}: id fehlt`);
    if (alle.has(s.id)) throw new Error(`${ort}: Szene „${s.id}“ doppelt`);
    const wo = `${ort}, Szene „${s.id}“`;
    if (s.rolle !== undefined && s.rolle !== 'A' && s.rolle !== 'B') throw new Error(`${wo}: Rolle ist A oder B`);
    alle.set(s.id, {
      id: s.id,
      karten: karten(s.karten, wo, s.wahl !== undefined),
      ...(s.wahl !== undefined ? { wahl: wahl(s.wahl, wo) } : {}),
      ...(istText(s.weiter) ? { weiter: s.weiter } : {}),
      ...(s.rolle === 'A' || s.rolle === 'B' ? { rolle: s.rolle } : {}),
    });
  }
  if (!istText(start) || !alle.has(start)) throw new Error(`${ort}: Start-Szene fehlt`);
  const folgen = (s: Szene): string[] =>
    s.wahl ? s.wahl.optionen.flatMap((o) => (o.ziel ? [o.ziel] : [])) : s.weiter ? [s.weiter] : [];
  const erreicht = new Set<string>();
  const gehe = (id: string, weg: readonly string[]): void => {
    if (weg.includes(id)) throw new Error(`${ort}: Kreis über Szene „${id}“`);
    const s = alle.get(id);
    if (!s) throw new Error(`${ort}: Szene „${id}“ fehlt`);
    erreicht.add(id);
    for (const ziel of folgen(s)) gehe(ziel, [...weg, id]);
  };
  gehe(start, []);
  const ungenutzt = [...alle.keys()].filter((id) => !erreicht.has(id));
  if (ungenutzt.length > 0) throw new Error(`${ort}: Szene „${ungenutzt[0]}“ wird nie erreicht`);
  return { start, szenen: alle };
}

function schreiben(x: Roh, ort: string): Omit<SchreibLevel, 'name' | 'verb' | 'titel'> {
  if (!Array.isArray(x.figuren) || x.figuren.length === 0) throw new Error(`${ort}: keine Figuren`);
  const figuren = x.figuren.map((f, i): Figur => {
    if (!istObjekt(f) || !istText(f.name) || !istText(f.bild)) throw new Error(`${ort}, Figur ${i + 1}: name oder bild fehlt`);
    return { name: f.name, bild: f.bild };
  });
  const liste = (y: unknown, wo: string) => {
    if (!Array.isArray(y) || y.length === 0) throw new Error(`${wo}: leer`);
    return y.map((t, i) => tokens(t, `${wo} ${i + 1}`));
  };
  const a = x.anfaenge;
  if (a !== undefined && !istObjekt(a)) throw new Error(`${ort}: Satzanfänge unlesbar`);
  return {
    art: 'schreiben',
    figuren,
    ...(a ? { anfaenge: { beschreibung: liste(a.beschreibung, `${ort}, Satzanfang`), rede: liste(a.rede, `${ort}, Satzanfang`) } } : {}),
    ...(x.woerter !== undefined ? { woerter: tokens(x.woerter, `${ort}, Wörter`) } : {}),
  };
}

function rollen(x: unknown, ort: string): { rollen?: Record<Rolle, string> } {
  if (x === undefined) return {};
  if (!istObjekt(x) || !istText(x.A) || !istText(x.B)) throw new Error(`${ort}: Rollen ungültig`);
  return { rollen: { A: x.A, B: x.B } };
}

const MODI: readonly PreisModus[] = ['ziehen', 'tippen', 'zahl', 'sagen'];

function muenzLevel(x: Roh, ort: string): Omit<MuenzLevel, 'name' | 'verb' | 'titel'> {
  const modus = MODI.find((m) => m === x.modus);
  if (!modus) throw new Error(`${ort}: modus ist ${MODI.join(', ')}`);
  const muenzen = x.muenzen === undefined ? [] : x.muenzen;
  if (!Array.isArray(muenzen) || !muenzen.every((m) => typeof m === 'number' && Number.isInteger(m) && m > 0)) {
    throw new Error(`${ort}: muenzen sind ganze Zahlen (Pence)`);
  }
  if ((modus === 'ziehen' || modus === 'tippen') && muenzen.length === 0) throw new Error(`${ort}: ohne Münzen`);
  if (!Array.isArray(x.aufgaben) || x.aufgaben.length === 0) throw new Error(`${ort}: keine Aufgaben`);
  const aufgaben = x.aufgaben.map((a, i): PreisAufgabe => {
    if (!istObjekt(a) || typeof a.betrag !== 'number' || !Number.isInteger(a.betrag) || a.betrag < 1 || !istText(a.sprechen)) {
      throw new Error(`${ort}, Aufgabe ${i + 1}: betrag oder sprechen fehlt`);
    }
    return { betrag: a.betrag, sprechen: a.sprechen };
  });
  if (x.anzahl !== undefined && (typeof x.anzahl !== 'number' || !Number.isInteger(x.anzahl) || x.anzahl < 1)) {
    throw new Error(`${ort}: anzahl ist eine ganze Zahl ab 1`);
  }
  return { art: 'muenzen', modus, muenzen, aufgaben, ...(typeof x.anzahl === 'number' ? { anzahl: x.anzahl } : {}) };
}

/** Two words that cannot stand in one group: one picture, one word or a shared near-set. */
export function verwechselbar(a: Begriff, b: Begriff): boolean {
  return a.bild === b.bild || a.en === b.en || (a.nah ?? []).some((n) => (b.nah ?? []).includes(n));
}

function dreiVerschieden(w: readonly Begriff[]): boolean {
  for (let i = 0; i < w.length; i++) {
    for (let j = i + 1; j < w.length; j++) {
      const a = w[i] as Begriff;
      const b = w[j] as Begriff;
      if (verwechselbar(a, b)) continue;
      for (let k = j + 1; k < w.length; k++) {
        const c = w[k] as Begriff;
        if (!verwechselbar(a, c) && !verwechselbar(b, c)) return true;
      }
    }
  }
  return false;
}

function begriffeLevel(x: Roh, ort: string): Omit<BegriffeLevel, 'name' | 'verb' | 'titel'> {
  if (!Array.isArray(x.begriffe) || x.begriffe.length < 3) throw new Error(`${ort}: mindestens drei Wörter`);
  const begriffe = x.begriffe.map((b, i): Begriff => {
    if (!istObjekt(b) || !istText(b.en) || !istText(b.de) || !istText(b.bild) || !istText(b.sprechen)) {
      throw new Error(`${ort}, Wort ${i + 1}: en, de, bild oder sprechen fehlt`);
    }
    const nah = Array.isArray(b.nah) && b.nah.every(istText) ? (b.nah as string[]) : [];
    return { en: b.en, de: b.de, bild: b.bild, sprechen: b.sprechen, ...(nah.length > 0 ? { nah } : {}) };
  });
  if (x.anzahl !== undefined && (typeof x.anzahl !== 'number' || !Number.isInteger(x.anzahl) || x.anzahl < 3 || x.anzahl % 3 !== 0)) {
    throw new Error(`${ort}: anzahl ist 3, 6, 9 …`);
  }
  // The lesson takes three words that differ in picture and word; without them it would have no step at all.
  if (!dreiVerschieden(begriffe)) throw new Error(`${ort}: keine drei Wörter mit verschiedenen Bildern`);
  return { art: 'begriffe', begriffe, ...(typeof x.anzahl === 'number' ? { anzahl: x.anzahl } : {}) };
}

function namenTeile(x: unknown, name: string, ort: string): readonly NamenTeil[] {
  if (!Array.isArray(x) || x.length === 0) throw new Error(`${ort}: nameTeile ist eine Liste`);
  const teile = x.map((t, i): NamenTeil => {
    if (!istObjekt(t) || !istText(t.t) || (t.en !== undefined && t.en !== true)) throw new Error(`${ort}, Namensteil ${i + 1}: t oder en falsch`);
    return t.en === true ? { t: t.t, en: true } : { t: t.t };
  });
  if (teile.map((t) => t.t).join('') !== name) throw new Error(`${ort}: nameTeile ergeben nicht den name`);
  return teile;
}

function level(x: unknown, wo: string): Level {
  if (!istObjekt(x) || !istText(x.name) || !istText(x.verb)) throw new Error(`${wo}: name oder verb fehlt`);
  const ort = `${wo} „${x.name}“`;
  const basis = {
    name: x.name,
    ...(x.nameTeile !== undefined ? { nameTeile: namenTeile(x.nameTeile, x.name, ort) } : {}),
    verb: x.verb,
    ...(x.titel !== undefined ? { titel: tokens(x.titel, `${ort}, Titel`) } : {}),
  };
  if (x.art === 'geschichte') return { ...basis, art: 'geschichte', ...szenen(x.szenen, x.start, ort), ...rollen(x.rollen, ort) };
  if (x.art === 'schreiben') return { ...basis, ...schreiben(x, ort) };
  if (x.art === 'muenzen') return { ...basis, ...muenzLevel(x, ort) };
  if (x.art === 'begriffe') return { ...basis, ...begriffeLevel(x, ort) };
  if (x.art !== 'karten') throw new Error(`${ort}: art ist karten, geschichte, schreiben, muenzen oder begriffe`);
  if (x.anzahl !== undefined && (typeof x.anzahl !== 'number' || !Number.isInteger(x.anzahl) || x.anzahl < 1)) {
    throw new Error(`${ort}: anzahl ist eine ganze Zahl ab 1`);
  }
  return {
    ...basis,
    art: 'karten',
    karten: karten(x.karten, ort),
    ...(typeof x.anzahl === 'number' ? { anzahl: x.anzahl } : {}),
    ...(x.mischen === true ? { mischen: true } : {}),
    ...(x.geheim === true ? { geheim: true } : {}),
  };
}

function uebung(x: unknown, wo: string): Uebung {
  if (!istObjekt(x) || !istText(x.id) || !istText(x.name)) throw new Error(`${wo}: id oder name fehlt`);
  const ort = `${wo} „${x.name}“`;
  if (!Array.isArray(x.level) || x.level.length === 0) throw new Error(`${ort}: keine Level`);
  return { id: x.id, name: x.name, level: x.level.map((l, i) => level(l, `${ort}, Level ${i + 1}`)) };
}

export function datenLesen(x: unknown): AppDaten {
  if (!istObjekt(x) || !istText(x.titel) || !Array.isArray(x.bereiche) || x.bereiche.length === 0) {
    throw new Error('Übungsdaten: titel oder bereiche fehlen');
  }
  return {
    titel: x.titel,
    bereiche: x.bereiche.map((b, i) => {
      if (!istObjekt(b) || !istText(b.id) || !istText(b.name) || !Array.isArray(b.uebungen)) {
        throw new Error(`Bereich ${i + 1}: id, name oder uebungen fehlen`);
      }
      if (b.uebungen.length === 0) throw new Error(`Bereich „${b.name}“: keine Übungen`);
      return {
        id: b.id,
        name: b.name,
        uebungen: b.uebungen.map((u, k) => uebung(u, `Bereich „${b.name}“, Übung ${k + 1}`)),
      };
    }),
  };
}

/** Every row a level can show (cards, and in a story every scene's cards, questions and reactions). */
export function levelZeilen(l: Level): KartenZeile[] {
  if (l.art === 'schreiben') return []; // typed text is never read aloud
  // Coin levels say an amount: a row without words, only what is read aloud.
  if (l.art === 'muenzen') return l.aufgaben.map((a) => ({ tokens: [], sprechen: a.sprechen }));
  if (l.art === 'begriffe') return l.begriffe.map((b) => ({ tokens: [], sprechen: b.sprechen }));
  if (l.art === 'karten') return l.karten.flatMap((k) => [...k.zeilen]);
  return [...l.szenen.values()].flatMap((s) => [
    ...s.karten.flatMap((k) => [...k.zeilen]),
    ...(s.wahl ? [...(s.wahl.frage ? [s.wahl.frage] : []), ...s.wahl.optionen.map((o) => o.zeile)] : []),
  ]);
}

/** The MP3 list written by tools/vorlesen.py: text → file name in vorlesen/. */
export interface Vorlesen {
  readonly stimme: string;
  readonly dateien: Readonly<Record<string, string>>;
}

export function vorlesenLesen(x: unknown): Vorlesen {
  if (!istObjekt(x) || !istText(x.stimme) || !istObjekt(x.dateien)) throw new Error('Vorlesen: stimme oder dateien fehlen');
  const dateien: Record<string, string> = {};
  for (const [text, datei] of Object.entries(x.dateien)) {
    if (!istText(datei) || !/^[0-9a-f]{40}\.mp3$/.test(datei)) throw new Error(`Vorlesen: Datei zu „${text}“ ungültig`);
    dateien[text] = datei;
  }
  return { stimme: x.stimme, dateien };
}
