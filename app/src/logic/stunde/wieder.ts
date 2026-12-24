// Reloading must not lose the lesson. Without
// a server a reloaded page has no way back to the others by itself, so: the host keeps its lesson on the device
// and restores it; an iPad keeps who it was („iPad 2“ of this lesson) and claims that place again when it joins
// anew — its children stay seated meanwhile. For an easier way back
// the host also keeps each iPad's identity (logic/netz/identitaet.ts), and an iPad keeps the
// standing place the host sent it (`Rueckweg`): with it the iPad comes back by itself, without any code.
// Pure: what is stored is read strictly, old entries are dropped.
import { gleicheIdentitaet, identitaetLesen, identitaetText, type Identitaet } from '../netz/identitaet';
import { hostNachrichtLesen, standText } from './nachrichten';
import { ganzeZahl, gleicherName, istKennung, istName, normal, type Ablauf, type Geraet, type LaufendeUebung, type Stand } from './stunde';
import { istPlatzCode, type Verbindungsnachricht } from './verbindung';

/** After this long a stored lesson or device place counts as gone (far longer than a lesson). */
export const MAX_ALTER_MS = 6 * 60 * 60 * 1000;
/**
 * The host's version after a reload: the stored one may be older than the last one broadcast (a write that failed),
 * and an iPad drops a state with a version not above its own. The jump is far above what unsaved changes could add.
 */
export const VERSION_SPRUNG = 1000;
export const nachNeustart = (stand: Stand): Stand => ({ ...stand, version: Math.min(Number.MAX_SAFE_INTEGER, stand.version + VERSION_SPRUNG) });

/** iPads are named „iPad 1“ … „iPad 99“ (verbindung.ts). */
export const MAX_IPADS = 99;

/** Who this iPad was in which lesson. */
export interface Ausweis {
  readonly kennung: string;
  readonly ich: string;
  readonly name: string;
  readonly gastgeber: string;
  readonly zeit: number;
}

/** The host's lesson as it keeps it on the device. */
export interface Sicherung {
  readonly stand: Stand;
  /** How many iPads it numbered so far („iPad 3“ comes next) — never counts back. */
  readonly zaehler: number;
  readonly zeit: number;
  /**
   * Each iPad's identity from its first answer (device id → identity), absent when none is known: the host can make
   * its rejoin code after a reload.
   */
  readonly ipads?: ReadonlyMap<string, Identitaet>;
}

/** The standing place the host keeps for this iPad, as it sent it over the live channel: the way back without a code. */
export interface Rueckweg {
  /** The lesson (`Stand.kennung`): it counts only together with the iPad's Ausweis of the same lesson. */
  readonly kennung: string;
  /** The rejoin code, base64url (verbindung.ts `istPlatzCode`). */
  readonly code: string;
  readonly zeit: number;
}

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** A clock set back a little must not drop a stored lesson: a timestamp this far ahead of now still counts. */
export const UHR_TOLERANZ_MS = 5 * 60 * 1000;
const frisch = (zeit: unknown, jetzt: number): zeit is number =>
  typeof zeit === 'number' && Number.isFinite(zeit) && zeit <= jetzt + UHR_TOLERANZ_MS && jetzt - zeit <= MAX_ALTER_MS;

export function ausweisLesen(x: unknown, jetzt: number): Ausweis | undefined {
  if (!istObjekt(x) || Object.keys(x).length !== 5) return undefined;
  const { kennung, ich, name, gastgeber, zeit } = x;
  if (!istKennung(kennung) || !istKennung(ich) || !istKennung(gastgeber) || !frisch(zeit, jetzt)) return undefined;
  if (typeof name !== 'string' || !/^iPad \d{1,2}$/.test(name)) return undefined;
  return { kennung, ich, name, gastgeber, zeit };
}

/**
 * The identities kept with a lesson: only iPads of that lesson; a broken entry is dropped on its own (that iPad then
 * joins with the two codes again) — the lesson itself is not lost for it.
 */
function ipadsLesen(x: unknown, stand: Stand): Map<string, Identitaet> | undefined {
  const ipads = new Map<string, Identitaet>();
  if (x === undefined) return ipads; // stored in the older format
  if (!istObjekt(x)) return undefined;
  const [, ...andere] = stand.geraete;
  for (const [id, wert] of Object.entries(x)) {
    const identitaet = identitaetLesen(wert);
    if (identitaet && andere.some((g) => g.id === id)) ipads.set(id, identitaet);
  }
  return ipads;
}

/**
 * A stored lesson of an older version may hold a name the rules of today refuse (not NFC, marks only, twice after
 * NFC). Such a name is made right on its own — composed, else replaced by „Kind n“ / „iPad n“ (the entry keeps
 * its id, so seats and tasks stay) — instead of dropping the whole lesson with all its places. Everything else
 * is left as stored and then judged strictly.
 */
function namenRetten(stand: unknown): unknown {
  if (!istObjekt(stand)) return stand;
  const bearbeitet: Record<string, unknown> = { ...stand };
  for (const [feld, ersatz] of [['geraete', 'iPad'], ['kinder', 'Kind']] as const) {
    const liste = stand[feld];
    if (!Array.isArray(liste)) continue;
    const eintraege: readonly unknown[] = liste;
    const vergeben: string[] = [];
    bearbeitet[feld] = eintraege.map((e, i) => {
      if (!istObjekt(e) || typeof e.name !== 'string') return e;
      let name = normal(e.name);
      if (feld === 'geraete' && i === 0 && !istName(name)) name = 'Lehrergerät';
      for (let n = i + 1; !istName(name) || vergeben.some((v) => gleicherName(v, name)); n++) name = `${ersatz} ${n}`;
      vergeben.push(name);
      return { ...e, name };
    });
  }
  return bearbeitet;
}

/** A stored lesson only if its state keeps every rule a device would check (nachrichten.ts). */
export function sicherungLesen(x: unknown, jetzt: number): Sicherung | undefined {
  if (!istObjekt(x) || !frisch(x.zeit, jetzt)) return undefined;
  const felder = Object.keys(x);
  // Three fields in the older format, the identities as the fourth.
  if (felder.length !== (felder.includes('ipads') ? 4 : 3)) return undefined;
  let text: string;
  try {
    text = JSON.stringify({ typ: 'stand', stand: namenRetten(x.stand) });
  } catch {
    return undefined;
  }
  const r = hostNachrichtLesen(text);
  if (!r.ok || r.nachricht.typ !== 'stand') return undefined;
  const stand = r.nachricht.stand;
  if (!ganzeZahl(x.zaehler, stand.geraete.length - 1, MAX_IPADS)) return undefined;
  const ipads = ipadsLesen(x.ipads, stand);
  if (!ipads) return undefined;
  return { stand, zaehler: x.zaehler, zeit: x.zeit, ...(ipads.size > 0 ? { ipads } : {}) };
}

/**
 * Whether a task still fits this device's exercise data: its exercise and level exist, the steps built from its
 * seed and choices are as many as it counts, and every choice it made is still there. A lesson stored before a
 * publication may hold a task the new data no longer have (an exercise renamed, a level shortened): restored as it
 * was, the host and every up-to-date iPad would show „Bitte die Seite neu laden“, and a reload brings it back.
 */
export function aufgabePasst(u: LaufendeUebung, ablauf: Ablauf): boolean {
  const schritte = ablauf(u.id, u.level, u.seed, u.wahlen);
  if (!schritte || schritte.length !== u.karten) return false;
  return schritte.filter((s) => s.art === 'wahl' && s.gewaehlt !== undefined).length === u.wahlen.length;
}

/**
 * A restored lesson without the tasks that no longer fit (`aufgabePasst`): they end as if the teacher had ended
 * them — the devices of such a task work on as normal; names, devices and seats stay. `beendet`: the tasks dropped.
 * The version is not raised here — the restore raises it anyway (`nachNeustart`), so every iPad takes the state.
 */
export function passendeAufgaben(stand: Stand, ablauf: Ablauf): { readonly stand: Stand; readonly beendet: readonly LaufendeUebung[] } {
  const beendet = stand.aufgaben.filter((u) => !aufgabePasst(u, ablauf));
  return beendet.length === 0 ? { stand, beendet } : { stand: { ...stand, aufgaben: stand.aufgaben.filter((u) => !beendet.includes(u)) }, beendet };
}

export function sicherungText(s: Sicherung): string {
  const [, ...andere] = s.stand.geraete;
  const ipads = Object.fromEntries(
    andere.flatMap((g) => {
      const i = s.ipads?.get(g.id);
      return i ? [[g.id, identitaetText(i)]] : [];
    }),
  );
  const mit = Object.keys(ipads).length > 0 ? { ipads } : {};
  return JSON.stringify({ stand: JSON.parse(standText(s.stand)).stand, zaehler: s.zaehler, zeit: s.zeit, ...mit });
}

export function rueckwegLesen(x: unknown, jetzt: number): Rueckweg | undefined {
  if (!istObjekt(x) || Object.keys(x).length !== 3) return undefined;
  const { kennung, code, zeit } = x;
  return istKennung(kennung) && istPlatzCode(code) && frisch(zeit, jetzt) ? { kennung, code, zeit } : undefined;
}

/** The way back of this iPad's place — only one of the same lesson as its Ausweis. */
export const rueckwegFuer = (ausweis: Ausweis | undefined, weg: Rueckweg | undefined): Rueckweg | undefined =>
  ausweis && weg && weg.kennung === ausweis.kennung ? weg : undefined;

/** What an iPad says first on a new connection: who it was in which lesson — or nothing, as a new iPad. */
export const anmeldung = (ausweis: Ausweis | undefined): Verbindungsnachricht =>
  ausweis ? { t: 'anmelden', id: ausweis.ich, kennung: ausweis.kennung } : { t: 'anmelden' };

/**
 * Whether an iPad sends the names stored on it, decided with the host's first state: only into a lesson it was
 * not part of yet. Coming back, the host's state is right — the teacher may have renamed, moved or taken out
 * a child meanwhile (regression).
 */
export const namenSenden = (vorher: Pick<Ausweis, 'kennung' | 'ich'> | undefined, kennung: string, ich: string): boolean =>
  vorher?.kennung !== kennung || vorher.ich !== ich;

/**
 * Whether the host took over the names an iPad sent: it answers all or nothing, so after a state with
 * names sent, the iPad must sit with some of them. Until then the iPad keeps its stored names and does not
 * count them as handed over (else a refused list would be deleted at the next reconnect).
 */
export const namenUebernommen = (gesendet: readonly string[], hier: readonly string[]): boolean =>
  gesendet.length === 0 || hier.length > 0;

/** A name the host gave as a last resort when no better one fitted: „Kind 2“. */
const NOTNAME = /^Kind \d+$/;

/**
 * The names a device remembers for itself: what the host shows at it (`hier`), except that a „Kind n“ the host
 * made up for a child whose real name it could not keep stands for the stored name nobody at the device has any
 * more (in order). So a refused long name is not lost from the device; a name the teacher chose by hand differs
 * from the pattern or from the stored ones and is taken over as it is.
 */
export function namenMerken(gespeichert: readonly string[], hier: readonly string[]): string[] {
  const vermisst = gespeichert.filter((g) => !hier.some((h) => gleicherName(g, h) || h.startsWith(`${g} (`)));
  return hier.map((h) => {
    if (!NOTNAME.test(h) || gespeichert.some((g) => gleicherName(g, h))) return h;
    return vermisst.shift() ?? h;
  });
}

/**
 * The place an iPad claims when it joins again: its old device of this lesson — if the lesson is the same and
 * the device is still in it (not the host). A connection that still seems to hold it is taken over: after a
 * reload the old one may need many seconds to count as closed. Else (undefined) it is a new iPad.
 */
export function wiederkehrer(stand: Stand, anspruch: { readonly id?: string | undefined; readonly kennung?: string | undefined }): Geraet | undefined {
  const { id, kennung } = anspruch;
  if (!id || kennung !== stand.kennung) return undefined;
  const [, ...andere] = stand.geraete;
  return andere.find((g) => g.id === id);
}

/**
 * A bare claim of a seat (a join by invitation, no standing place) counts only for an iPad that proves to be the
 * one the host knows for that id: its stored identity is missing (host reloaded, first join) or equals the joining
 * channel's. Else the claim is dropped and the joiner becomes a new iPad — the real one stays untouched.
 */
export function anspruchPruefen<T extends { readonly id?: string | undefined }>(
  anspruch: T,
  bekannt: Identitaet | undefined,
  gegenueber: Identitaet | undefined,
): T | Record<string, never> {
  if (!bekannt) return anspruch;
  return gegenueber && gleicheIdentitaet(bekannt, gegenueber) ? anspruch : {};
}
