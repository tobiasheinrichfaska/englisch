import { MAX_NAME, MAX_TEILNEHMER, nameHinzufuegen, nameSauber } from '../uebungen/runde';
import { AM_LEHRERGERAET, type Ergebnis, FALSCHE_ZEICHEN, type Geraet, type Kind, MAX_GERAETE, type Name, type Stand, UNBEKANNTES_GERAET, UNBEKANNTES_KIND, aufgabeName, gleicherName, istKennung, ja, nein, normal } from './typen';
import { aufgabeDesKindes, aufgabeVon, geraetMitId, geraetVon, istGastgeber, kindMitId, kinderAn } from './abfragen';
import { geaendert, sitzOhne } from './aenderung';
import { aufgabeOhne } from './aufgaben';

export function geraeteName(andere: readonly Geraet[], eingabe: string): Name {
  const name = normal(eingabe);
  if (name === '') return { ok: false, fehler: 'Bitte einen Namen für das Gerät eintippen.' };
  if ([...name].length > MAX_NAME) return { ok: false, fehler: `Höchstens ${MAX_NAME} Zeichen für den Gerätenamen.` };
  if (!nameSauber(name)) return { ok: false, fehler: FALSCHE_ZEICHEN };
  if (andere.some((g) => gleicherName(g.name, name))) {
    return { ok: false, fehler: `Ein Gerät „${name}“ gibt es schon – bitte einen anderen Namen.` };
  }
  return { ok: true, name };
}

/** A child's name by the rules of a round on one device (`nameHinzufuegen`), and nothing invisible. */
export function kindName(kinder: readonly Kind[], eingabe: string): Name {
  const r = nameHinzufuegen(kinder.map((k) => k.name), eingabe);
  if (!r.ok) return r;
  const name = r.namen.at(-1) ?? '';
  return { ok: true, name };
}

/** A device a child may sit at: one of the lesson, never the teacher's device. */
export function kinderGeraet(stand: Stand, geraetId: string): string | undefined {
  if (!geraetMitId(stand, geraetId)) return UNBEKANNTES_GERAET;
  return istGastgeber(stand, geraetId) ? AM_LEHRERGERAET : undefined;
}

/** Opens a lesson on the host; `kennung` is new (random) for every opening. */
export function stundeNeu(gastgeber: Geraet, kennung: string): Ergebnis {
  if (!istKennung(kennung)) return nein('Die Stunde braucht eine gültige Kennung.');
  if (!istKennung(gastgeber.id)) return nein('Ungültige Gerätekennung.');
  const g = geraeteName([], gastgeber.name);
  if (!g.ok) return g;
  return ja({
    kennung,
    version: 1,
    geraete: [{ id: gastgeber.id, name: g.name }],
    kinder: [],
    sitzt: {},
    aufgaben: [],
  });
}

/** Why no further device fits into the lesson, if so — asked before an iPad is taken on. */
export function keinPlatz(stand: Stand): string | undefined {
  return stand.geraete.length >= MAX_GERAETE ? `Mehr als ${MAX_GERAETE} Geräte gehen nicht.` : undefined;
}

/** A device joins („hallo“). The same device again keeps its place; only a new name changes the state. */
export function geraetDazu(stand: Stand, geraet: Geraet): Ergebnis {
  if (!istKennung(geraet.id)) return nein('Ungültige Gerätekennung.');
  const g = geraeteName(stand.geraete.filter((x) => x.id !== geraet.id), geraet.name);
  if (!g.ok) return g;
  const bekannt = geraetMitId(stand, geraet.id);
  if (bekannt?.name === g.name) return ja(stand);
  if (bekannt) {
    const [erstes, ...andere] = stand.geraete;
    const umbenannt = (x: Geraet): Geraet => (x.id === geraet.id ? { id: x.id, name: g.name } : x);
    return ja(geaendert(stand, { geraete: [umbenannt(erstes), ...andere.map(umbenannt)] }));
  }
  const voll = keinPlatz(stand);
  if (voll) return nein(voll);
  return ja(geaendert(stand, { geraete: [...stand.geraete, { id: geraet.id, name: g.name }] }));
}

/** A device leaves (or the host takes it out); its children are then without a device. The host stays. */
export function geraetWeg(stand: Stand, geraetId: string): Ergebnis {
  const [erstes, ...andere] = stand.geraete;
  if (erstes.id === geraetId) return nein('Das Lehrergerät bleibt bis zum Ende in der Stunde.');
  if (!andere.some((g) => g.id === geraetId)) return nein(UNBEKANNTES_GERAET);
  return ja(
    geaendert(stand, {
      geraete: [erstes, ...andere.filter((g) => g.id !== geraetId)],
      sitzt: sitzOhne(stand.sitzt, (_, g) => g === geraetId),
    }),
  );
}

/**
 * The next child id: one more than any id the lesson knows — also those a task still names after the child
 * was taken out, so a new child never takes over another's turns. `auch` names further ids to count
 * (children taken out earlier in the same change).
 */
export function neueKindId(stand: Stand, auch: readonly string[] = []): string {
  const ids = [...auch, ...stand.kinder.map((k) => k.id), ...stand.aufgaben.flatMap((u) => [...u.reihe, ...Object.values(u.vergeben)])];
  return `k${Math.max(0, ...ids.map((id) => Number(id.slice(1)))) + 1}`;
}

/** A new child at the end of the list; with `anGeraet` it sits there at once (never at the teacher's device). */
export function kindNeu(stand: Stand, name: string, anGeraet?: string, auch: readonly string[] = []): Ergebnis {
  const k = kindName(stand.kinder, name);
  if (!k.ok) return k;
  const grund = anGeraet === undefined ? undefined : kinderGeraet(stand, anGeraet);
  if (grund) return nein(grund);
  const id = neueKindId(stand, auch);
  return ja(
    geaendert(stand, {
      kinder: [...stand.kinder, { id, name: k.name }],
      sitzt: anGeraet === undefined ? stand.sitzt : { ...stand.sitzt, [id]: anGeraet },
    }),
  );
}

/** The host gives a child another name (by the same rules; the same name in other case is fine). */
export function kindUmbenennen(stand: Stand, kindId: string, name: string): Ergebnis {
  const kind = kindMitId(stand, kindId);
  if (!kind) return nein(UNBEKANNTES_KIND);
  const k = kindName(stand.kinder.filter((x) => x.id !== kindId), name);
  if (!k.ok) return k;
  if (k.name === kind.name) return ja(stand);
  return ja(geaendert(stand, { kinder: stand.kinder.map((x) => (x.id === kindId ? { id: x.id, name: k.name } : x)) }));
}

/**
 * The host seats a child at a device — also straight from another device. A child of one task cannot sit
 * down at an iPad that does another (an iPad shows one task at most).
 */
export function kindSetzen(stand: Stand, kindId: string, geraetId: string): Ergebnis {
  const kind = kindMitId(stand, kindId);
  if (!kind) return nein(UNBEKANNTES_KIND);
  const grund = kinderGeraet(stand, geraetId);
  if (grund) return nein(grund);
  if (geraetVon(stand, kindId)?.id === geraetId) return ja(stand);
  const eigene = aufgabeDesKindes(stand, kindId);
  const dort = aufgabeVon(stand, geraetId);
  if (eigene && dort && eigene !== dort) {
    const name = geraetMitId(stand, geraetId)?.name ?? geraetId;
    return nein(`${name} macht schon ${aufgabeName(dort.aufgabe)} – ${kind.name} gehört zu ${aufgabeName(eigene.aufgabe)}.`);
  }
  return ja(geaendert(stand, { sitzt: { ...stand.sitzt, [kindId]: geraetId } }));
}

/** „Verlässt das Gerät“: the child is then without a device until the host seats it again. */
export function kindVerlaesst(stand: Stand, kindId: string): Ergebnis {
  const kind = kindMitId(stand, kindId);
  if (!kind) return nein(UNBEKANNTES_KIND);
  if (!geraetVon(stand, kindId)) return nein(`„${kind.name}“ sitzt gerade an keinem Gerät.`);
  return ja(geaendert(stand, { sitzt: sitzOhne(stand.sitzt, (k) => k === kindId) }));
}

/** The host takes a child out of the lesson; it also drops out of a running task's order (`aufgabeOhne`). */
export function kindWeg(stand: Stand, kindId: string): Ergebnis {
  if (!kindMitId(stand, kindId)) return nein(UNBEKANNTES_KIND);
  return ja(
    geaendert(stand, {
      kinder: stand.kinder.filter((k) => k.id !== kindId),
      sitzt: sitzOhne(stand.sitzt, (k) => k === kindId),
      aufgaben: stand.aufgaben.map((u) => aufgabeOhne(stand, u, kindId)),
    }),
  );
}

/**
 * `name` cut down (whole characters as the eye sees them, so no emoji sequence or accent is split) until it and
 * `ende` fit into MAX_NAME code points together.
 */
function gekuerzt(name: string, ende: string): string {
  const platz = MAX_NAME - [...ende].length;
  if ([...name].length <= platz) return name;
  const teile: string[] =
    typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name), (t) => t.segment) : [...name];
  let kurz = '';
  for (const t of teile) {
    if ([...kurz].length + [...t].length > platz) break;
    kurz += t;
  }
  return normal(kurz);
}

/**
 * A name for a child the device brought whose name another child of the lesson already has: „Mia (iPad 2)“.
 * A long name is shortened so the addition still fits (the real name would be refused for its length otherwise).
 */
export function freierName(stand: Stand, name: string, geraet: Geraet): string | undefined {
  for (const ende of [` (${geraet.name})`, ` ${geraet.name}`]) {
    const basis = gekuerzt(name, ende);
    if (basis === '') continue;
    const vorschlag = `${basis}${ende}`;
    if (kindName(stand.kinder, vorschlag).ok) return normal(vorschlag);
  }
  // Last resort: the first „Kind n“ no child has („Kind 3“ may have been typed by hand). Bounded: among
  // kinder.length + 1 numbers from there one is free, unless the lesson is full (then nobody can be added at all).
  for (let n = stand.kinder.length + 1; n <= 2 * stand.kinder.length + 1; n += 1) {
    if (kindName(stand.kinder, `Kind ${n}`).ok) return `Kind ${n}`;
  }
  return undefined;
}

/**
 * The names stored on a device (when it joins, and when „Namen ändern“ changes them there): afterwards exactly
 * these children sit at it. A child of that name already at it stays; one without a device sits down there;
 * a name another device has comes as „Mia (iPad 2)“ for the host to rename; the device's other children leave
 * it (without a task they leave the lesson, so a renamed child leaves no orphan; one in a task stays, without
 * a device). Never at the teacher's device. A name that breaks the rules
 * (too long, invisible characters) refuses the whole list.
 */
export function namenAmGeraet(stand: Stand, geraetId: string, namen: readonly string[]): Ergebnis {
  const grund = kinderGeraet(stand, geraetId);
  if (grund) return nein(grund);
  const geraet = geraetMitId(stand, geraetId);
  if (!geraet) return nein(UNBEKANNTES_GERAET);
  const gewollt = namen.map(normal);
  // Ids of the children before any leaver goes: a new child never takes the id of a child that left in this call.
  const vorher = stand.kinder.map((k) => k.id);
  // The leavers go first: a leaver in no task leaves the lesson before new names are added, so a swap in a
  // full lesson (one name for one) fits; one in a task stays in the lesson, without a device, and keeps counting.
  const gehen = kinderAn(stand, geraetId).filter((k) => !gewollt.some((n) => gleicherName(k.name, n)));
  let s = stand;
  if (gehen.length > 0) {
    const weg = (k: string) => gehen.some((x) => x.id === k);
    const loeschen = new Set(gehen.filter((k) => !aufgabeDesKindes(stand, k.id)).map((k) => k.id));
    s = geaendert(stand, {
      kinder: stand.kinder.filter((k) => !loeschen.has(k.id)),
      sitzt: sitzOhne(stand.sitzt, weg),
    });
  }
  const bleiben = new Set<string>();
  for (const name of gewollt) {
    const gleich = s.kinder.find((k) => gleicherName(k.name, name));
    const platz = gleich && geraetVon(s, gleich.id);
    if (gleich && (bleiben.has(gleich.id) || platz?.id === geraetId)) {
      bleiben.add(gleich.id);
      continue;
    }
    if (gleich && !platz) {
      const r = kindSetzen(s, gleich.id, geraetId);
      if (!r.ok) return r;
      s = r.stand;
      bleiben.add(gleich.id);
      continue;
    }
    const frei = gleich ? freierName(s, name, geraet) : name;
    if (frei === undefined) return nein(`Mehr als ${MAX_TEILNEHMER} Personen gehen nicht.`);
    const r = kindNeu(s, frei, geraetId, vorher);
    if (!r.ok) return r;
    s = r.stand;
    const neu = s.kinder.at(-1);
    if (neu) bleiben.add(neu.id);
  }
  return ja(s === stand ? stand : { ...s, version: stand.version + 1 });
}
