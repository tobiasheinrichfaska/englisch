import type { AppDaten } from '../uebungen/typen';
import { rundenSchritte } from '../uebungen/runde';
import { rundenLevel } from './ablauf';

/**
 * Two iPads of one round can run different builds of the app (an old home-screen app after a publication): the
 * host sends the card number, this device builds the steps from its own bundled data. True when this device has
 * no step for the card the host shows, so the card cannot be drawn here.
 */
export function schrittFehlt(schritte: readonly unknown[], karte: number): boolean {
  return !Number.isInteger(karte) || karte < 0 || karte >= schritte.length;
}

/** Bottom padding of a full page: at least `mindestens` px, more under the home indicator of a notched device. */
export function unterRand(mindestens: number): string {
  return `max(${mindestens}px, env(safe-area-inset-bottom))`;
}

/** Per exercise id one fingerprint of ABDRUCK_LAENGE characters for each of its levels, in order. */
export type Abdruecke = Readonly<Record<string, string>>;
const ABDRUCK_LAENGE = 4;
const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const ABDRUECKE_WERT = /^(?:[A-Za-z0-9_-]{4}){1,50}$/;

/** The same text for the same content: keys in order (their order in the data says nothing), maps as lists. */
const inOrdnung = (_: string, v: unknown): unknown => {
  if (v instanceof Map) return [...(v as ReadonlyMap<unknown, unknown>)];
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return v;
  return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** 24 bits of FNV-1a as four characters: tells contents apart, protects nothing. */
function abdruck(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 24;
  return [18, 12, 6, 0].map((n) => ZEICHEN[(h >>> n) & 63]).join('');
}

const gemerkt = new WeakMap<AppDaten, Abdruecke>();
/**
 * What this build shows in a shared round, level by level: the cards and the steps one fixed seed picks from them
 * (another way of picking shows other cards too). Not the level's name or title: a new wording there changes no card.
 */
export function abdruecke(daten: AppDaten): Abdruecke {
  const da = gemerkt.get(daten);
  if (da) return da;
  const neu = Object.fromEntries(
    daten.bereiche.flatMap((b) => b.uebungen).map((u) => [
      u.id,
      u.level
        .map((_, i) => {
          const level = rundenLevel(daten, u.id, i);
          if (!level) return abdruck('');
          return abdruck(JSON.stringify([{ ...level, name: 0, nameTeile: 0, titel: 0 }, rundenSchritte(level, 1, [])], inOrdnung));
        })
        .join(''),
    ]),
  );
  gemerkt.set(daten, neu);
  return neu;
}

/** What the other side of a connection said about its data: its fingerprints, or 'alt' = an app from before them. */
export type FremdeDaten = Abdruecke | 'alt' | undefined;

/**
 * Whether the other device may show other cards of this level: 'anders' = its level differs, 'alt' = it is an older
 * app that cannot say. Undefined: the same cards, or nothing heard yet.
 */
export function andereKarten(eigene: Abdruecke, fremd: FremdeDaten, uebung: string, level: number): 'alt' | 'anders' | undefined {
  if (fremd === undefined || fremd === 'alt') return fremd;
  const von = (a: Abdruecke) => (Object.hasOwn(a, uebung) ? a[uebung]?.slice(level * ABDRUCK_LAENGE, (level + 1) * ABDRUCK_LAENGE) : undefined);
  return von(eigene) === von(fremd) ? undefined : 'anders';
}

/** Sent to an iPad with an app from before the fingerprints (it shows a refusal under its card). */
export const ALTES_IPAD_TEXT = 'Dieses iPad hat eine ältere App-Version. Die Karten können anders sein. Bitte die Seite neu laden.';
