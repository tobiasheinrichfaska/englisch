// Writing a story in turns: each child in turn types either a description or what a character says.
// The story lives only on this
// device (io/geschichte.ts) and is never read aloud — there is no MP3 for typed text, and no device voice
// ever speaks.

export const MAX_TEXT = 200;
export const MAX_EINTRAEGE = 80;

export type Eintrag =
  | { readonly art: 'beschreibung'; readonly text: string; readonly von: string }
  | { readonly art: 'rede'; readonly figur: string; readonly text: string; readonly von: string };

export type EintragErgebnis = { readonly ok: true; readonly eintrag: Eintrag } | { readonly ok: false; readonly fehler: string };

const sauber = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The chosen speaker only while still among the story's characters (one removed on the start page is no longer chosen). */
export function gueltigeFigur(figur: string | undefined, figuren: readonly string[]): string | undefined {
  return figur !== undefined && figuren.includes(figur) ? figur : undefined;
}

/** Speech without a character: refused by `eintragPruefen`, answered by a tap on one. */
export const WER_SAGT_DAS = 'Wer sagt das? Bitte eine Figur antippen.';

/** A line typed in: trimmed, not empty, not too long; speech needs one of the story's characters. */
export function eintragPruefen(
  art: Eintrag['art'],
  eingabe: string,
  von: string,
  figur: string | undefined,
  figuren: readonly string[],
): EintragErgebnis {
  const text = sauber(eingabe);
  if (text === '') return { ok: false, fehler: 'Bitte zuerst etwas auf Englisch schreiben.' };
  if ([...text].length > MAX_TEXT) return { ok: false, fehler: `Höchstens ${MAX_TEXT} Zeichen – lieber zwei kurze Sätze.` };
  if (art === 'beschreibung') return { ok: true, eintrag: { art, text, von } };
  if (!figur || !figuren.includes(figur)) return { ok: false, fehler: WER_SAGT_DAS };
  return { ok: true, eintrag: { art, figur, text, von } };
}

/** The story with one more line (never more than MAX_EINTRAEGE: the oldest stay, the new one is refused). */
export function anhaengen(geschichte: readonly Eintrag[], eintrag: Eintrag): readonly Eintrag[] {
  return geschichte.length >= MAX_EINTRAEGE ? geschichte : [...geschichte, eintrag];
}

/** The line taken into the story, or why not: a full story keeps what was typed and says so. */
export function uebernehmen(
  geschichte: readonly Eintrag[],
  eintrag: Eintrag,
): { readonly ok: true; readonly eintraege: readonly Eintrag[] } | { readonly ok: false; readonly fehler: string } {
  if (geschichte.length >= MAX_EINTRAEGE) {
    return { ok: false, fehler: `Die Geschichte ist voll (${MAX_EINTRAEGE} Teile). Bitte „Geschichte beenden“.` };
  }
  return { ok: true, eintraege: anhaengen(geschichte, eintrag) };
}

/**
 * „Letzten Teil zurücknehmen“ on the story stored now: only the line the page shows last goes. When another tab has
 * changed the story since, its lines stay.
 */
export function ohneLetzten(gespeichert: readonly Eintrag[], gezeigt: readonly Eintrag[]): readonly Eintrag[] {
  const gleich = gespeichert.length === gezeigt.length && JSON.stringify(gespeichert.at(-1)) === JSON.stringify(gezeigt.at(-1));
  return gleich ? gespeichert.slice(0, -1) : gespeichert;
}

/**
 * A starter or a word tapped into the text: „It is …“ adds „It is “ — only what stands before the „…“, so
 * „Where is …?“ adds „Where is “ and the child types the rest with its question mark (regression:
 * it added „Where is ? “); a word gets a space before it if needed.
 */
export function einfuegen(text: string, stueck: string): string {
  const luecke = stueck.indexOf('…');
  const teil = (luecke >= 0 ? stueck.slice(0, luecke) : stueck).trim();
  if (teil === '') return text;
  const davor = text === '' || /\s$/.test(text) ? text : `${text} `;
  return `${davor}${teil}${luecke >= 0 ? ' ' : ''}`;
}

/** How a line reads in the story: speech with the character's name and quotes. */
export function zeileAlsText(eintrag: Eintrag): string {
  return eintrag.art === 'rede' ? `${eintrag.figur}: “${eintrag.text}”` : eintrag.text;
}

export interface Gespeichert {
  readonly figuren: readonly string[];
  readonly eintraege: readonly Eintrag[];
}

/** Who wrote the lines of a stored story (each name once), whatever its characters are. */
export function schreiberLesen(gespeichert: unknown): readonly string[] {
  const zeilen = (gespeichert as { eintraege?: unknown } | null | undefined)?.eintraege;
  if (!Array.isArray(zeilen)) return [];
  const von = zeilen.map((z) => (z as { von?: unknown } | null)?.von).filter((v): v is string => typeof v === 'string');
  return [...new Set(von)];
}

/** A stored story, read with the typing rules: unknown characters and broken lines drop out. */
export function geschichteLesen(gespeichert: unknown, bekannt: readonly string[]): Gespeichert {
  if (typeof gespeichert !== 'object' || gespeichert === null) return { figuren: [], eintraege: [] };
  const roh = gespeichert as Record<string, unknown>;
  const figuren = Array.isArray(roh.figuren) ? bekannt.filter((f) => (roh.figuren as unknown[]).includes(f)) : [];
  const eintraege: Eintrag[] = [];
  for (const e of Array.isArray(roh.eintraege) ? roh.eintraege : []) {
    if (typeof e !== 'object' || e === null || eintraege.length >= MAX_EINTRAEGE) continue;
    const x = e as Record<string, unknown>;
    if ((x.art !== 'beschreibung' && x.art !== 'rede') || typeof x.text !== 'string' || typeof x.von !== 'string') continue;
    // A character taken out of the story later keeps what it said: lines are checked against all characters.
    const r = eintragPruefen(x.art, x.text, x.von, typeof x.figur === 'string' ? x.figur : undefined, bekannt);
    if (r.ok) eintraege.push(r.eintrag);
  }
  return { figuren, eintraege };
}
