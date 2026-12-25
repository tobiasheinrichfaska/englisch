// The messages of a lesson over the network: the host sends its whole
// state after every change and now and then (`stand`) and tells a device why its request was refused
// (`abgelehnt`, addressed with `an`); the devices only send requests (`Anfrage`). A device has a channel to
// the host alone and never sees the others' requests; one that arrived would be passed over. Whatever arrives is read
// strictly — unknown, oversized or malformed is refused with the reason, never half taken.
import { MAX_TEILNEHMER } from '../uebungen/runde';
import {
  MAX_AUFGABEN,
  MAX_GERAETE,
  MAX_KARTEN,
  MAX_LEVEL,
  MAX_OPTIONEN,
  MAX_SEED,
  MAX_VERGEBEN,
  MAX_WAHLEN,
  MODI,
  ganzeZahl,
  geraetDazu,
  geraetMitId,
  gleicherName,
  istAufgabeId,
  istGastgeber,
  istKennung,
  istKindId,
  istName,
  karteVergeben,
  kindNeu,
  kindSetzen,
  kindUmbenennen,
  kindVerlaesst,
  kindWeg,
  leserBei,
  namenAmGeraet,
  NUR_LEHRERGERAET,
  reiheAendern,
  schnappen,
  vorgelesen,
  waehlen,
  weiter,
  zurueck,
  type Ablauf,
  type Ergebnis,
  type LaufendeUebung,
  type Modus,
  type Stand,
} from './stunde';

/**
 * Longest request and longest host message (UTF-16 units): the largest possible state and the longest list of
 * names an iPad can store (30 × 20 characters JSON writes twice as long, e.g. emoji or „"“) fit twice over.
 * A state holds up to 19 tasks side by side: 128 Ki characters — the largest state the host can
 * reach (at most 64 Ki, so at most 192 KiB in UTF-8) stays below what a connection carries in one message
 * (`a=max-message-size:262144`, netz/einladung.ts).
 */
export const MAX_ANFRAGE = 4096;
export const MAX_STAND = 131072;
const MAX_GRUND = 500;

export const NICHT_IN_DER_STUNDE = 'Dieses Gerät ist nicht (mehr) in der Stunde – bitte neu anmelden.';
const FREMDER_GASTGEBER = 'Die Nachricht kam nicht vom Lehrergerät dieser Stunde.';

/** What a device asks the host for. */
export type Anfrage =
  /** Joining with the device's name — again after a reload: same place, maybe a new name. */
  | { readonly typ: 'hallo'; readonly name: string }
  /** The names stored on the asking device (when it joins, and after „Namen ändern“ there): they sit at it. */
  | { readonly typ: 'namen'; readonly namen: readonly string[] }
  /** Only the teacher's device: a new child at an iPad, another name, another iPad, no iPad, out of the lesson. */
  | { readonly typ: 'kindNeu'; readonly name: string; readonly geraet: string }
  | { readonly typ: 'kindUmbenennen'; readonly kind: string; readonly name: string }
  | { readonly typ: 'kindSetzen'; readonly kind: string; readonly geraet: string }
  | { readonly typ: 'kindVerlaesst'; readonly kind: string }
  | { readonly typ: 'kindWeg'; readonly kind: string }
  /**
   * About a running task: `aufgabe` = which one (an iPad may only change its own), `karte` = the card the device
   * showed when tapped, `leser` = who read it there (a child's id, `null` = nobody; a tap in
   * flight while the teacher gives the card to another child must not count for that child) — left out, not checked.
   */
  | { readonly typ: 'weiter'; readonly aufgabe: string; readonly karte: number; readonly leser?: string | null }
  | { readonly typ: 'zurueck'; readonly aufgabe: string; readonly karte: number; readonly leser?: string | null }
  /** „Vorgelesen ✓“ („Erst zuhören“). */
  | { readonly typ: 'vorgelesen'; readonly aufgabe: string; readonly karte: number; readonly leser?: string | null }
  /** A reaction chosen in a story (0 = A, 1 = B …). */
  | { readonly typ: 'waehlen'; readonly aufgabe: string; readonly karte: number; readonly option: number; readonly leser?: string | null }
  /** „Ich lese!“: a child at the asking iPad grabs the card („Schnappen“). */
  | { readonly typ: 'schnappen'; readonly aufgabe: string; readonly karte: number; readonly kind: string }
  /** Only the teacher's device: the order from the next card on; a card for another child (`null`: back to the order / open). */
  | { readonly typ: 'reihe'; readonly aufgabe: string; readonly reihe: readonly string[] }
  | { readonly typ: 'vergeben'; readonly aufgabe: string; readonly karte: number; readonly kind: string | null };

/** What the host sends: its state to all, a refusal to the device `an`. */
export type HostNachricht =
  | { readonly typ: 'stand'; readonly stand: Stand }
  | { readonly typ: 'abgelehnt'; readonly an: string; readonly fehler: string };

export type Gelesen<T> = { readonly ok: true; readonly nachricht: T } | { readonly ok: false; readonly fehler: string };

/** What the host does after a message: its state then, and the texts to send into the room. */
export interface Antwort {
  readonly stand: Stand;
  readonly senden: readonly string[];
}

/** What a device does with a message from the room. */
export type Empfang =
  /** A newer state: show it. */
  | { readonly art: 'stand'; readonly stand: Stand }
  /** The host refused a request of this device: show why. */
  | { readonly art: 'abgelehnt'; readonly fehler: string }
  /** An older or the same state, a refusal for another device, another device's request. */
  | { readonly art: 'nichts' }
  /** Unreadable, or not from this lesson's host. */
  | { readonly art: 'fehler'; readonly fehler: string };

type Roh = Record<string, unknown>;
type AnfrageTyp = Anfrage['typ'];
type Felder<T extends AnfrageTyp> = Omit<Extract<Anfrage, { typ: T }>, 'typ'>;
type Pruefer<T> = (x: unknown) => x is T;

const istObjekt = (x: unknown): x is Roh => typeof x === 'object' && x !== null && !Array.isArray(x);
const istText = (x: unknown): x is string => typeof x === 'string';
const istJaNein = (x: unknown): x is boolean => typeof x === 'boolean';
const istKarte = (x: unknown): x is number => ganzeZahl(x, 0, MAX_KARTEN);
const istOption = (x: unknown): x is number => ganzeZahl(x, 0, MAX_OPTIONEN - 1);
const istGrund = (x: unknown): x is string => typeof x === 'string' && x !== '' && x.length <= MAX_GRUND;
const istNamen = (x: unknown): x is readonly string[] =>
  Array.isArray(x) && x.length <= MAX_TEILNEHMER && (x as readonly unknown[]).every(istText);
const istKindIds = (x: unknown): x is readonly string[] =>
  Array.isArray(x) && x.length <= MAX_TEILNEHMER && (x as readonly unknown[]).every(istKindId);
const istKindOderNiemand = (x: unknown): x is string | null => x === null || istKindId(x);
const istLeser = (x: unknown): x is string | null | undefined => x === undefined || istKindOderNiemand(x);

/** The fields of every request besides `typ`, each with its check — a new request is one more line here. */
const ANFRAGEN: { readonly [T in AnfrageTyp]: { readonly [F in keyof Felder<T>]-?: Pruefer<Felder<T>[F]> } } = {
  hallo: { name: istText },
  namen: { namen: istNamen },
  kindNeu: { name: istText, geraet: istKennung },
  kindUmbenennen: { kind: istKindId, name: istText },
  kindSetzen: { kind: istKindId, geraet: istKennung },
  kindVerlaesst: { kind: istKindId },
  kindWeg: { kind: istKindId },
  weiter: { aufgabe: istAufgabeId, karte: istKarte, leser: istLeser },
  zurueck: { aufgabe: istAufgabeId, karte: istKarte, leser: istLeser },
  vorgelesen: { aufgabe: istAufgabeId, karte: istKarte, leser: istLeser },
  waehlen: { aufgabe: istAufgabeId, karte: istKarte, option: istOption, leser: istLeser },
  schnappen: { aufgabe: istAufgabeId, karte: istKarte, kind: istKindId },
  reihe: { aufgabe: istAufgabeId, reihe: istKindIds },
  vergeben: { aufgabe: istAufgabeId, karte: istKarte, kind: istKindOderNiemand },
};
const istAnfrageTyp = (x: unknown): x is AnfrageTyp => typeof x === 'string' && Object.hasOwn(ANFRAGEN, x);

/** A field only if the message has it itself — never one inherited from Object.prototype. */
const feld = (o: Roh, name: string): unknown => (Object.hasOwn(o, name) ? o[name] : undefined);
const genau = (o: Roh, felder: readonly string[]) =>
  Object.keys(o).length === felder.length && felder.every((f) => Object.hasOwn(o, f));
const kurz = (text: string) => ([...text].length > 20 ? `${[...text].slice(0, 20).join('')}…` : text);

function objektLesen(text: string, max: number): Roh | string {
  if (text.length > max) return `Nachricht zu groß (${text.length} Zeichen, höchstens ${max}).`;
  try {
    const x: unknown = JSON.parse(text);
    return istObjekt(x) ? x : 'Nachricht ist kein Objekt.';
  } catch {
    return 'Nachricht nicht lesbar (kein JSON).';
  }
}

export function anfrageText(anfrage: Anfrage): string {
  return JSON.stringify(anfrage);
}

/** A request as it reaches the host: exactly one of the known ones, or refused with the reason. */
export function anfrageLesen(text: string): Gelesen<Anfrage> {
  const o = objektLesen(text, MAX_ANFRAGE);
  if (typeof o === 'string') return { ok: false, fehler: o };
  const typ = feld(o, 'typ');
  if (!istAnfrageTyp(typ)) return { ok: false, fehler: 'Unbekannte Anfrage.' };
  const felder: Readonly<Record<string, (x: unknown) => boolean>> = ANFRAGEN[typ];
  const fremd = Object.keys(o).find((f) => f !== 'typ' && !Object.hasOwn(felder, f));
  if (fremd !== undefined) return { ok: false, fehler: `Unbekanntes Feld „${kurz(fremd)}“.` };
  const falsch = Object.entries(felder).find(([f, pruefen]) => !pruefen(feld(o, f)));
  if (falsch) return { ok: false, fehler: `Feld „${falsch[0]}“ fehlt oder stimmt nicht.` };
  return { ok: true, nachricht: o as Anfrage };
}

const NUR_HOST: ReadonlySet<AnfrageTyp> = new Set(['kindNeu', 'kindUmbenennen', 'kindSetzen', 'kindVerlaesst', 'kindWeg', 'reihe', 'vergeben']);

/**
 * The host applies a request of device `vonGeraet` (the sender as the room names it). Besides „hallo“ only
 * devices in the lesson may ask; an iPad only says which names are stored on it — who sits where, under which
 * name, the teacher's device decides — and so do the order of a task and who reads a card.
 * A request about a task names it; an iPad may only change the task it takes part in (the
 * rights of `darfBlaettern`, per task). `ablauf` = the steps of an exercise from the data.
 */
export function anwenden(stand: Stand, anfrage: Anfrage, vonGeraet: string, ablauf?: Ablauf): Ergebnis {
  if (anfrage.typ === 'hallo') return geraetDazu(stand, { id: vonGeraet, name: anfrage.name });
  if (!geraetMitId(stand, vonGeraet)) return { ok: false, fehler: NICHT_IN_DER_STUNDE };
  if (NUR_HOST.has(anfrage.typ) && !istGastgeber(stand, vonGeraet)) return { ok: false, fehler: NUR_LEHRERGERAET };
  if ('leser' in anfrage && anfrage.leser !== undefined) {
    const jetzt = leserBei(stand, anfrage.karte, anfrage.aufgabe);
    if ((jetzt?.id ?? null) !== anfrage.leser) {
      return { ok: false, fehler: jetzt ? `Diese Karte hat jetzt ${jetzt.name}.` : 'Diese Karte hat gerade niemand.' };
    }
  }
  switch (anfrage.typ) {
    case 'namen':
      return namenAmGeraet(stand, vonGeraet, anfrage.namen);
    case 'kindNeu':
      return kindNeu(stand, anfrage.name, anfrage.geraet);
    case 'kindUmbenennen':
      return kindUmbenennen(stand, anfrage.kind, anfrage.name);
    case 'kindSetzen':
      return kindSetzen(stand, anfrage.kind, anfrage.geraet);
    case 'kindVerlaesst':
      return kindVerlaesst(stand, anfrage.kind);
    case 'kindWeg':
      return kindWeg(stand, anfrage.kind);
    case 'weiter':
      return weiter(stand, vonGeraet, anfrage.karte, ablauf, anfrage.aufgabe);
    case 'zurueck':
      return zurueck(stand, vonGeraet, anfrage.karte, anfrage.aufgabe);
    case 'vorgelesen':
      return vorgelesen(stand, vonGeraet, anfrage.karte, anfrage.aufgabe);
    case 'waehlen':
      return ablauf
        ? waehlen(stand, vonGeraet, anfrage.karte, anfrage.option, ablauf, anfrage.aufgabe)
        : { ok: false, fehler: 'Hier gibt es nichts zu wählen.' };
    case 'schnappen':
      return schnappen(stand, vonGeraet, anfrage.kind, anfrage.karte, anfrage.aufgabe);
    case 'reihe':
      return reiheAendern(stand, anfrage.reihe, anfrage.aufgabe);
    case 'vergeben':
      return karteVergeben(stand, anfrage.karte, anfrage.kind, anfrage.aufgabe);
  }
}

/** The host's state as it goes to every device. */
export function standText(stand: Stand): string {
  return JSON.stringify({ typ: 'stand', stand });
}

/** Why the host refused a request — meant for device `an` only. */
export function abgelehntText(an: string, fehler: string): string {
  const grund = fehler.length > MAX_GRUND ? `${fehler.slice(0, MAX_GRUND - 1)}…` : fehler;
  return JSON.stringify({ typ: 'abgelehnt', an, fehler: grund });
}

const STAND = ['kennung', 'version', 'geraete', 'kinder', 'sitzt', 'aufgaben'];
const EINTRAG = ['id', 'name'];
const LAUF = ['aufgabe', 'id', 'level', 'karten', 'seed', 'karte', 'reihe', 'wahlen', 'zuhoeren', 'vorgelesen', 'modus', 'vergeben', 'rundeAb'];
const KARTE_TEXT = /^(0|[1-9][0-9]{0,2})$/;

/** A device or a child — both are an id and a name. */
interface Eintrag {
  readonly id: string;
  readonly name: string;
}

/** Devices or children: ids by their rule, names as the host keeps them, none twice. */
function eintraege(x: unknown, istId: (x: unknown) => x is string, max: number, was: string): Eintrag[] | string {
  if (!Array.isArray(x) || x.length > max) return `${was} fehlen oder sind zu viele.`;
  const roh: readonly unknown[] = x;
  const liste: Eintrag[] = [];
  for (const [i, e] of roh.entries()) {
    const eintrag = istObjekt(e) && genau(e, EINTRAG) ? e : undefined;
    const id = eintrag?.id;
    const name = eintrag?.name;
    if (!istId(id) || !istName(name)) return `${was}: Eintrag ${i + 1} ungültig.`;
    if (liste.some((q) => q.id === id || gleicherName(q.name, name))) return `${was}: Eintrag ${i + 1} doppelt.`;
    liste.push({ id, name });
  }
  return liste;
}

/** Every seat: a child of the lesson at a device of the lesson — never at the teacher's device (the first). */
function plaetze(x: unknown, kinder: readonly Eintrag[], geraete: readonly Eintrag[]): Record<string, string> | string {
  if (!istObjekt(x)) return 'Sitzplätze fehlen.';
  const sitzt: [string, string][] = [];
  for (const [kindId, geraetId] of Object.entries(x)) {
    const bekannt = kinder.some((k) => k.id === kindId) && geraete.slice(1).some((g) => g.id === geraetId);
    if (typeof geraetId !== 'string' || !bekannt) return 'Sitzplatz mit unbekanntem Kind oder Gerät.';
    sitzt.push([kindId, geraetId]);
  }
  return Object.fromEntries(sitzt);
}

/** Readers set by hand: card (as text, below `karten`) → a child id; at most MAX_VERGEBEN. */
function vergebenLesen(x: unknown, karten: number): Record<string, string> | undefined {
  if (!istObjekt(x)) return undefined;
  const eintraege = Object.entries(x);
  if (eintraege.length > MAX_VERGEBEN) return undefined;
  for (const [k, id] of eintraege) if (!KARTE_TEXT.test(k) || Number(k) >= karten || !istKindId(id)) return undefined;
  return Object.fromEntries(eintraege) as Record<string, string>;
}

function lauf(x: unknown): LaufendeUebung | string {
  if (!istObjekt(x) || !genau(x, LAUF)) return 'Übung ungültig.';
  const { aufgabe, id, level, karten, seed, karte, reihe, wahlen, zuhoeren, vorgelesen: gelesen, modus } = x;
  if (!istAufgabeId(aufgabe)) return 'Kennung der Aufgabe ungültig.';
  if (!istKennung(id) || !ganzeZahl(karten, 1, MAX_KARTEN) || !ganzeZahl(seed, 0, MAX_SEED)) return 'Übung ungültig.';
  if (!ganzeZahl(level, 0, MAX_LEVEL)) return 'Level der Übung ungültig.';
  if (!ganzeZahl(karte, 0, karten)) return 'Karte der Übung ungültig.';
  // A child of the order may have been taken out of the lesson since — it drops out (stunde.ts) — but an id
  // stands there once at most, and never more of them than children can be.
  if (!Array.isArray(reihe) || reihe.length === 0 || reihe.length > MAX_TEILNEHMER) return 'Reihenfolge der Übung ungültig.';
  const ids: readonly unknown[] = reihe;
  if (!ids.every(istKindId) || new Set(ids).size !== ids.length) return 'Reihenfolge der Übung ungültig.';
  if (!Array.isArray(wahlen) || wahlen.length > MAX_WAHLEN || !wahlen.every(istOption)) return 'Wahlen der Übung ungültig.';
  if (!istJaNein(zuhoeren) || !istJaNein(gelesen)) return 'Übung ungültig.';
  if (!MODI.includes(modus as Modus)) return 'Art der Aufgabe ungültig.';
  const vergeben = vergebenLesen(x.vergeben, karten);
  if (!vergeben) return 'Vergebene Karten ungültig.';
  if (!ganzeZahl(x.rundeAb, 0, karten)) return 'Runde der Übung ungültig.';
  return {
    aufgabe,
    id,
    level,
    karten,
    seed,
    karte,
    reihe: [...(ids as string[])],
    wahlen: [...wahlen],
    zuhoeren,
    vorgelesen: gelesen,
    modus: modus as Modus,
    vergeben,
    rundeAb: x.rundeAb,
  };
}

/**
 * The running tasks: each read strictly, no id twice, a child in one task at most, and — the rule the host
 * keeps — no iPad in two tasks.
 */
function aufgabenLesen(x: unknown, sitzt: Readonly<Record<string, string>>): LaufendeUebung[] | string {
  if (!Array.isArray(x) || x.length > MAX_AUFGABEN) return 'Aufgaben fehlen oder sind zu viele.';
  const liste: LaufendeUebung[] = [];
  const kinder = new Set<string>();
  const geraete = new Set<string>();
  for (const roh of x as readonly unknown[]) {
    const u = lauf(roh);
    if (typeof u === 'string') return u;
    if (liste.some((v) => v.aufgabe === u.aufgabe)) return 'Eine Aufgabe steht doppelt da.';
    if (u.reihe.some((id) => kinder.has(id))) return 'Ein Kind steht in zwei Aufgaben.';
    const hier = new Set(u.reihe.flatMap((id) => (Object.hasOwn(sitzt, id) ? [sitzt[id] as string] : [])));
    if ([...hier].some((g) => geraete.has(g))) return 'Ein Gerät ist in zwei Aufgaben.';
    for (const id of u.reihe) kinder.add(id);
    for (const g of hier) geraete.add(g);
    liste.push(u);
  }
  return liste;
}

function standPruefen(x: unknown): Stand | string {
  if (!istObjekt(x) || !genau(x, STAND)) return 'Felder fehlen oder sind fremd.';
  const { kennung, version } = x;
  if (!istKennung(kennung)) return 'Kennung ungültig.';
  if (!ganzeZahl(version, 1, Number.MAX_SAFE_INTEGER)) return 'Version ungültig.';
  const geraete = eintraege(x.geraete, istKennung, MAX_GERAETE, 'Geräte');
  if (typeof geraete === 'string') return geraete;
  const [erstes, ...andere] = geraete;
  if (!erstes) return 'Das Lehrergerät fehlt.';
  const kinder = eintraege(x.kinder, istKindId, MAX_TEILNEHMER, 'Kinder');
  if (typeof kinder === 'string') return kinder;
  const sitzt = plaetze(x.sitzt, kinder, geraete);
  if (typeof sitzt === 'string') return sitzt;
  const aufgaben = aufgabenLesen(x.aufgaben, sitzt);
  if (typeof aufgaben === 'string') return aufgaben;
  return { kennung, version, geraete: [erstes, ...andere], kinder, sitzt, aufgaben };
}

/** A host message as it reaches a device, read strictly: a state must keep every rule the host keeps. */
export function hostNachrichtLesen(text: string): Gelesen<HostNachricht> {
  const o = objektLesen(text, MAX_STAND);
  if (typeof o === 'string') return { ok: false, fehler: o };
  if (o.typ === 'stand' && genau(o, ['typ', 'stand'])) {
    const stand = standPruefen(o.stand);
    return typeof stand === 'string'
      ? { ok: false, fehler: `Stand ungültig: ${stand}` }
      : { ok: true, nachricht: { typ: 'stand', stand } };
  }
  if (o.typ === 'abgelehnt' && genau(o, ['typ', 'an', 'fehler'])) {
    const { an, fehler } = o;
    if (istKennung(an) && istGrund(fehler)) return { ok: true, nachricht: { typ: 'abgelehnt', an, fehler } };
  }
  return { ok: false, fehler: 'Unbekannte oder unvollständige Nachricht.' };
}

/**
 * What the host does with a text device `von` sent into the room: a request is applied — the state goes to
 * all when it changed, and after every „hallo“ so the device catches up — a refusal goes back to the sender.
 * The host's own messages (and any other host message) are no requests and are passed over.
 */
export function gastgeberEmpfaengt(stand: Stand, text: string, von: string, ablauf?: Ablauf): Antwort {
  if (istGastgeber(stand, von) || !istKennung(von)) return { stand, senden: [] };
  const a = anfrageLesen(text);
  if (!a.ok) return { stand, senden: hostNachrichtLesen(text).ok ? [] : [abgelehntText(von, a.fehler)] };
  // The teacher's device names an iPad when it takes it on (its greeting): an iPad in the lesson cannot rename itself
  // (else it could file its pronunciation reports under „dieses Gerät“, the host's own).
  const bekannt = a.nachricht.typ === 'hallo' ? geraetMitId(stand, von) : undefined;
  if (bekannt && a.nachricht.typ === 'hallo' && bekannt.name !== a.nachricht.name) {
    return { stand, senden: [abgelehntText(von, 'Den Namen dieses iPads gibt das Lehrergerät.')] };
  }
  const r = anwenden(stand, a.nachricht, von, ablauf);
  if (!r.ok) return { stand, senden: [abgelehntText(von, r.fehler)] };
  const senden = r.stand !== stand || a.nachricht.typ === 'hallo' ? [standText(r.stand)] : [];
  return { stand: r.stand, senden };
}

/**
 * What device `ich` does with a text `von` sent into the room. A state counts only from the host it names —
 * once a lesson shows, from that same host — and only when it is newer than the shown one or belongs to a
 * lesson the host opened anew (other `kennung`); an older or equal one is dropped. A refusal counts when it
 * is meant for this device and comes from its host (from anyone before the first state: a refused „hallo“).
 */
export function geraetEmpfaengt(bisher: Stand | undefined, text: string, von: string, ich: string): Empfang {
  const r = hostNachrichtLesen(text);
  if (!r.ok) return anfrageLesen(text).ok ? { art: 'nichts' } : { art: 'fehler', fehler: r.fehler };
  const host = bisher?.geraete[0].id;
  if (host !== undefined && host !== von) return { art: 'fehler', fehler: FREMDER_GASTGEBER };
  const n = r.nachricht;
  if (n.typ === 'abgelehnt') return n.an === ich ? { art: 'abgelehnt', fehler: n.fehler } : { art: 'nichts' };
  if (n.stand.geraete[0].id !== von) return { art: 'fehler', fehler: FREMDER_GASTGEBER };
  if (bisher && bisher.kennung === n.stand.kennung && n.stand.version <= bisher.version) return { art: 'nichts' };
  return { art: 'stand', stand: n.stand };
}
