// „Klingt falsch?“ — a clip that sounds wrong is reported where it is heard.
// Each report names the text, its clip and where it was heard; the teacher's device collects them
// (its own and those of the iPads in the lesson) and gives them out as one text to copy for whoever maintains the app.
// Pure: storage (io/meldungen.ts) and the screens use these.

export interface Meldung {
  /** The text read aloud — what the maintainer looks up in sprechtexte.json. */
  readonly text: string;
  /** Its clip in vorlesen/ (`<sha1>.mp3`), or '' when unknown. */
  readonly datei: string;
  /** Where it was heard, e.g. „Rechnen › Plus · Level 3“ ('' when unknown). */
  readonly wo: string;
  /** Who heard it: „dieses Gerät“ or the iPad's name in the lesson. */
  readonly von: string;
  /** When it was last reported (ms since 1970). */
  readonly zeit: number;
  /** How often this text was reported from this device. */
  readonly anzahl: number;
}

export const MAX_MELDUNGEN = 200;
/** Lines kept per device that sent them: one iPad cannot push the others' reports out (regression). */
export const MAX_JE_GERAET = 30;
/** What a device calls its own reports. */
export const EIGENES = 'dieses Gerät';
export const MAX_TEXT = 300;
const MAX_WO = 120;
const MAX_VON = 40;
const DATEI = /^(?:[0-9a-f]{40}\.mp3)?$/;
// Control characters and lone surrogates would travel unseen to the copied text.
const UNSICHTBAR = /[\p{Cc}\p{Cs}]/u;

const sauber = (x: unknown, max: number): x is string =>
  typeof x === 'string' && [...x].length <= max && !UNSICHTBAR.test(x);

/** One report as it arrives (from storage or from an iPad): strict, or undefined. */
export function meldungLesen(x: unknown): Meldung | undefined {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return undefined;
  const o = x as Record<string, unknown>;
  if (Object.keys(o).length !== 6) return undefined;
  const { text, datei, wo, von, zeit, anzahl } = o;
  if (!sauber(text, MAX_TEXT) || text.trim() === '' || typeof datei !== 'string' || !DATEI.test(datei)) return undefined;
  if (!sauber(wo, MAX_WO) || !sauber(von, MAX_VON) || von.trim() === '') return undefined;
  if (typeof zeit !== 'number' || !Number.isSafeInteger(zeit) || zeit < 0) return undefined;
  if (typeof anzahl !== 'number' || !Number.isSafeInteger(anzahl) || anzahl < 1 || anzahl > 999) return undefined;
  return { text, datei, wo, von, zeit, anzahl };
}

/** The stored list: anything that is not a report is dropped, at most MAX_MELDUNGEN, newest first. */
export function meldungenLesen(x: unknown): Meldung[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((m) => meldungLesen(m) ?? []).sort((a, b) => b.zeit - a.zeit).slice(0, MAX_MELDUNGEN);
}

/**
 * A new report on top. The same text from the same device again counts up (and moves to the top) instead of
 * a second line. An iPad keeps at most MAX_JE_GERAET lines (its oldest falls off); beyond MAX_MELDUNGEN the oldest
 * line of an iPad goes first, this device's own only when there is no other. A report that breaks the rules leaves
 * the list as it is.
 */
export function meldungDazu(liste: readonly Meldung[], neu: Omit<Meldung, 'anzahl'> & { readonly anzahl?: number }): Meldung[] {
  const gleich = liste.find((m) => m.text === neu.text && m.von === neu.von);
  const m = meldungLesen({ ...neu, anzahl: Math.min(999, (gleich?.anzahl ?? 0) + (neu.anzahl ?? 1)) });
  if (!m) return [...liste];
  const neue = [m, ...liste.filter((x) => x !== gleich)];
  const ohne = new Set(m.von === EIGENES ? [] : neue.filter((x) => x.von === m.von).slice(MAX_JE_GERAET));
  const ergebnis = neue.filter((x) => !ohne.has(x));
  while (ergebnis.length > MAX_MELDUNGEN) {
    // The oldest iPad line — never the one just added; this device's own oldest when there is none.
    let weg = ergebnis.length - 1;
    for (let i = ergebnis.length - 1; i >= 1; i -= 1) {
      if (ergebnis[i]?.von !== EIGENES) {
        weg = i;
        break;
      }
    }
    ergebnis.splice(weg, 1);
  }
  return ergebnis;
}

const zwei = (n: number) => String(n).padStart(2, '0');

/** „DD.MM. hh:mm“ in the device's time. */
export function zeitText(ms: number): string {
  const d = new Date(ms);
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}. ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/**
 * What the copy button says: „copied“ only while the copied text is still the whole list (reports from iPads
 * keep coming in, and „Liste leeren“ deletes them), and a refused clipboard is said.
 */
export function kopierStand(text: string, versuch: { readonly text: string; readonly ok: boolean } | undefined): 'offen' | 'kopiert' | 'von-hand' {
  if (!versuch || versuch.text !== text) return 'offen';
  return versuch.ok ? 'kopiert' : 'von-hand';
}

/** The whole list as one text to copy and hand to the maintainer — one line per report. */
export function meldungenText(liste: readonly Meldung[]): string {
  const zeilen = liste.map((m) =>
    [
      `„${m.text}“`,
      m.datei ? `Datei ${m.datei}` : 'Datei unbekannt',
      m.wo || 'Ort unbekannt',
      m.von,
      ...(m.anzahl > 1 ? [`${m.anzahl}×`] : []),
      zeitText(m.zeit),
    ].join(' · '),
  );
  return [`Gemeldete Aussprachen – englisch (${liste.length})`, ...zeilen].join('\n');
}

/** After a tap „Klingt falsch?“ is locked this long (repeated taps send one report). */
export const SPERRE_MS = 1000;

/** True once `abstand` ms have passed since `letzter`; a negative difference (clock set back) counts as passed. */
export const abstandErreicht = (letzter: number, jetzt: number, abstand: number): boolean => {
  const d = jetzt - letzter;
  return d < 0 || d >= abstand;
};

/** True while the last tap (`letzter`, ms) is less than SPERRE_MS ago. */
export function gesperrt(letzter: number, jetzt: number): boolean {
  return !abstandErreicht(letzter, jetzt, SPERRE_MS);
}
