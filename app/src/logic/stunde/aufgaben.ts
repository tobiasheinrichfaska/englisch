import { type Ablauf, type Ergebnis, KEINE_AUFGABE, type LaufendeUebung, MAX_AUFGABEN, MAX_KARTEN, MAX_LEVEL, MAX_SEED, MAX_WAHLEN, MODI, type Modus, RUECKBLICK, type Stand, UNBEKANNTES_KIND, VORAUS, aufgabeName, ganzeZahl, istKennung, ja, nein } from './typen';
import { aktuelleReihe, aufgabeFuer, aufgabeMitId, aufgabeVon, darf, festerLeser, geraetVon, istGastgeber, kindMitId, leserIn, neueAufgabeId, platzIn, reiheFuer, rundeOffen } from './abfragen';
import { geaendert, mitAufgabe } from './aenderung';

/**
 * The host gives a task to chosen children — whole devices or single children:
 * `kinder` = their ids. Only their devices show it; „Reihum“ the first child of the order (`reiheFuer`) reads
 * first, „Schnappen“ who grabs first. Several tasks run side by side, each device in one at
 * most: a child at an iPad that does another task is refused. `ersetzt` = a task this one replaces (keeps its
 * id: „Noch einmal“, „Nächstes Level“). `kartenAnzahl` = the steps of the level (a story: up to its first
 * choice), counted by the host.
 */
export function uebungStarten(
  stand: Stand,
  uebungId: string,
  kartenAnzahl: number,
  seed: number,
  mehr: {
    readonly level?: number;
    readonly zuhoeren?: boolean;
    readonly kinder: readonly string[];
    readonly modus?: Modus;
    readonly ersetzt?: string;
  },
): Ergebnis {
  const level = mehr.level ?? 0;
  const modus = mehr.modus ?? 'reihum';
  if (!istKennung(uebungId)) return nein('Diese Übung gibt es nicht.');
  if (!ganzeZahl(level, 0, MAX_LEVEL)) return nein('Dieses Level gibt es nicht.');
  if (!ganzeZahl(kartenAnzahl, 1, MAX_KARTEN)) return nein(`Eine Übung hat 1 bis ${MAX_KARTEN} Karten.`);
  if (!ganzeZahl(seed, 0, MAX_SEED)) return nein('Ungültiger Startwert für die Karten.');
  if (!MODI.includes(modus)) return nein('So kann eine Aufgabe nicht laufen.');
  const alt = mehr.ersetzt === undefined ? undefined : aufgabeMitId(stand, mehr.ersetzt);
  if (mehr.ersetzt !== undefined && !alt) return nein(KEINE_AUFGABE);
  const reihe = reiheFuer(stand, mehr.kinder);
  if (reihe.length === 0) return nein('Erst ein Kind an einem iPad auswählen.');
  for (const id of reihe) {
    const g = geraetVon(stand, id);
    const dort = g && aufgabeVon(stand, g.id);
    if (g && dort && dort !== alt) return nein(`${g.name} macht schon ${aufgabeName(dort.aufgabe)}.`);
  }
  if (!alt && stand.aufgaben.length >= MAX_AUFGABEN) return nein(`Mehr als ${MAX_AUFGABEN} Aufgaben auf einmal gehen nicht.`);
  const neu: LaufendeUebung = {
    aufgabe: alt?.aufgabe ?? neueAufgabeId(stand),
    id: uebungId,
    level,
    karten: kartenAnzahl,
    seed,
    karte: 0,
    reihe,
    wahlen: [],
    zuhoeren: mehr.zuhoeren === true,
    vorgelesen: false,
    modus,
    vergeben: {},
    rundeAb: 0,
  };
  return ja(geaendert(stand, { aufgaben: alt ? stand.aufgaben.map((u) => (u === alt ? neu : u)) : [...stand.aufgaben, neu] }));
}

/** A task ends on every device of it: they work on as normal; the other tasks run on. */
export function uebungBeenden(stand: Stand, aufgabe?: string): Ergebnis {
  const u = aufgabeFuer(stand, undefined, aufgabe);
  if (typeof u === 'string') return nein(u);
  return ja(geaendert(stand, { aufgaben: stand.aufgaben.filter((x) => x !== u) }));
}

/**
 * One card on — after the last one the task is done. Only the host and the device of the child whose
 * turn it is. `beiKarte` = the card the device showed when tapped: a second tap for the same
 * card (host and child at once) is refused instead of skipping a card. With „Erst zuhören“ the child's
 * device goes on only after „Vorgelesen ✓“ (the host may skip — also a card nobody grabbed); an open choice in
 * a story is chosen first (`ablauf` from the exercise data — without it no step is known as a choice).
 * `aufgabe`: which task (an iPad's own, or the host's only one when not named).
 */
export function weiter(stand: Stand, vonGeraet: string, beiKarte?: number, ablauf?: Ablauf, aufgabe?: string): Ergebnis {
  const u = aufgabeFuer(stand, vonGeraet, aufgabe);
  if (typeof u !== 'string' && u.karte < u.karten && darf(stand, u, vonGeraet) && (beiKarte === undefined || beiKarte === u.karte)) {
    const schritt = ablauf?.(u.id, u.level, u.seed, u.wahlen)?.[u.karte];
    // A secret card (Tabu) is never read out first — even a task stored or sent with „Erst zuhören“ goes on.
    const geheim = schritt?.art === 'karte' && schritt.geheim === true;
    if (u.zuhoeren && !u.vorgelesen && !geheim && !istGastgeber(stand, vonGeraet)) return nein('Erst „Vorgelesen ✓“ tippen.');
    if (schritt?.art === 'wahl' && schritt.gewaehlt === undefined) return nein('Erst eine Antwort wählen.');
  }
  return blaettern(stand, vonGeraet, 1, beiKarte, aufgabe);
}

/** One card back, by the same rules as `weiter`. */
export function zurueck(stand: Stand, vonGeraet: string, beiKarte?: number, aufgabe?: string): Ergebnis {
  return blaettern(stand, vonGeraet, -1, beiKarte, aufgabe);
}

/** Why `vonGeraet` may not `tun` on the current card of task `u` now (blättern, wählen …) — or undefined when it may. */
export function nichtErlaubt(stand: Stand, u: LaufendeUebung, vonGeraet: string, beiKarte: number | undefined, tun: string): string | undefined {
  if (beiKarte !== undefined && beiKarte !== u.karte) return 'Die Karte hat schon gewechselt.';
  if (darf(stand, u, vonGeraet)) return undefined;
  const d = platzIn(stand, u, u.karte);
  return d
    ? `Gerade ist ${d.kind.name} dran – ${tun[0]?.toUpperCase() ?? ''}${tun.slice(1)} dürfen nur das Gerät von ${d.kind.name} und das Lehrergerät.`
    : `${tun[0]?.toUpperCase() ?? ''}${tun.slice(1)} darf gerade nur das Lehrergerät.`;
}

/** The task a device may change now, or why not. */
export function erlaubteAufgabe(stand: Stand, vonGeraet: string, beiKarte: number | undefined, tun: string, aufgabe?: string): LaufendeUebung | string {
  const u = aufgabeFuer(stand, vonGeraet, aufgabe);
  if (typeof u === 'string') return u;
  return nichtErlaubt(stand, u, vonGeraet, beiKarte, tun) ?? u;
}

export function blaettern(stand: Stand, vonGeraet: string, richtung: 1 | -1, beiKarte: number | undefined, aufgabe?: string): Ergebnis {
  const u = erlaubteAufgabe(stand, vonGeraet, beiKarte, 'blättern', aufgabe);
  if (typeof u === 'string') return nein(u);
  const karte = u.karte + richtung;
  if (karte > u.karten) return nein('Die Übung ist schon geschafft.');
  if (karte < 0) return nein('Das ist schon die erste Karte.');
  // A new card is not yet read out — going back included: it is read again.
  return ja(mitAufgabe(stand, { ...u, karte, vorgelesen: false }));
}

/** „Vorgelesen ✓“: the child whose turn it is (or the host) says the card was read out; every device shows it. */
export function vorgelesen(stand: Stand, vonGeraet: string, beiKarte?: number, aufgabe?: string): Ergebnis {
  const u = erlaubteAufgabe(stand, vonGeraet, beiKarte, '„Vorgelesen“ tippen', aufgabe);
  if (typeof u === 'string') return nein(u);
  if (!u.zuhoeren) return nein('„Erst zuhören“ ist bei dieser Übung aus.');
  if (u.karte >= u.karten) return nein('Die Übung ist schon geschafft.');
  return u.vorgelesen ? ja(stand) : ja(mitAufgabe(stand, { ...u, vorgelesen: true }));
}

/**
 * A reaction chosen at the choice that is the current step of a story („A wählen“) or a conversation („A
 * sagen“): by the child whose turn it is or the host — before or after reading it out; with „Erst zuhören“
 * „Weiter“ still waits for „Vorgelesen ✓“. Earlier choices stay, later ones go — and so do the readers given
 * for later cards (they were cards of the other way); the story then runs to its next open choice or its end —
 * the host counts the steps again from the data.
 */
export function waehlen(stand: Stand, vonGeraet: string, beiKarte: number, option: number, ablauf: Ablauf, aufgabe?: string): Ergebnis {
  const u = erlaubteAufgabe(stand, vonGeraet, beiKarte, 'wählen', aufgabe);
  if (typeof u === 'string') return nein(u);
  const schritte = ablauf(u.id, u.level, u.seed, u.wahlen);
  const schritt = schritte?.[u.karte];
  if (!schritte || schritt?.art !== 'wahl') return nein('Hier gibt es nichts zu wählen.');
  if (!ganzeZahl(option, 0, schritt.optionen - 1)) return nein('Diese Antwort gibt es nicht.');
  const vorher = schritte.slice(0, u.karte).filter((x) => x.art === 'wahl').length;
  // the same answer again is no new way on
  if (u.wahlen[vorher] === option) return ja(stand);
  const wahlen = [...u.wahlen.slice(0, vorher), option];
  const danach = ablauf(u.id, u.level, u.seed, wahlen);
  if (!danach || !ganzeZahl(danach.length, 1, MAX_KARTEN) || wahlen.length > MAX_WAHLEN) return nein('Die Geschichte geht so nicht weiter.');
  const vergeben = Object.fromEntries(Object.entries(u.vergeben).filter(([k]) => Number(k) <= u.karte));
  // The readers written down for later cards are gone: the order counts again from the next card on (`rundeAb`).
  return ja(mitAufgabe(stand, { ...u, wahlen, karten: danach.length, vergeben, rundeAb: Math.min(u.rundeAb, u.karte + 1) }));
}

/**
 * „Ich lese!“ or the level's own wording, see `ichTue` (the children see what comes and may try to grab a text): a child at the asking iPad grabs the current card of its task. The first grab the host gets
 * wins — a later one is refused („Zu spät – Mia ist schon dran.“); a child who read in this round waits until
 * every child of the task had a card (`schnappenDarf`). The same child again changes nothing.
 */
export function schnappen(stand: Stand, vonGeraet: string, kindId: string, beiKarte?: number, aufgabe?: string): Ergebnis {
  const u = aufgabeFuer(stand, vonGeraet, aufgabe);
  if (typeof u === 'string') return nein(u);
  if (u.modus !== 'schnappen') return nein('Bei dieser Aufgabe ist man reihum dran.');
  if (beiKarte !== undefined && beiKarte !== u.karte) return nein('Die Karte hat schon gewechselt.');
  if (u.karte >= u.karten) return nein('Die Übung ist schon geschafft.');
  const kind = kindMitId(stand, kindId);
  if (!kind) return nein(UNBEKANNTES_KIND);
  const schon = festerLeser(u, u.karte);
  if (schon === kindId) return ja(stand);
  if (schon !== undefined) return nein(`Zu spät – ${kindMitId(stand, schon)?.name ?? 'ein anderes Kind'} ist schon dran.`);
  if (geraetVon(stand, kindId)?.id !== vonGeraet) return nein(`„${kind.name}“ sitzt nicht an diesem Gerät.`);
  if (!aktuelleReihe(stand, u).some((k) => k.id === kindId)) return nein(`„${kind.name}“ macht bei dieser Aufgabe nicht mit.`);
  if (!rundeOffen(stand, u).some((k) => k.id === kindId)) {
    return nein(`${kind.name} war in dieser Runde schon dran – erst sind die anderen dran.`);
  }
  return ja(mitAufgabe(stand, { ...u, vergeben: { ...u.vergeben, [u.karte]: kindId }, vorgelesen: false }));
}

/**
 * The teacher changes a task's order („Reihum“): `neu` = its children in the order from the next card on — who comes first reads the next
 * card. Who reads the current card and who read the cards before stay as they were: they are locked first.
 */
export function reiheAendern(stand: Stand, neu: readonly string[], aufgabe?: string): Ergebnis {
  const u = aufgabeFuer(stand, undefined, aufgabe);
  if (typeof u === 'string') return nein(u);
  if (u.modus !== 'reihum') return nein('Beim Schnappen gibt es keine Reihenfolge.');
  if (u.karte >= u.karten) return nein('Die Übung ist schon geschafft.');
  const jetzt = aktuelleReihe(stand, u).map((k) => k.id);
  const n = jetzt.length;
  if (n === 0) return nein('Bei dieser Aufgabe ist kein Kind mehr dabei.');
  if (neu.length !== n || new Set(neu).size !== n || !neu.every((id) => jetzt.includes(id))) {
    return nein('Die Reihenfolge passt nicht zu den Kindern der Aufgabe.');
  }
  // Card k reads reihe[k mod n]: the next card (karte + 1) gets the first of `neu`.
  const reihe = jetzt.map((_, i) => neu[(((i - u.karte - 1) % n) + n) % n] as string);
  if (reihe.every((id, i) => id === jetzt[i])) return ja(stand);
  return ja(mitAufgabe(stand, { ...u, reihe, vergeben: gelesenFest(u, jetzt, u.karte), rundeAb: Math.max(u.rundeAb, u.karte + 1) }));
}

/** `vergeben` with the readers by the order `jetzt` written down for the cards up to `bis` (RUECKBLICK back). */
function gelesenFest(u: LaufendeUebung, jetzt: readonly string[], bis: number): Record<string, string> {
  const vergeben: Record<string, string> = { ...u.vergeben };
  for (let k = Math.max(0, u.karte - RUECKBLICK); k <= Math.min(bis, u.karten - 1); k += 1) {
    const id = jetzt[k % jetzt.length];
    if (!Object.hasOwn(vergeben, String(k)) && id) vergeben[String(k)] = id;
  }
  return vergeben;
}

/**
 * „Reihum“: task `u` without child `kindId`, who is about to be taken out of the lesson. Whoever reads the
 * current card keeps it and the cards before stay with who read them; then the order goes on from there. Is it
 * the reader who leaves, the next in the order takes the card over and reads it anew — a card given by hand goes
 * back to the child whose turn it was, if the order still knows it (`rundeAb`).
 */
export function aufgabeOhne(stand: Stand, u: LaufendeUebung, kindId: string): LaufendeUebung {
  const jetzt = aktuelleReihe(stand, u).map((k) => k.id);
  if (u.modus !== 'reihum' || !jetzt.includes(kindId)) return u;
  const n = jetzt.length;
  const rest = jetzt.filter((id) => id !== kindId);
  const leser = leserIn(stand, u, u.karte)?.id;
  const vorgelesen = u.vorgelesen && leser !== kindId;
  // The last child of the order: no turns left, and `reihe` stays as it is (an empty one no device accepts).
  if (rest.length === 0) return { ...u, vorgelesen };
  // Cards before, and the current one when its reader stays; nothing is written down for the child who leaves.
  const bleibt = leser !== undefined && leser !== kindId;
  const vergeben = Object.fromEntries(
    Object.entries(gelesenFest(u, jetzt, bleibt ? u.karte : u.karte - 1)).filter(([, id]) => id !== kindId),
  );
  // A card given by hand does not move the order: it goes on with the card after it.
  const fest = festerLeser(u, u.karte);
  const ab = fest !== undefined && fest !== kindId ? u.karte + 1 : u.karte;
  // Whose turn the current card is by the order says nothing once the order was set anew on it (regression: the
  // child at the END of the new order took the card over) — then the next card's child is the next one.
  const platzGilt = u.karte >= u.rundeAb;
  const von = platzGilt || fest === undefined ? ab : u.karte + 1;
  const erster = jetzt[von % n] === kindId ? jetzt[(von + 1) % n] : jetzt[von % n];
  const start = rest.indexOf(erster as string);
  // Card k reads reihe[k mod rest.length]; children no longer in the lesson stay named at the end.
  const reihe = rest.map((_, i) => rest[(((start + i - ab) % rest.length) + rest.length) % rest.length] as string);
  // The order is made for the current card on — for the next one when the current card is given to a child that stays
  // and the child whose turn it was by the order leaves.
  const platzWeg = bleibt && fest !== undefined && jetzt[u.karte % n] === kindId;
  const rundeAb = bleibt ? Math.max(u.rundeAb, platzWeg ? u.karte + 1 : u.karte) : u.karte;
  return { ...u, reihe: [...reihe, ...u.reihe.filter((id) => !rest.includes(id))], vergeben, vorgelesen, rundeAb };
}

/**
 * The teacher gives card `karte` of a task — the current one or one up to VORAUS cards later — to another
 * child of the task; this goes over the order and over the round of „Schnappen“. `null` = back to the order,
 * or open to grab again. A new reader of the current card reads it anew.
 */
export function karteVergeben(stand: Stand, karte: number, kindId: string | null, aufgabe?: string): Ergebnis {
  const u = aufgabeFuer(stand, undefined, aufgabe);
  if (typeof u === 'string') return nein(u);
  if (!ganzeZahl(karte, 0, u.karten - 1)) return nein('Diese Karte gibt es nicht.');
  if (karte < u.karte) return nein('Diese Karte ist schon vorbei.');
  if (karte > u.karte + VORAUS) return nein(`Höchstens ${VORAUS} Karten im Voraus.`);
  if (kindId !== null) {
    const kind = kindMitId(stand, kindId);
    if (!kind) return nein(UNBEKANNTES_KIND);
    if (!aktuelleReihe(stand, u).some((k) => k.id === kindId)) return nein(`„${kind.name}“ macht bei dieser Aufgabe nicht mit.`);
  }
  const alt = festerLeser(u, karte);
  if (alt === (kindId ?? undefined)) return ja(stand);
  const vergeben = Object.fromEntries(Object.entries(u.vergeben).filter(([k]) => k !== String(karte)));
  const neu: LaufendeUebung = { ...u, vergeben: kindId === null ? vergeben : { ...vergeben, [karte]: kindId } };
  const anders = karte === u.karte && leserIn(stand, u, karte)?.id !== leserIn(stand, neu, karte)?.id;
  return ja(mitAufgabe(stand, anders ? { ...neu, vorgelesen: false } : neu));
}
