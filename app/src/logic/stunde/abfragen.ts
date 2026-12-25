import { type Geraet, KEINE_AUFGABE, KEINE_UEBUNG, type Kind, type LaufendeUebung, type Platz, type Stand, WELCHE_AUFGABE, ganzeZahl } from './typen';

export function gastgeber(stand: Stand): Geraet {
  return stand.geraete[0];
}

export function istGastgeber(stand: Stand, geraetId: string): boolean {
  return stand.geraete[0].id === geraetId;
}

export function geraetMitId(stand: Stand, id: string): Geraet | undefined {
  return stand.geraete.find((g) => g.id === id);
}

export function kindMitId(stand: Stand, id: string): Kind | undefined {
  return stand.kinder.find((k) => k.id === id);
}

/** The device a child sits at, if any. */
export function geraetVon(stand: Stand, kindId: string): Geraet | undefined {
  const id = Object.hasOwn(stand.sitzt, kindId) ? stand.sitzt[kindId] : undefined;
  return id === undefined ? undefined : geraetMitId(stand, id);
}

/** The children at a device, in the order they were registered. */
export function kinderAn(stand: Stand, geraetId: string): readonly Kind[] {
  return stand.kinder.filter((k) => geraetVon(stand, k.id)?.id === geraetId);
}

export function ohneGeraet(stand: Stand): readonly Kind[] {
  return stand.kinder.filter((k) => geraetVon(stand, k.id) === undefined);
}

export function aufgabeMitId(stand: Stand, aufgabe: string): LaufendeUebung | undefined {
  return stand.aufgaben.find((u) => u.aufgabe === aufgabe);
}

/** The children of a task that are still in the lesson, in the order of its turns. */
export function aktuelleReihe(stand: Stand, u: LaufendeUebung): readonly Kind[] {
  return u.reihe.flatMap((id) => kindMitId(stand, id) ?? []);
}

/** The children of a task (still in the lesson, in the order of its turns) — whether they sit at a device or not. */
export function kinderDerAufgabe(stand: Stand, aufgabe: string): readonly Kind[] {
  const u = aufgabeMitId(stand, aufgabe);
  return u ? aktuelleReihe(stand, u) : [];
}

/** The iPads a task runs on: where a child of its order sits — in the order they joined. */
export function geraeteDerAufgabe(stand: Stand, aufgabe: string): readonly Geraet[] {
  const u = aufgabeMitId(stand, aufgabe);
  if (!u) return [];
  const ids = new Set(aktuelleReihe(stand, u).flatMap((k) => geraetVon(stand, k.id)?.id ?? []));
  return stand.geraete.filter((g) => ids.has(g.id));
}

/** The task an iPad takes part in — one at most (a child of its order sits there); never the teacher's device. */
export function aufgabeVon(stand: Stand, geraetId: string): LaufendeUebung | undefined {
  if (istGastgeber(stand, geraetId)) return undefined;
  return stand.aufgaben.find((u) => aktuelleReihe(stand, u).some((k) => geraetVon(stand, k.id)?.id === geraetId));
}

/** The task a child is in (its id stands in the order), if any. */
export function aufgabeDesKindes(stand: Stand, kindId: string): LaufendeUebung | undefined {
  return stand.aufgaben.find((u) => u.reihe.includes(kindId));
}

/** Which task is meant: the named one; else the device's own; else the only one that runs. */
export function welche(stand: Stand, aufgabe?: string, geraetId?: string): LaufendeUebung | undefined {
  if (aufgabe !== undefined) return aufgabeMitId(stand, aufgabe);
  const eigene = geraetId === undefined ? undefined : aufgabeVon(stand, geraetId);
  return eigene ?? (stand.aufgaben.length === 1 ? stand.aufgaben[0] : undefined);
}

/** The same as `welche` for a change: the task, or why there is none to change. */
export function aufgabeFuer(stand: Stand, geraetId: string | undefined, aufgabe?: string): LaufendeUebung | string {
  const u = welche(stand, aufgabe, geraetId);
  if (u) return u;
  if (aufgabe !== undefined) return KEINE_AUFGABE;
  return stand.aufgaben.length === 0 ? KEINE_UEBUNG : WELCHE_AUFGABE;
}

/** The smallest free task id: a1, a2 … */
export function neueAufgabeId(stand: Stand): string {
  for (let n = 1; ; n += 1) if (!aufgabeMitId(stand, `a${n}`)) return `a${n}`;
}

/**
 * The order of the turns for the chosen children: alternating between the devices (in the order they joined),
 * at each device its children in the order they were registered — Mia (iPad 1), Tom (iPad 2), Lea (iPad 1) …
 * Children without a device (or unknown ids) are left out.
 */
export function reiheFuer(stand: Stand, kindIds: readonly string[]): readonly string[] {
  const gewaehlt = new Set(kindIds);
  const jeGeraet = stand.geraete
    .slice(1)
    .map((g) => kinderAn(stand, g.id).filter((k) => gewaehlt.has(k.id)))
    .filter((liste) => liste.length > 0);
  const reihe: string[] = [];
  const laengste = Math.max(0, ...jeGeraet.map((l) => l.length));
  for (let i = 0; i < laengste; i += 1) {
    for (const liste of jeGeraet) {
      const kind = liste[i];
      if (kind) reihe.push(kind.id);
    }
  }
  return reihe;
}

/**
 * The children chosen for the next task on the teacher's device: every child at an iPad that takes part in no
 * task (further tasks go to the iPads that are free) except the unticked.
 */
export function ausgewaehlt(stand: Stand, abgewaehlt: ReadonlySet<string>): readonly string[] {
  return stand.geraete
    .slice(1)
    .filter((g) => !aufgabeVon(stand, g.id))
    .flatMap((g) => kinderAn(stand, g.id).map((k) => k.id).filter((id) => !abgewaehlt.has(id)));
}

/**
 * The unticked children that are still in the lesson. A child id may come back for another child
 * (`neueKindId`), so a mark of a child taken out must not stay.
 */
export function abgewaehltBereinigt(stand: Stand, abgewaehlt: ReadonlySet<string>): ReadonlySet<string> {
  const da = new Set(stand.kinder.map((k) => k.id));
  const rest = [...abgewaehlt].filter((id) => da.has(id));
  return rest.length === abgewaehlt.size ? abgewaehlt : new Set(rest);
}

/** The reader a card was given by hand (`vergeben`), if any. */
export function festerLeser(u: LaufendeUebung, karte: number): string | undefined {
  const k = String(karte);
  return Object.hasOwn(u.vergeben, k) ? u.vergeben[k] : undefined;
}

export function leserIn(stand: Stand, u: LaufendeUebung, karte: number): Kind | undefined {
  if (!ganzeZahl(karte, 0, u.karten - 1)) return undefined;
  const fest = festerLeser(u, karte);
  if (fest !== undefined) return kindMitId(stand, fest);
  if (u.modus !== 'reihum') return undefined;
  const r = aktuelleReihe(stand, u);
  return r.length > 0 ? r[karte % r.length] : undefined;
}

export function platzIn(stand: Stand, u: LaufendeUebung, karte: number): Platz | undefined {
  const kind = leserIn(stand, u, karte);
  const geraet = kind && geraetVon(stand, kind.id);
  return kind && geraet ? { kind, geraet } : undefined;
}

/**
 * Who reads card `karte` of a task — given by hand first (`vergeben`), else by the order („Reihum“); when
 * grabbing nobody until a child grabbed it. Whether the child sits at a device or not.
 */
export function leserBei(stand: Stand, karte: number, aufgabe?: string): Kind | undefined {
  const u = welche(stand, aufgabe);
  return u ? leserIn(stand, u, karte) : undefined;
}

/** Who has card `karte`, and where; none outside the cards or when that child sits at no device. */
export function dranBei(stand: Stand, karte: number, aufgabe?: string): Platz | undefined {
  const u = welche(stand, aufgabe);
  return u ? platzIn(stand, u, karte) : undefined;
}

/** Who reads the current card („Jetzt liest: Mia“); for the next one: `dranBei(stand, karte + 1)`. */
export function dran(stand: Stand, aufgabe?: string): Platz | undefined {
  const u = welche(stand, aufgabe);
  return u ? platzIn(stand, u, u.karte) : undefined;
}

/** „Du bist dran, Mia!“ on this device (in its own task) — elsewhere „Mia liest“. */
export function duBistDran(stand: Stand, geraetId: string, aufgabe?: string): boolean {
  const u = welche(stand, aufgabe, geraetId);
  return u !== undefined && platzIn(stand, u, u.karte)?.geraet.id === geraetId;
}

/** A device shows a running task when one of the task's children sits at it — the host steers all of them. */
export function imAuftrag(stand: Stand, geraetId: string): boolean {
  return istGastgeber(stand, geraetId) ? stand.aufgaben.length > 0 : aufgabeVon(stand, geraetId) !== undefined;
}

export function darf(stand: Stand, u: LaufendeUebung, geraetId: string): boolean {
  return istGastgeber(stand, geraetId) || platzIn(stand, u, u.karte)?.geraet.id === geraetId;
}

/** Turning the cards: the host and the device of the child whose turn it is. */
export function darfBlaettern(stand: Stand, geraetId: string, aufgabe?: string): boolean {
  const u = welche(stand, aufgabe, geraetId);
  return u !== undefined && darf(stand, u, geraetId);
}

/**
 * „Schnappen“: the current round — the card it began with (`rundeAb`, kept by the task) and who of the task has read
 * since — counting the children of the task at a device (taken out of the lesson or without a device they do not
 * count); when everyone has read once a new round begins.
 */
export function runde(stand: Stand, u: LaufendeUebung): { readonly anfang: number; readonly offen: readonly Kind[] } {
  const zaehlen = aktuelleReihe(stand, u).filter((k) => geraetVon(stand, k.id));
  const ids = new Set(zaehlen.map((k) => k.id));
  let anfang = u.rundeAb;
  let gelesen = new Set<string>();
  for (let k = anfang; k < u.karte; k += 1) {
    const id = festerLeser(u, k);
    if (id === undefined || !ids.has(id)) continue;
    gelesen.add(id);
    if (gelesen.size === ids.size) {
      gelesen = new Set();
      anfang = k + 1;
    }
  }
  return { anfang, offen: zaehlen.filter((k) => !gelesen.has(k.id)) };
}

/** „Schnappen“: who of a task may still read in this round. */
export const rundeOffen = (stand: Stand, u: LaufendeUebung): readonly Kind[] => runde(stand, u).offen;

/** The children who may grab the current card now („Ich lese!“) — none when it is taken, or the task goes round. */
export function schnappenDarf(stand: Stand, aufgabe?: string): readonly Kind[] {
  const u = welche(stand, aufgabe);
  if (!u || u.modus !== 'schnappen' || u.karte >= u.karten || festerLeser(u, u.karte) !== undefined) return [];
  return rundeOffen(stand, u);
}

/**
 * Whether this device has a „Ich lese!“ for the current card: a child of the task sits at it and may still grab
 * (`schnappenDarf`). Never the host — it turns the cards, it does not grab them (the same rule as the bar, `Fuss`).
 */
export function kannSchnappen(stand: Stand, geraetId: string, aufgabe?: string): boolean {
  if (istGastgeber(stand, geraetId)) return false;
  const darf = schnappenDarf(stand, aufgabe);
  return kinderAn(stand, geraetId).some((k) => darf.some((x) => x.id === k.id));
}

/**
 * „Reihum“: whose turn card `karte` is by the order `reihe` (the children still in the lesson, never empty). The
 * order counts from `rundeAb` on; the cards before have their readers written down in `vergeben`. From `rundeAb` on
 * an entry there is a card given by hand: it goes over the order and does not change whose turn it was.
 */
export function turnusLeser(u: LaufendeUebung, reihe: readonly string[], karte: number): string {
  return (karte < u.rundeAb ? festerLeser(u, karte) : undefined) ?? (reihe[karte % reihe.length] as string);
}

/**
 * „Reihum“: the order from the next card on — who reads next first (the teacher moves children up and down in it).
 * Also after going back behind a new order: first the readers written down for the next cards, then the order.
 */
export function naechsteReihe(stand: Stand, aufgabe?: string): readonly Kind[] {
  const u = welche(stand, aufgabe);
  if (!u || u.modus !== 'reihum') return [];
  const r = aktuelleReihe(stand, u).map((k) => k.id);
  const ids = new Set<string>();
  for (let k = u.karte + 1; ids.size < r.length; k += 1) ids.add(turnusLeser(u, r, k));
  return [...ids].flatMap((id) => kindMitId(stand, id) ?? []);
}
