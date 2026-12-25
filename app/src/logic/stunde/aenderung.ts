import { type Aenderung, type LaufendeUebung, RUECKBLICK, type Stand, VORAUS } from './typen';
import { festerLeser, runde, rundeOffen } from './abfragen';

/**
 * After every change: a task keeps the readers set by hand near its current card only (RUECKBLICK back,
 * VORAUS ahead), and with „Schnappen“ the one child who has not read in this round gets an open card by itself
 * (so that nobody is left out).
 */
export function geordnet(stand: Stand, u: LaufendeUebung): LaufendeUebung {
  // „Schnappen“: the round's first card moves on when a round ended; a round that lasted RUECKBLICK cards ends (the
  // readers it walks are always kept, and `vergeben` stays within MAX_VERGEBEN). Going back does not take it along: that
  // round is over, and who has read since waits when the cards come again (regression: one card back and forward began
  // the round anew) — only not past the cards whose readers are kept (VORAUS ahead).
  let anfang = u.modus === 'schnappen' ? Math.min(runde(stand, u).anfang, u.karte + VORAUS + 1) : u.rundeAb;
  if (u.modus === 'schnappen' && u.karte - anfang > RUECKBLICK) anfang = u.karte;
  // Never past the last step: a new choice may shorten the steps (`karten`), and no device takes such a state.
  anfang = Math.min(anfang, u.karten);
  const fern = (k: string) => Number(k) < u.karte - RUECKBLICK || Number(k) > u.karte + VORAUS || Number(k) >= u.karten;
  // A child taken out of the lesson holds no card any more: it goes back to the order, or is open again.
  const weg = (k: string) => !stand.kinder.some((x) => x.id === u.vergeben[k]);
  const faellt = (k: string) => fern(k) || weg(k);
  let neu = Object.keys(u.vergeben).some(faellt)
    ? { ...u, vergeben: Object.fromEntries(Object.entries(u.vergeben).filter(([k]) => !faellt(k))) }
    : u;
  // Its reader is gone: whoever takes the current card reads it anew.
  if (neu.vorgelesen && festerLeser(u, u.karte) !== undefined && weg(String(u.karte))) neu = { ...neu, vorgelesen: false };
  if (anfang !== neu.rundeAb) neu = { ...neu, rundeAb: anfang };
  if (neu.modus === 'schnappen' && neu.karte < neu.karten && festerLeser(neu, neu.karte) === undefined) {
    const offen = rundeOffen(stand, neu);
    if (offen.length === 1 && offen[0]) neu = { ...neu, vergeben: { ...neu.vergeben, [neu.karte]: offen[0].id } };
  }
  return neu;
}

export const geaendert = (stand: Stand, aenderung: Aenderung): Stand => {
  const s = { ...stand, ...aenderung, version: stand.version + 1 };
  const aufgaben = s.aufgaben.map((u) => geordnet(s, u));
  return aufgaben.every((u, i) => u === s.aufgaben[i]) ? s : { ...s, aufgaben };
};

/** The state with task `neu` in the place of the task of the same id. */
export const mitAufgabe = (stand: Stand, neu: LaufendeUebung): Stand =>
  geaendert(stand, { aufgaben: stand.aufgaben.map((u) => (u.aufgabe === neu.aufgabe ? neu : u)) });

export const sitzOhne = (sitzt: Stand['sitzt'], weg: (kindId: string, geraetId: string) => boolean): Stand['sitzt'] =>
  Object.fromEntries(Object.entries(sitzt).filter(([kindId, geraetId]) => !weg(kindId, geraetId)));
