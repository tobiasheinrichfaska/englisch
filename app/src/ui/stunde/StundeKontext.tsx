import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { namenLaden, namenVomLehrergeraet } from '../../io/namen';
import type { Kanal } from '../../io/netz';
import { ausFragment } from '../../logic/netz/einladung';
import type { Identitaet } from '../../logic/netz/identitaet';
import {
  ausweisJetzt,
  ausweisLaden,
  ausweisSpeichern,
  ausweisVergessen,
  beiFremdemAusweis,
  sicherungLaden,
  sicherungSpeichern,
  sicherungVergessen,
} from '../../io/stundeSpeicher';
import { meldungSpeichern } from '../../io/meldungen';
import { abstandErreicht } from '../../logic/meldungen/meldungen';
import { beimAbspielen, vorlesen } from '../../io/vorlesen';
import { stundeSchuetzen } from '../../io/wachbleiben';
import { ablaufAus, zuhoerenFuer } from '../../logic/stunde/ablauf';
import { ALTES_IPAD_TEXT, abdruecke, type FremdeDaten } from '../../logic/stunde/passung';
import {
  abgelehntText,
  anfrageText,
  anwenden,
  gastgeberEmpfaengt,
  geraetEmpfaengt,
  standText,
} from '../../logic/stunde/nachrichten';
import { aufgabeName, aufgabeVon, geraetDazu, geraeteDerAufgabe, geraetWeg, keinPlatz, kinderAn, neueAufgabeId, stundeNeu, uebungBeenden, uebungStarten, type Ablauf, type Ergebnis } from '../../logic/stunde/stunde';
import { vollText, verbindungLesen, verbindungText, type Verbindungsnachricht, type VollGrund } from '../../logic/stunde/verbindung';
import { ortszeit, probeDazu, versatz, VORLAUF_MS, type Probe } from '../../logic/stunde/uhr';
import { ANMELDE_MS, VOLL_SCHLIESSEN_MS, eimerNehmen, eimerNeu } from '../../logic/stunde/drossel';
import { anAlle, endeSenden, nachholen } from '../../logic/stunde/nachholen';
import { anmeldung, anspruchPruefen, MAX_IPADS, namenMerken, namenSenden, namenUebernommen, nachNeustart, passendeAufgaben, wiederkehrer, type Ausweis } from '../../logic/stunde/wieder';
import { BEENDEN_SPERRE_MS, MELDUNG_FRISCH_MS, hinweisZuruecknehmen, meldungZu } from '../../logic/stunde/anzeige';
import type { AppDaten } from '../../logic/uebungen/typen';
import { Kontext, type Sitzung, type StundeApi, type Verbunden } from './stunde';
import { Wiederaufnahme, WiederKontext, kommtZurueck, type Verbund, type WiederApi } from './wiederaufnahme';

const GASTGEBER_ID = 'haupt';
const GASTGEBER_NAME = 'Lehrergerät';
/** On an iPad its one connection, to the host. */
const ZUM_GASTGEBER = 'gastgeber';
/** An iPad asks the host's time right after the greeting (a few samples), then now and then (uhr.ts). */
const UHR_ERST_MS = [0, 300, 700, 1200];
const UHR_ALLE_MS = 20000;
/** Reports of one iPad closer together than this are dropped (one tap is one report; a flood would rewrite the list). */
const MELDUNG_ABSTAND_MS = 1000;
/** Time for „ende“ to reach the devices before the host closes the connections itself. */
const ENDE_MS = 1000;

const zufallsKennung = () => `s${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('')}`;

/**
 * What the page starts with: a host's lesson stored before a reload comes back (its iPads count as
 * disconnected until they join again); otherwise an iPad may remember its place in a lesson. A task that does not
 * fit this app version's data (stored before a publication) ends at once, and the teacher is told (regression: it
 * came back on every reload with „Bitte die Seite neu laden“).
 */
function anfang(jetzt: number, ablauf: Ablauf) {
  const s = sicherungLaden(jetzt);
  if (s) {
    const { stand, beendet } = passendeAufgaben(nachNeustart(s.stand), ablauf);
    // Kept at once: the next reload must not tell of the same ended task again.
    if (beendet.length > 0) sicherungSpeichern({ ...s, stand, zeit: jetzt });
    const [haupt, ...andere] = stand.geraete;
    return {
      sitzung: { rolle: 'gastgeber', ich: haupt.id, stand } as Sitzung,
      verbunden: andere.map((g): Verbunden => ({ id: g.id, name: g.name, weg: '', getrennt: true, log: [] })),
      zaehler: s.zaehler,
      ausweis: undefined,
      ipads: s.ipads ?? new Map<string, Identitaet>(),
      meldung:
        beendet.length === 0
          ? undefined
          : `${beendet.map((u) => aufgabeName(u.aufgabe)).join(', ')} ${beendet.length === 1 ? 'ist beendet: Die Übung hat' : 'sind beendet: Die Übungen haben'} sich mit einer neuen App-Version geändert.`,
    };
  }
  const ipads: ReadonlyMap<string, Identitaet> = new Map();
  return { sitzung: null, verbunden: [] as Verbunden[], zaehler: 0, ausweis: ausweisLaden(jetzt), ipads, meldung: undefined };
}

/**
 * The lesson across several devices: the host holds the state and sends it to every
 * device after each change; an iPad only sends requests. The channels live here — not in the page that
 * made them — so the lesson goes on while a device moves between the wheels and an exercise. A reload
 * must not lose it (wieder.ts): the host keeps its lesson on the device, an iPad its place; a device whose
 * connection ends keeps its place and its children until it comes back or the host takes it out.
 */
export function StundeAnbieter({ daten, children }: { daten: AppDaten; children: ReactNode }) {
  const ablauf = useMemo(() => ablaufAus(daten), [daten]);
  const [start] = useState(() => anfang(Date.now(), ablauf));
  const [sitzung, setSitzung] = useState<Sitzung | null>(start.sitzung);
  const [verbunden, setVerbunden] = useState<readonly Verbunden[]>(start.verbunden);
  const [meldung, setMeldungText] = useState<string | undefined>(start.meldung);
  const [meldungNr, setMeldungNr] = useState(start.meldung === undefined ? 0 : 1);
  // Fresh for MELDUNG_FRISCH_MS after each message that is set (the effect below fades it).
  const [meldungFrisch, setMeldungFrisch] = useState(start.meldung !== undefined);
  const setMeldung = (neu: string | undefined) => {
    setMeldungText(neu);
    setMeldungFrisch(neu !== undefined);
    if (neu !== undefined) setMeldungNr((n) => n + 1);
  };
  useEffect(() => {
    if (!meldungFrisch) return undefined;
    const t = window.setTimeout(() => setMeldungFrisch(false), MELDUNG_FRISCH_MS);
    return () => window.clearTimeout(t);
  }, [meldungFrisch, meldungNr]);
  const [ausweis, setAusweis] = useState<Ausweis | undefined>(start.ausweis);
  const sitzungRef = useRef<Sitzung | null>(start.sitzung);
  const ausweisRef = useRef<Ausweis | undefined>(start.ausweis);
  /** The place in `ausweisRef` is the one stored by this page (ausweisJetzt). */
  const ausweisGespeichert = useRef(start.ausweis !== undefined);
  const kanaele = useRef(new Map<string, Kanal>());
  const gesendet = useRef(new Map<string, number>());
  /** iPads whose last send was skipped (full buffer): they get the current state when they next speak (nachholen.ts). */
  const verpasst = useRef(new Set<string>());
  /** iPads with an app that sends no „daten“ → the task they were last told about (passung.ts). */
  const alteIpads = useRef(new Map<string, string>());
  /** Ids the teacher took out of this lesson (cleared when the lesson ends); a claim of one is answered „entfernt“. */
  const entfernte = useRef(new Set<string>());
  const zaehler = useRef(start.zaehler);
  const [naechste, setNaechste] = useState(start.zaehler + 1);
  const [ansicht, setAnsicht] = useState<string>();
  // A task just ended: the ref decides at once, the state greys the button out.
  const gesperrt = useRef(false);
  const [beendenGesperrt, setBeendenGesperrt] = useState(false);
  /** An iPad had children from the host in this connection: from then on an empty list is the host's word too. */
  const hatteKinder = useRef(false);
  /** Names sent to the host and not yet seen in its state (it may refuse the list): kept, sent again, not in the Ausweis. */
  const namenAusstehend = useRef<readonly string[] | undefined>(undefined);
  /** On an iPad: its clock samples against the host's (uhr.ts), for clips the host has played on every iPad. */
  const uhr = useRef<readonly Probe[]>([]);
  /**
   * On an iPad: the last hint about a clip of „🔊 Für alle“ („Vorlesen hat nicht geklappt …“). Any clip that sounds
   * here later takes it back — this one after all, the next one for all, or this iPad's own 🔊.
   */
  const tonHinweis = useRef<string | undefined>(undefined);
  useEffect(
    () =>
      beimAbspielen(() => {
        const hinweis = tonHinweis.current;
        tonHinweis.current = undefined;
        setMeldungText(hinweisZuruecknehmen(hinweis));
      }),
    [],
  );
  /** On the host: when each iPad last sent a report — at most one a second counts. */
  const gemeldet = useRef(new Map<string, number>());
  // Back without the two codes (wiederaufnahme.ts): the host's standing places, an iPad's way back.
  const [wieder] = useState(() => Wiederaufnahme.laden(start.ipads));
  const wiederZustand = useSyncExternalStore(wieder.abonnieren, wieder.lesen);

  // Also while an iPad is finding its way back: a locked screen tries nothing (regression).
  const wach = sitzung !== null || kommtZurueck(wiederZustand);
  useEffect(() => (wach ? stundeSchuetzen() : undefined), [wach]);

  const { api, verbund, ausweisNachfuehren } = useMemo(() => {
    /** The host's lesson, kept on the device with the iPads' identities (wieder.ts). */
    const sichern = () => {
      const s = sitzungRef.current;
      if (s?.rolle === 'gastgeber') sicherungSpeichern({ stand: s.stand, zaehler: zaehler.current, zeit: Date.now(), ipads: wieder.identitaeten() });
    };
    const setzen = (neu: Sitzung | null) => {
      sitzungRef.current = neu;
      setSitzung(neu);
      sichern();
    };
    const zaehlerSetzen = (n: number) => {
      zaehler.current = n;
      setNaechste(n + 1);
    };
    const ausweisSetzen = (a: Ausweis | undefined) => {
      ausweisRef.current = a;
      setAusweis(a);
      ausweisGespeichert.current = a !== undefined && ausweisSpeichern(a);
      if (!a) ausweisVergessen();
    };
    /** Another page of this device may have taken this iPad's place, or lost it for good. */
    const ausweisAuffrischen = () => {
      const a = ausweisJetzt(ausweisRef.current, ausweisGespeichert.current, Date.now());
      if (a !== ausweisRef.current) ausweisGespeichert.current = a !== undefined;
      ausweisRef.current = a;
    };
    /** Out of the lesson with an old place: this page follows the other one (a page without a place stays as it is). */
    const ausweisNachfuehren = () => {
      if (sitzungRef.current || kanaele.current.has(ZUM_GASTGEBER) || !ausweisRef.current) return;
      ausweisAuffrischen();
      const a = ausweisRef.current;
      setAusweis((alt) => (alt && a && alt.kennung === a.kennung && alt.ich === a.ich ? alt : a));
      if (!a) wieder.vergessen(true); // „Stunde beenden“, „entfernt“ or „Nicht mehr in der Stunde“ reached the other page
    };
    const geraetAendern = (id: string, f: (v: Verbunden) => Verbunden) => setVerbunden((alle) => alle.map((v) => (v.id === id ? f(v) : v)));
    const protokoll = (id: string, zeile: string) => geraetAendern(id, (v) => ({ ...v, log: [zeile, ...v.log].slice(0, 6) }));
    const datenMerken = (id: string, werte: FremdeDaten) => geraetAendern(id, (v) => ({ ...v, daten: werte }));
    /** An older app cannot compare its cards: it shows this as a refusal, once per task (its next state takes it away). */
    const altesIpadWarnen = (id: string) => {
      const s = sitzungRef.current;
      const u = s?.rolle === 'gastgeber' ? aufgabeVon(s.stand, id) : undefined;
      const lauf = u && `${u.aufgabe}:${u.seed}`;
      if (!lauf || alteIpads.current.get(id) === lauf) return;
      if (kanaele.current.get(id)?.senden(abgelehntText(id, ALTES_IPAD_TEXT))) alteIpads.current.set(id, lauf);
    };
    const rundsenden = (text: string) => {
      anAlle(kanaele.current, text, verpasst.current);
      for (const id of alteIpads.current.keys()) altesIpadWarnen(id);
    };
    /** The host's state changed: keep it and send it to every device. False when it was refused. */
    const neuerStand = (r: Ergebnis): boolean => {
      const s = sitzungRef.current;
      if (!r.ok) {
        setMeldung(r.fehler);
        return false;
      }
      setMeldung(undefined);
      if (s?.rolle === 'gastgeber' && r.stand !== s.stand) {
        setzen({ ...s, stand: r.stand });
        rundsenden(standText(r.stand));
      }
      return true;
    };
    /** Ping and pong of the connection test; true when the message was one. */
    const pingBeantworten = (kanal: Kanal, id: string, v: Verbindungsnachricht, mit: string): boolean => {
      if (v.t === 'ping') {
        kanal.senden(verbindungText({ t: 'pong', n: v.n }));
        protokoll(id, `Ping ${v.n} von ${mit} beantwortet`);
        return true;
      }
      if (v.t === 'pong') {
        const start = gesendet.current.get(`${id}:${v.n}`);
        protokoll(id, `Antwort auf Ping ${v.n} nach ${start ? Math.round(performance.now() - start) : '?'} ms`);
        return true;
      }
      return false;
    };
    const nameVon = (geraetId: string) => sitzungRef.current?.stand?.geraete.find((g) => g.id === geraetId)?.name ?? geraetId;
    /** An iPad's connection is gone (or replaced): out of the lesson, but it may come back as itself. */
    const vomGastgeberGetrennt = (grund: string) => {
      kanaele.current.delete(ZUM_GASTGEBER);
      setzen(null);
      // Kept as ended, not dropped: the join page then offers „Wieder beitreten“ instead of answering anew.
      setVerbunden((alle) => alle.map((v) => ({ ...v, getrennt: true })));
      setAusweis(ausweisRef.current);
      setMeldung(grund);
    };

    const stunde = {
      sitzung: null,
      verbunden: [],
      meldung: undefined,
      meldungNr: 0,
      meldungFrisch: false,
      ausweis: undefined,
      naechste: 1,
      ansicht: undefined,
      beendenGesperrt: false,
      ansehen(aufgabe) {
        setAnsicht(aufgabe);
      },
      eroeffnen() {
        if (sitzungRef.current) return;
        const r = stundeNeu({ id: GASTGEBER_ID, name: GASTGEBER_NAME }, zufallsKennung());
        if (!r.ok) return;
        ausweisSetzen(undefined); // this device leads now; an old iPad place of it is no use
        wieder.vergessen();
        zaehlerSetzen(0);
        entfernte.current.clear();
        // What the last lesson said on this device (as an iPad: „… hat die Stunde beendet.“, „entfernt“, „voll“)
        // is no word of the new one: it would stand in red under „Geräte und Kinder“ (regression).
        setMeldung(undefined);
        // What this device kept as an iPad: its ended connection to a host („Verbindung zu Lehrergerät beendet“
        // with „Lehrergerät entfernen“ in the new lesson, „Getrennt: Lehrergerät“ in every task — R71-S1), a
        // channel not yet closed (a refused join closes after VOLL_SCHLIESSEN_MS), its clock samples, names and
        // counters. Out of the map first, so a closing channel's handlers see they are replaced and do nothing.
        const alte = [...kanaele.current.values()];
        kanaele.current.clear();
        alte.forEach((k) => k.schliessen());
        verpasst.current.clear();
        gesendet.current.clear();
        gemeldet.current.clear();
        alteIpads.current.clear();
        uhr.current = [];
        hatteKinder.current = false;
        namenAusstehend.current = undefined;
        setVerbunden([]);
        setAnsicht(undefined);
        setzen({ rolle: 'gastgeber', ich: GASTGEBER_ID, stand: r.stand });
      },
      /** `platzFuer`: the connection came through that iPad's standing place — it is that iPad, whatever it says. */
      aufnehmen(kanal: Kanal, platzFuer?: string) {
        let id: string | undefined;
        let datenDa = false;
        /** The device's first message decides who it is: its old place, or the next number. */
        const annehmen = (anspruch: { readonly id?: string | undefined; readonly kennung?: string | undefined }): string | undefined => {
          const s = sitzungRef.current;
          if (s?.rolle !== 'gastgeber') {
            kanal.schliessen();
            return undefined;
          }
          const zurueck = wiederkehrer(s.stand, platzFuer
              ? { id: platzFuer, kennung: s.stand.kennung }
              : // A bare claim must come from the iPad the host knows for that id (else it joins as a new iPad).
                anspruchPruefen(anspruch, anspruch.id ? wieder.identitaet(anspruch.id) : undefined, kanal.gegenueber),
          );
          // An iPad the teacher took out while it was away: its old place is gone, so it is told now (its
          // „entfernt“ could not reach it then) — it forgets the place and joins afresh, as a new iPad, by invitation.
          // Only a claim of THIS lesson counts; ids are never reused (the next number), so no new iPad is hit.
          const beansprucht = platzFuer ?? (anspruch.kennung === s.stand.kennung ? anspruch.id : undefined);
          if (beansprucht && entfernte.current.has(beansprucht)) {
            kanal.senden(verbindungText({ t: 'entfernt' }));
            window.setTimeout(() => kanal.schliessen(), VOLL_SCHLIESSEN_MS);
            return undefined;
          }
          if (platzFuer && !zurueck) {
            kanal.schliessen(); // its iPad was taken out of the lesson meanwhile
            return undefined;
          }
          // Refused before anything is noted: an iPad the lesson has no place for must not count as connected.
          const grund: VollGrund | undefined = zurueck ? undefined : zaehler.current >= MAX_IPADS ? 'zaehler' : keinPlatz(s.stand) ? 'platz' : undefined;
          if (grund) {
            setMeldung(
              grund === 'zaehler'
                ? `Mehr als ${MAX_IPADS} iPads gehen in einer Stunde nicht – bitte „Stunde beenden“ und neu einladen.`
                : keinPlatz(s.stand),
            );
            // Tell the iPad why, then close after a moment (a close right behind the send may drop it).
            kanal.senden(verbindungText({ t: 'voll', grund }));
            window.setTimeout(() => kanal.schliessen(), VOLL_SCHLIESSEN_MS);
            return undefined;
          }
          if (!zurueck) zaehlerSetzen(zaehler.current + 1);
          const geraet = zurueck ?? { id: `ipad-${zaehler.current}`, name: `iPad ${zaehler.current}` };
          verpasst.current.delete(geraet.id); // a new connection is caught up below
          const vorher = kanaele.current.get(geraet.id);
          kanaele.current.set(geraet.id, kanal);
          alteIpads.current.delete(geraet.id);
          vorher?.schliessen(); // its old connection: only the new one counts (beiEnde below)
          const eintrag: Verbunden = { id: geraet.id, name: geraet.name, weg: kanal.weg, getrennt: false, log: [] };
          setVerbunden((alle) => (alle.some((v) => v.id === geraet.id) ? alle.map((v) => (v.id === geraet.id ? eintrag : v)) : [...alle, eintrag]));
          kanal.senden(verbindungText({ t: 'daten', werte: abdruecke(daten) })); // before „hallo“: verbindung.ts
          kanal.senden(verbindungText({ t: 'hallo', name: geraet.name, id: geraet.id, gastgeber: s.ich }));
          if (zurueck) kanal.senden(standText(s.stand)); // nothing changed: only this device catches up
          else neuerStand(geraetDazu(s.stand, geraet));
          wieder.angenommen(geraet.id, kanal.gegenueber); // its next standing place, sent over this channel
          return geraet.id;
        };
        // A channel that never says „anmelden“ is not in `kanaele`, so nothing else would ever close it.
        const anmeldeFrist = window.setTimeout(() => {
          if (id === undefined) kanal.schliessen();
        }, ANMELDE_MS);
        let eimer = eimerNeu(Date.now());
        kanal.beiNachricht((text) => {
          // Too many messages from one iPad: the excess is dropped before it is read or stored.
          const r = eimerNehmen(eimer, Date.now());
          eimer = r.eimer;
          if (!r.erlaubt) return;
          const v = verbindungLesen(text);
          if (id === undefined) {
            window.clearTimeout(anmeldeFrist);
            id = annehmen(v?.t === 'anmelden' ? v : {});
            if (id === undefined || v?.t === 'anmelden') return;
          }
          const eigene = id;
          if (kanaele.current.get(eigene) !== kanal) return; // replaced by a newer connection of the same iPad
          nachholen(kanal, eigene, verpasst.current, () => (sitzungRef.current?.rolle === 'gastgeber' ? standText(sitzungRef.current.stand) : undefined));
          if (v) {
            if (v.t === 'uhr') {
              kanal.senden(verbindungText({ t: 'zeit', a: v.a, b: Date.now() }));
              // Messages keep their order: an app that knows „daten“ has answered it before it asks the time.
              if (!datenDa) {
                datenDa = true;
                datenMerken(eigene, 'alt');
                alteIpads.current.set(eigene, '');
                altesIpadWarnen(eigene);
              }
            } else if (v.t === 'daten') {
              datenDa = true;
              datenMerken(eigene, v.werte);
            }
            // „Klingt falsch?“ on an iPad: kept here under the iPad's name (never the name the iPad gives itself).
            else if (v.t === 'meldung') {
              const jetzt = Date.now();
              if (abstandErreicht(gemeldet.current.get(eigene) ?? 0, jetzt, MELDUNG_ABSTAND_MS)) {
                gemeldet.current.set(eigene, jetzt);
                meldungSpeichern({ text: v.text, datei: v.datei, wo: v.wo, von: nameVon(eigene), zeit: jetzt });
              }
            }
            else pingBeantworten(kanal, eigene, v, nameVon(eigene));
            return;
          }
          const s = sitzungRef.current;
          if (s?.rolle !== 'gastgeber') return;
          const antwort = gastgeberEmpfaengt(s.stand, text, eigene, ablauf);
          if (antwort.stand !== s.stand) {
            // A new state is news that replaces an old refusal, as on the iPad side: otherwise „„Mia“ ist schon
            // dabei.“ stood under every card the children turned until the teacher did something (R73-S1).
            setMeldung(undefined);
            setzen({ ...s, stand: antwort.stand });
          }
          for (const t of antwort.senden) {
            // A state goes to all only when it changed; an unchanged one (a repeated „hallo“) only to the asker.
            if (t.startsWith('{"typ":"stand"') && antwort.stand !== s.stand) rundsenden(t);
            else kanal.senden(t); // a refusal or a catch-up: only for the device that asked
          }
        });
        kanal.beiEnde(() => {
          window.clearTimeout(anmeldeFrist);
          if (id === undefined || kanaele.current.get(id) !== kanal) return;
          kanaele.current.delete(id);
          // The device keeps its place and its children stay seated: a reloaded iPad comes back as itself;
          // „Gerät entfernen“ takes it out for good. Meanwhile the host can skip its turns.
          geraetAendern(id, (x) => ({ ...x, getrennt: true }));
        });
      },
      beitreten(kanal) {
        const vorher = kanaele.current.get(ZUM_GASTGEBER);
        kanaele.current.set(ZUM_GASTGEBER, kanal);
        vorher?.schliessen();
        // Else a tab opened before another one joined would come as a second iPad with the same children (R100-S1).
        ausweisAuffrischen();
        setMeldung(undefined);
        setVerbunden([{ id: ZUM_GASTGEBER, name: GASTGEBER_NAME, weg: kanal.weg, getrennt: false, log: [] }]);
        // Who this iPad was before this connection, until the first state decides about the stored names.
        let datenDa = false;
        let erstmals: { readonly vorher: Ausweis | undefined } | undefined;
        // flushSync: each message is on the screen, its effects done, before the next one is handled. After a hiccup of
        // the WLAN „stand“ (new card) and „spielen“ arrive in one go; the old card's late clean-up then stopped the
        // new clip, without a hint (regression).
        kanal.beiNachricht((text) => flushSync(() => {
          if (kanaele.current.get(ZUM_GASTGEBER) !== kanal) return;
          const v = verbindungLesen(text);
          if (v) {
            if (v.t === 'daten') {
              datenDa = true;
              datenMerken(ZUM_GASTGEBER, v.werte);
              kanal.senden(verbindungText({ t: 'daten', werte: abdruecke(daten) }));
            } else if (v.t === 'hallo') {
              if (!datenDa) datenMerken(ZUM_GASTGEBER, 'alt');
              erstmals = { vorher: ausweisRef.current };
              setzen({ rolle: 'geraet', ich: v.id, name: v.name, gastgeber: v.gastgeber, stand: undefined });
              uhr.current = [];
              const fragen = () => {
                if (kanaele.current.get(ZUM_GASTGEBER) !== kanal) return false;
                kanal.senden(verbindungText({ t: 'uhr', a: Date.now() }));
                return true;
              };
              const uhrTimer: number[] = UHR_ERST_MS.map((ms) => window.setTimeout(fragen, ms));
              const immer = window.setInterval(() => {
                if (!fragen()) window.clearInterval(immer);
              }, UHR_ALLE_MS);
              kanal.beiEnde(() => {
                window.clearInterval(immer);
                for (const t of uhrTimer) window.clearTimeout(t);
              });
            } else if (v.t === 'zeit') uhr.current = probeDazu(uhr.current, { gesendet: v.a, gastgeber: v.b, zurueck: Date.now() });
            // „🔊 Für alle“ on the teacher's device: this iPad plays the clip when its clock shows the host's moment.
            else if (v.t === 'spielen') {
              void vorlesen(v.text, ortszeit(v.um, versatz(uhr.current))).then((ergebnis) => {
                const hinweis = meldungZu(ergebnis, v.text);
                if (!hinweis) return;
                tonHinweis.current = hinweis;
                setMeldung(hinweis);
              });
            }
            else if (v.t === 'voll') {
              if (sitzungRef.current?.rolle === 'geraet') return; // only a refused newcomer takes it; a seated iPad ignores it
              // Refused: no place left. Not a lost connection, so no rejoin attempt (beiEnde below ignores it).
              vomGastgeberGetrennt(vollText(v.grund));
              kanal.schliessen();
            } else if (v.t === 'ende' || v.t === 'entfernt') {
              // The place is gone on the host (the lesson ended, or this iPad was taken out): no rejoin by it.
              ausweisRef.current = undefined;
              namenAusstehend.current = undefined;
              ausweisVergessen();
              wieder.vergessen();
              vomGastgeberGetrennt(v.t === 'ende' ? 'Das Lehrergerät hat die Stunde beendet.' : 'Das Lehrergerät hat dieses iPad aus der Stunde genommen.');
              kanal.schliessen();
            } else if (v.t === 'platz') wieder.platzEmpfangen(v.kennung, v.code);
            else pingBeantworten(kanal, ZUM_GASTGEBER, v, GASTGEBER_NAME);
            return;
          }
          const s = sitzungRef.current;
          if (s?.rolle !== 'geraet') return;
          const e = geraetEmpfaengt(s.stand, text, s.gastgeber, s.ich);
          if (e.art === 'stand') {
            setMeldung(undefined);
            setzen({ ...s, stand: e.stand });
            if (erstmals) {
              // Into a lesson it was not part of, the names stored here go to the teacher's device, which seats
              // them (or renames a clash). Read before the host's (still empty) list could overwrite them.
              const neuHier = namenSenden(erstmals.vorher, e.stand.kennung, s.ich) || namenAusstehend.current !== undefined;
              // Coming back, the host's list counts even when it is empty: the teacher took the children off.
              hatteKinder.current = !neuHier;
              if (neuHier) {
                const namen = namenLaden();
                namenAusstehend.current = namen;
                kanal.senden(anfrageText({ typ: 'namen', namen }));
              }
              erstmals = undefined;
            }
            // One record of who sits here: the device keeps exactly the names the host gave
            // it. Before the host answered the names it was sent, an empty list there is no reason to forget them.
            const hier = kinderAn(e.stand, s.ich).map((k) => k.name);
            // Sent names count as handed over only when the host's state shows them; until then nothing is wiped.
            const ausstehend = namenAusstehend.current;
            if (ausstehend && namenUebernommen(ausstehend, hier)) namenAusstehend.current = undefined;
            const wartet = namenAusstehend.current !== undefined;
            if (!wartet && (hier.length > 0 || hatteKinder.current)) {
              hatteKinder.current = hier.length > 0 || hatteKinder.current;
              namenVomLehrergeraet(namenMerken(namenLaden(), hier));
            }
            // Its place in this lesson, for a reload (kept on the device only; the screen shows it after one).
            const a = { kennung: e.stand.kennung, ich: s.ich, name: s.name, gastgeber: s.gastgeber, zeit: Date.now() };
            ausweisRef.current = a;
            ausweisGespeichert.current = !wartet && ausweisSpeichern(a);
          } else if (e.art === 'abgelehnt' || e.art === 'fehler') setMeldung(e.fehler);
        }));
        kanal.beiEnde(() => {
          if (kanaele.current.get(ZUM_GASTGEBER) !== kanal) return;
          vomGastgeberGetrennt('Die Verbindung zum Lehrergerät ist beendet.');
          wieder.zurueck(); // its stored place, if it has one: back without a code
        });
        kanal.senden(verbindungText(anmeldung(ausweisRef.current)));
      },
      anfragen(anfrage) {
        const s = sitzungRef.current;
        if (s?.rolle === 'gastgeber') return neuerStand(anwenden(s.stand, anfrage, s.ich, ablauf));
        if (s?.rolle === 'geraet') kanaele.current.get(ZUM_GASTGEBER)?.senden(anfrageText(anfrage));
        return true;
      },
      starten(uebungId, level, zuhoeren, kinder, mehr = {}) {
        const s = sitzungRef.current;
        if (s?.rolle !== 'gastgeber') return false;
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
        const schritte = ablauf(uebungId, level, seed, []);
        if (!schritte) {
          setMeldung('Diese Übung kann nicht auf mehreren Geräten laufen.');
          return false;
        }
        const id = mehr.ersetzt ?? neueAufgabeId(s.stand);
        const gestartet = neuerStand(uebungStarten(s.stand, uebungId, schritte.length, seed, { level, zuhoeren: zuhoerenFuer(schritte, zuhoeren), kinder, ...mehr }));
        if (gestartet) setAnsicht(id);
        return gestartet;
      },
      beenden(aufgabe) {
        const s = sitzungRef.current;
        if (s?.rolle !== 'gastgeber' || gesperrt.current || !neuerStand(uebungBeenden(s.stand, aufgabe))) return;
        gesperrt.current = true;
        setBeendenGesperrt(true);
        window.setTimeout(() => {
          gesperrt.current = false;
          setBeendenGesperrt(false);
        }, BEENDEN_SPERRE_MS);
      },
      fuerAlle(aufgabe, text, spaet) {
        const s = sitzungRef.current;
        if (s?.rolle !== 'gastgeber') return vorlesen(text, undefined, spaet);
        const um = Date.now() + VORLAUF_MS;
        const nachricht = verbindungText({ t: 'spielen', text, um });
        for (const g of geraeteDerAufgabe(s.stand, aufgabe)) kanaele.current.get(g.id)?.senden(nachricht);
        return vorlesen(text, um, spaet);
      },
      melden(m) {
        const s = sitzungRef.current;
        if (s?.rolle === 'geraet') kanaele.current.get(ZUM_GASTGEBER)?.senden(verbindungText({ t: 'meldung', text: m.text, datei: m.datei, wo: m.wo }));
      },
      ping(geraetId) {
        const kanal = kanaele.current.get(geraetId);
        if (!kanal) return;
        const n = [...gesendet.current.keys()].filter((k) => k.startsWith(`${geraetId}:`)).length + 1;
        gesendet.current.set(`${geraetId}:${n}`, performance.now());
        kanal.senden(verbindungText({ t: 'ping', n }));
      },
      geraetEntfernen(geraetId) {
        const s = sitzungRef.current;
        if (s?.rolle !== 'gastgeber') return;
        const kanal = kanaele.current.get(geraetId);
        kanaele.current.delete(geraetId);
        verpasst.current.delete(geraetId);
        entfernte.current.add(geraetId); // an iPad that was away (no channel) hears it when it comes back
        // Tell the iPad first (it would take a bare close for a lost connection and ask to rejoin its old place),
        // then close after a moment: a close right behind the send may drop it.
        if (kanal) {
          kanal.senden(verbindungText({ t: 'entfernt' }));
          window.setTimeout(() => kanal.schliessen(), VOLL_SCHLIESSEN_MS);
        }
        wieder.entfernen(geraetId);
        setVerbunden((alle) => alle.filter((v) => v.id !== geraetId));
        neuerStand(geraetWeg(s.stand, geraetId));
      },
      stundeBeenden() {
        if (sitzungRef.current?.rolle !== 'gastgeber') return;
        const alle = [...kanaele.current.values()];
        kanaele.current.clear();
        endeSenden(alle, verbindungText({ t: 'ende' }));
        verpasst.current.clear();
        entfernte.current.clear();
        window.setTimeout(() => alle.forEach((k) => k.schliessen()), ENDE_MS);
        wieder.beenden();
        sicherungVergessen();
        zaehlerSetzen(0);
        gesendet.current.clear();
        setzen(null);
        setVerbunden([]);
        setMeldung(undefined);
      },
      ohneStunde() {
        if (wieder.anderswo()) {
          // The lesson runs on in another window: its stored place and way back stay.
          ausweisRef.current = undefined;
          setAusweis(undefined);
          wieder.vergessen(true);
        } else {
          ausweisSetzen(undefined);
          wieder.vergessen();
        }
        setMeldung(undefined);
      },
    } satisfies StundeApi;
    const verbund: Verbund = {
      kennung: () => (sitzungRef.current?.rolle === 'gastgeber' ? sitzungRef.current.stand.kennung : undefined),
      ipads: () => (sitzungRef.current?.rolle === 'gastgeber' ? sitzungRef.current.stand.geraete.slice(1).map((g) => g.id) : []),
      kanal: (id) => kanaele.current.get(id),
      aufnehmen: (kanal, id) => stunde.aufnehmen(kanal, id),
      sichern,
      beitreten: (kanal) => stunde.beitreten(kanal),
      ausweis: () => ausweisRef.current,
      verbunden: () => kanaele.current.has(ZUM_GASTGEBER),
    };
    return { api: stunde as StundeApi, verbund, ausweisNachfuehren };
  }, [ablauf, daten, wieder]);
  // Before any page's effect (children's effects run first): a page may hand over a rejoin code at once.
  useLayoutEffect(() => wieder.anbinden(verbund), [wieder, verbund]);
  // Registered before `beobachten`: shown again, the place is looked up first, then the way back is tried.
  useEffect(() => beiFremdemAusweis(ausweisNachfuehren), [ausweisNachfuehren]);
  // An iPad back from a reload takes its place by itself — unless it was opened with a code to use instead.
  useEffect(() => wieder.beobachten(!ausFragment(window.location.hash)), [wieder]);

  const wert = useMemo(
    () => ({ ...api, sitzung, verbunden, meldung, meldungNr, meldungFrisch, ausweis, naechste, ansicht, beendenGesperrt }),
    [api, sitzung, verbunden, meldung, meldungNr, meldungFrisch, ausweis, naechste, ansicht, beendenGesperrt],
  );
  const wiederWert = useMemo(
    (): WiederApi => ({
      ...wiederZustand,
      bereitstellen: (mitKamera) => wieder.bereitstellen(mitKamera),
      versuchen: () => void wieder.versuchen(),
      mitCode: (bytes) => wieder.mitCode(bytes),
    }),
    [wieder, wiederZustand],
  );
  return (
    <Kontext.Provider value={wert}>
      <WiederKontext.Provider value={wiederWert}>{children}</WiederKontext.Provider>
    </Kontext.Provider>
  );
}
