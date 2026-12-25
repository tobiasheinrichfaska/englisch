// Getting an iPad back into the lesson without the two codes: single iPads may lose their connection, and
// joining anew must not be the only way back.
// The host keeps a standing place for every iPad whose identity it knows (io/netz.ts `platzBereiten`). While the
// iPad is connected it gets the place over its channel and keeps it on the device (`Rueckweg`); when its
// connection ends — or after a reload — it takes the place by itself. When that cannot work (the host reloaded,
// the place is spent), the host shows the place as one code „iPad 2 wieder aufnehmen“: the iPad scans it and is
// back, without showing an answer. The two-code join stays as the last way.
// StundeKontext.tsx calls in at a few points (`Verbund` is what it lends back); the pages read `WiederApi`.
import { Fenster, type Frage } from './fenster';
import { eigeneIdentitaet } from './identitaet';
import { platzBereiten, platzNehmen, type Kanal, type Platz } from './netz';
import { beiFremdemRueckweg, rueckwegLaden, rueckwegSpeichern, rueckwegVergessen } from './stundeSpeicher';
import { hoechstens } from './zeit';
import { abstandErreicht } from '../logic/meldungen/meldungen';
import { EREIGNIS_MIN_MS, FENSTER_MS, GEHALTEN_MS, MACHEN_MS, MACHEN_WIEDER_MS, MAX_VERSUCHE, NEU_MS, WIEDER_MS, langeWeg, streuen } from '../logic/stunde/wiederzeiten';
import { ausBase64url, base64url } from '../logic/netz/einladung';
import { fuerMich, gleicheIdentitaet, nurVerdeckt, platzCode, platzCodeLesen, type Identitaet } from '../logic/netz/identitaet';
import { verbindungText } from '../logic/stunde/verbindung';
import { rueckwegFuer, type Ausweis, type Rueckweg } from '../logic/stunde/wieder';

export { EREIGNIS_MIN_MS, GEHALTEN_MS, streuen };

export const FREMDER_CODE =
  'Dieser Code ist für ein anderes iPad – oder dieses iPad kennt die Stunde nicht mehr. Bitte am Lehrergerät „Einladen“ wählen und den Code der Einladung scannen.';
const KEIN_CODE = 'Das ist kein Code von „QR aufnehmen“.';
/** Another window of the app on this iPad has the lesson: this one waits; the tap takes it over. */
export const ANDERES_FENSTER =
  'Die Stunde läuft in einem anderen Fenster auf diesem iPad. Soll sie hier weitergehen: „Noch einmal versuchen“ antippen.';
const VON_SELBST_NICHT = 'Von selbst ging es nicht zurück in die Stunde.';
const GLEICH_NOCHMAL = 'Noch nicht zurück – das iPad versucht es gleich noch einmal.';
/** An iPad is on its way back by itself (trying, or waiting for the next try): its screen stays awake. */
export const kommtZurueck = (z: { readonly verbindet: boolean; readonly hinweis: string | undefined }): boolean =>
  z.verbindet || z.hinweis === GLEICH_NOCHMAL;

/**
 * Only a page in sight takes the lesson back by itself (regression: a second tab of the same iPad took the
 * lesson, and the first one tried in vain from then on). Mostly one page is in sight at a time; a hidden one
 * comes back when it is shown again. Two windows side by side (Split View) ask each other (fenster.ts). While the
 * screen is locked a try could not work anyway.
 */
const imBild = (): boolean => typeof document === 'undefined' || document.visibilityState !== 'hidden';

export interface WiederZustand {
  /** Host: the rejoin code per iPad (device id → bytes) while its place stands ready. */
  readonly codes: ReadonlyMap<string, Uint8Array>;
  /** iPad: it takes its place by itself just now („Verbinde wieder …“). */
  readonly verbindet: boolean;
  /** iPad: it has a way back of its lesson it may try (again). */
  readonly kannVersuchen: boolean;
  /** iPad: why the way back did not work. */
  readonly hinweis: string | undefined;
}

export interface WiederApi extends WiederZustand {
  /**
   * Host, its camera decided: a place for every iPad it knows. With the camera on, a free place naming only a hidden
   * *.local address is made anew (now it carries the real address); without, nothing would be gained.
   */
  bereitstellen(mitKamera: boolean): void;
  /** iPad: try the stored way back now („Noch einmal versuchen“). */
  versuchen(): void;
  /** iPad: a scanned rejoin code — resolves when it is back in the lesson, rejects with a message for the page. */
  mitCode(bytes: Uint8Array): Promise<void>;
}

/** What StundeKontext lends: the lesson as it stands now. */
export interface Verbund {
  /** Host: the lesson's id, undefined when this device leads none. */
  kennung(): string | undefined;
  /** Host: the ids of the lesson's iPads. */
  ipads(): readonly string[];
  /** Host: the live channel to an iPad. */
  kanal(id: string): Kanal | undefined;
  /** Host: a connection came through the place of this iPad. */
  aufnehmen(kanal: Kanal, id: string): void;
  /** Host: the identities changed — keep them with the lesson (Sicherung). */
  sichern(): void;
  /** iPad: back to the host over this channel. */
  beitreten(kanal: Kanal): void;
  /** iPad: its place in the lesson, if it has one. */
  ausweis(): Ausweis | undefined;
  /** iPad: it has a connection to the host now. */
  verbunden(): boolean;
}

export class Wiederaufnahme {
  private v: Verbund | undefined;
  private zustand: WiederZustand = { codes: new Map(), verbindet: false, kannVersuchen: false, hinweis: undefined };
  private readonly hoerer = new Set<() => void>();
  // Host
  private readonly bekannt: Map<string, Identitaet>;
  private readonly plaetze = new Map<string, { readonly platz: Platz; readonly code: Uint8Array }>();
  private readonly entstehend = new Set<string>();
  /** Failed `machen` tries per iPad and the timer of the next one. */
  private readonly machenFehler = new Map<string, number>();
  private readonly machenUhr = new Map<string, number>();
  /**
   * Host: the places an iPad out of the lesson may hold as its way back, kept open when a new place is made for its
   * code (regression: the host made every free place anew after it was hidden or opened „Einladen“, and
   * the iPad's stored place was closed — only a scan helped). At most one per iPad (a flapping network must not
   * pile up connections): a newer held place replaces the older one; each has the timer that closes it.
   */
  private readonly gehalten = new Map<string, Map<Platz, number>>();
  /** Host: the place last sent to each iPad. */
  private readonly gesendet = new Map<string, Platz>();
  // iPad
  private rueckweg: Rueckweg | undefined;
  /** The number of the newest try or scan: an older one that ends later gives way. */
  private versuch = 0;
  private versuche = 0;
  private wieder: number | undefined;
  /** When the last try began (events within EREIGNIS_MIN_MS of it are dropped). */
  private letzterStart = -Infinity;
  /** Before this moment an event-driven try does not use up the counter (the backoff pause is still running). */
  private zaehlenStart = -Infinity; // start of the pause an event waits for (a clock set back counts it as over)
  private zaehlenPause = 0;
  /** The number of the try that asks the other windows just now, and of the one on its way into the lesson (`hatStunde`). */
  private fragt = 0;
  private nimmt = 0;

  constructor(
    identitaeten: ReadonlyMap<string, Identitaet>,
    rueckweg: Rueckweg | undefined,
    private readonly zufall: () => number = Math.random,
    private readonly fenster?: Fenster,
  ) {
    this.bekannt = new Map(identitaeten);
    this.rueckweg = rueckweg;
  }

  static laden(identitaeten: ReadonlyMap<string, Identitaet>): Wiederaufnahme {
    return new Wiederaufnahme(identitaeten, rueckwegLaden(Date.now()), Math.random, new Fenster());
  }

  anbinden(v: Verbund): void {
    this.v = v;
  }

  // For useSyncExternalStore: a snapshot that stays the same object until something changed.
  readonly abonnieren = (f: () => void): (() => void) => {
    this.hoerer.add(f);
    return () => this.hoerer.delete(f);
  };
  readonly lesen = (): WiederZustand => this.zustand;

  private setzen(teil: Partial<Omit<WiederZustand, 'kannVersuchen'>>): void {
    const kannVersuchen = rueckwegFuer(this.v?.ausweis(), this.rueckweg) !== undefined;
    this.zustand = { ...this.zustand, ...teil, kannVersuchen };
    for (const f of this.hoerer) f();
  }

  /** The page's events (both roles): back online, visible again. Returns the function that stops listening. */
  beobachten(sofort: boolean): () => void {
    let verstecktSeit: number | undefined;
    const sichtbar = () => {
      if (document.visibilityState === 'hidden') {
        verstecktSeit = Date.now();
        return;
      }
      if (langeWeg(verstecktSeit, Date.now())) this.erneuern();
      verstecktSeit = undefined;
      this.draussen(true);
    };
    const online = () => {
      this.erneuern();
      this.draussen(true);
    };
    document.addEventListener('visibilitychange', sichtbar);
    window.addEventListener('online', online);
    const zu = this.fenster?.oeffnen((frage) => this.hatStunde(frage));
    if (sofort) this.draussen(true);
    // Not on a page opened with a code to use instead.
    const ende = sofort ? beiFremdemRueckweg(() => this.nachgereicht()) : undefined;
    return () => {
      ende?.();
      zu?.();
      document.removeEventListener('visibilitychange', sichtbar);
      window.removeEventListener('online', online);
    };
  }

  // ---------- Host ----------

  /** Host: the identities to keep with the lesson. */
  identitaeten(): ReadonlyMap<string, Identitaet> {
    return new Map(this.bekannt);
  }

  /** Host: the identity kept for this iPad id, if any. */
  identitaet(id: string): Identitaet | undefined {
    return this.bekannt.get(id);
  }

  /** Host: an iPad joined (`gegenueber` = the identity in its answer, if any): keep it, then hand it its next place. */
  angenommen(id: string, gegenueber: Identitaet | undefined): void {
    this.gehaltenWeg(id); // it is back: the way back it held is no use any more (it gets a new one below)
    const alt = this.bekannt.get(id);
    if (gegenueber && !(alt && gleicheIdentitaet(alt, gegenueber))) {
      this.bekannt.set(id, gegenueber);
      this.platzWeg(id); // made for the identity it had before
      this.v?.sichern();
    }
    this.platzFuer(id);
  }

  bereitstellen(mitKamera: boolean): void {
    for (const id of this.v?.ipads() ?? []) {
      if (!this.bekannt.has(id)) continue;
      const p = this.plaetze.get(id);
      // A free place naming only a hidden *.local address was made without the camera: once more, with it.
      if (!p || (mitKamera && p.platz.frei() && nurVerdeckt(p.platz.angebot))) void this.machen(id);
    }
  }

  /** Host: the iPad is out of the lesson for good. */
  entfernen(id: string): void {
    this.machenLassen(id);
    this.platzWeg(id);
    this.gehaltenWeg(id);
    this.gesendet.delete(id);
    if (this.bekannt.delete(id)) this.v?.sichern();
  }

  /** Host: the lesson ended — no place stays open. */
  beenden(): void {
    for (const id of [...this.machenUhr.keys()]) this.machenLassen(id);
    for (const id of [...this.plaetze.keys()]) this.platzWeg(id);
    for (const id of [...this.gehalten.keys()]) this.gehaltenWeg(id);
    this.gesendet.clear();
    this.bekannt.clear();
  }

  /** Close every place held for this iPad. */
  private gehaltenWeg(id: string): void {
    for (const platz of [...(this.gehalten.get(id)?.keys() ?? [])]) {
      this.gehaltenLoesen(id, platz);
      platz.schliessen();
    }
  }

  /** At most one place is held per iPad: a newly held one replaces (closes) the one held before. */
  private gehaltenSetzen(id: string, platz: Platz): void {
    for (const alt of [...(this.gehalten.get(id)?.keys() ?? [])]) {
      if (alt === platz) continue;
      this.gehaltenLoesen(id, alt);
      alt.schliessen();
    }
    const plaetze = this.gehalten.get(id) ?? new Map<Platz, number>();
    this.gehalten.set(id, plaetze);
    window.clearTimeout(plaetze.get(platz));
    plaetze.set(
      platz,
      window.setTimeout(() => {
        this.gehaltenLoesen(id, platz);
        platz.schliessen();
      }, GEHALTEN_MS),
    );
  }

  /** Forget a held place without closing it (it became a channel or was spent) and stop its timer. */
  private gehaltenLoesen(id: string, platz: Platz): void {
    const plaetze = this.gehalten.get(id);
    const uhr = plaetze?.get(platz);
    if (!plaetze || uhr === undefined) return;
    window.clearTimeout(uhr);
    plaetze.delete(platz);
    if (plaetze.size === 0) this.gehalten.delete(id);
  }

  /** Host, back online or awake again: its ports may be gone — every free place is made anew. */
  private erneuern(): void {
    for (const [id, p] of this.plaetze) if (p.platz.frei()) void this.machen(id);
    // An iPad without a place (its making failed, a retry may be waiting): try now.
    for (const id of this.v?.ipads() ?? []) if (this.bekannt.has(id) && !this.plaetze.has(id)) void this.machen(id);
  }

  /** Stop the retries of making a place for this iPad. */
  private machenLassen(id: string): void {
    window.clearTimeout(this.machenUhr.get(id));
    this.machenUhr.delete(id);
    this.machenFehler.delete(id);
  }

  /** `machen` failed (timeout, exception): try again after a spread, growing pause while the iPad is in the lesson. */
  private machenWieder(id: string): void {
    if (this.machenUhr.has(id) || !this.bekannt.has(id) || this.v?.ipads().includes(id) !== true) return;
    const n = this.machenFehler.get(id) ?? 0;
    this.machenFehler.set(id, n + 1);
    const basis = MACHEN_WIEDER_MS[Math.min(n, MACHEN_WIEDER_MS.length - 1)] ?? 60000;
    this.machenUhr.set(
      id,
      window.setTimeout(() => {
        this.machenUhr.delete(id);
        if (this.bekannt.has(id) && this.v?.ipads().includes(id) === true && !this.plaetze.has(id)) void this.machen(id);
      }, streuen(basis, this.zufall)),
    );
  }

  private platzFuer(id: string): void {
    const p = this.plaetze.get(id);
    if (!p) void this.machen(id);
    else if (p.platz.frei()) this.senden(id);
    // Else something reaches it just now: it becomes a channel or is spent — a new place follows either way.
  }

  private platzWeg(id: string): void {
    const p = this.plaetze.get(id);
    if (!p) return;
    this.plaetze.delete(id);
    p.platz.schliessen();
    this.codesZeigen();
  }

  private codesZeigen(): void {
    this.setzen({ codes: new Map([...this.plaetze].map(([id, p]) => [id, p.code])) });
  }

  /** The place goes to its iPad over the live channel — kept there, it is the way back without a code. */
  private senden(id: string): boolean {
    const p = this.plaetze.get(id);
    const kanal = this.v?.kanal(id);
    const kennung = this.v?.kennung();
    if (!p || !kanal || !kennung) return false;
    // A channel that is not open drops the text: only a delivered place counts as sent (the next channel resends it).
    if (!kanal.senden(verbindungText({ t: 'platz', kennung, code: base64url(p.code) }))) return false;
    this.gesendet.set(id, p.platz);
    return true;
  }

  private async machen(id: string): Promise<void> {
    const ipad = this.bekannt.get(id);
    if (!ipad || this.entstehend.has(id)) return;
    this.entstehend.add(id);
    let platz: Platz | undefined;
    try {
      const bereit = platzBereiten(ipad);
      // A refusal counts as no place: this iPad comes back with the two codes.
      platz = await hoechstens(bereit, MACHEN_MS);
      if (!platz) void bereit.then((spaet) => spaet.schliessen(), () => undefined); // came too late: no use
    } catch {
      platz = undefined;
    } finally {
      this.entstehend.delete(id);
    }
    if (!platz) {
      this.machenWieder(id);
      return;
    }
    this.machenFehler.delete(id);
    const imUnterricht = this.v?.ipads().includes(id) === true;
    if (this.bekannt.get(id) !== ipad || !imUnterricht) {
      // Meanwhile the iPad answered with another identity, or left the lesson: this place is no use.
      platz.schliessen();
      if (imUnterricht && this.bekannt.has(id) && !this.plaetze.has(id)) void this.machen(id);
      return;
    }
    const alt = this.plaetze.get(id);
    if (alt && !alt.platz.frei()) {
      platz.schliessen(); // the old one is being reached just now: it decides
      return;
    }
    const neu = platz;
    const hielt = alt !== undefined && this.gesendet.get(id) === alt.platz;
    this.plaetze.set(id, { platz: neu, code: platzCode(ipad, neu.angebot) });
    this.codesZeigen();
    this.senden(id);
    if (alt && hielt) {
      // The iPad holds the old place as its way back, and nothing says the new one arrived (a dead channel still
      // looks open for a few seconds): the old one stays open next to the new one (its code), until the iPad is
      // back or GEHALTEN_MS have passed; one held before that is closed (`gehaltenSetzen`). A channel that was not
      // open gets the new place with the next one.
      this.gehaltenSetzen(id, alt.platz);
    } else alt?.platz.schliessen();
    neu.kommt.then(
      (kanal) => {
        this.gehaltenLoesen(id, neu);
        if (this.plaetze.get(id)?.platz === neu) {
          this.plaetze.delete(id);
          this.codesZeigen();
        }
        // Closed again before it became the iPad's connection (a scan and an automatic try raced, the iPad kept the
        // other one — regression): the iPad must not be left without a place.
        kanal.beiEnde(() => {
          if (!this.plaetze.has(id)) this.platzFuer(id);
        });
        this.v?.aufnehmen(kanal, id);
      },
      () => {
        this.gehaltenLoesen(id, neu);
        if (this.plaetze.get(id)?.platz !== neu) return; // replaced or taken out
        this.plaetze.delete(id);
        this.codesZeigen();
        window.setTimeout(() => {
          if (!this.plaetze.has(id)) this.platzFuer(id);
        }, NEU_MS);
      },
    );
  }

  // ---------- iPad ----------

  /** iPad: the host sent its standing place — kept here and on the device, it is the way back. */
  platzEmpfangen(kennung: string, code: string): void {
    this.rueckweg = { kennung, code, zeit: Date.now() };
    rueckwegSpeichern(this.rueckweg);
    this.versuche = 0;
    this.setzen({});
  }

  /** iPad: another window of this device has the lesson; this one waits. */
  anderswo(): boolean {
    return this.zustand.hinweis === ANDERES_FENSTER;
  }

  /** What another window's question gets: yes from a page in sight that has the lesson or is ahead in taking it. */
  private hatStunde(frage: Frage): boolean {
    if (!imBild()) return false; // it gives way, and comes back when it is shown again
    if (this.v?.verbunden() || this.nimmt !== 0) return true;
    if (this.fragt === 0 || !this.fenster) return false;
    // Both ask at about the same moment (back online): one goes first, the other gives way, whoever asked earlier.
    const rang = this.anderswo() ? 0 : 1;
    const voran = rang > frage.rang || (rang === frage.rang && this.fenster.ich > frage.von);
    if (!voran) this.fenster.nachgeben();
    return voran;
  }

  /**
   * iPad: no way back any more (the lesson ended, the iPad left it, or this device leads now). `nurHier`: only this
   * page forgets it; what is stored belongs to another page of the device.
   */
  vergessen(nurHier = false): void {
    this.versuch += 1;
    this.versuche = 0;
    window.clearTimeout(this.wieder);
    this.rueckweg = undefined;
    if (!nurHier) rueckwegVergessen();
    this.setzen({ verbindet: false, hinweis: undefined });
  }

  /** iPad: its connection ended — take the stored place by itself (a few times at most). */
  zurueck(ausEreignis = false): void {
    if (!imBild()) return; // when it is shown again (beobachten)
    if (this.versuche >= MAX_VERSUCHE) this.setzen({});
    else void this.versuchen(ausEreignis ? abstandErreicht(this.zaehlenStart, Date.now(), this.zaehlenPause) : true, true);
  }

  /**
   * An event (back online, visible again) starts a try at most every EREIGNIS_MIN_MS, and uses up the counter only
   * when the backoff pause since the last failed try is over — a flapping network must not burn the tries at once.
   * The timer of the backoff itself always counts.
   */
  private draussen(ausEreignis = false): void {
    if (!this.v?.ausweis() || this.v.verbunden()) return;
    if (ausEreignis && !abstandErreicht(this.letzterStart, Date.now(), EREIGNIS_MIN_MS)) return;
    this.zurueck(ausEreignis);
  }

  /**
   * A page opened in the seconds between joining and the way back being stored has none and nothing to try: it takes
   * it (or says that the other window has the lesson) once the other page of this device got it (regression: it
   * waited for a scan for good, also after the other page was closed).
   */
  private nachgereicht(): void {
    if (rueckwegFuer(this.v?.ausweis(), this.rueckweg) || !rueckwegLaden(Date.now())) return;
    this.draussen();
  }

  /** `selbst`: no tap asked for it, so another window in sight that has the lesson keeps it. */
  async versuchen(zaehlen = true, selbst = false): Promise<void> {
    const v = this.v;
    window.clearTimeout(this.wieder);
    // A newer place may lie on the device (another page of it received one): the newest counts.
    const gespeichert = rueckwegLaden(Date.now());
    if (gespeichert && (!this.rueckweg || gespeichert.zeit > this.rueckweg.zeit)) this.rueckweg = gespeichert;
    const weg = rueckwegFuer(v?.ausweis(), this.rueckweg);
    const bytes = weg && ausBase64url(weg.code);
    if (!v || !bytes || v.verbunden() || this.zustand.verbindet) {
      // No try follows (the timer is stopped above): „… versucht es gleich noch einmal“ from before would be wrong.
      this.setzen({ hinweis: undefined });
      return;
    }
    const nr = ++this.versuch;
    this.letzterStart = Date.now();
    if (selbst && this.fenster) {
      // A waiting window looks silently, again and again: its screen must not change each time.
      if (!this.anderswo()) this.setzen({ verbindet: true, hinweis: undefined });
      this.fragt = nr;
      const belegt = await this.fenster.belegt(this.anderswo() ? 0 : 1);
      if (this.fragt === nr) this.fragt = 0;
      if (nr !== this.versuch) return;
      if (v.verbunden()) {
        this.setzen({ verbindet: false });
        return;
      }
      if (belegt) {
        this.setzen({ verbindet: false, hinweis: ANDERES_FENSTER });
        this.wieder = window.setTimeout(() => this.draussen(), FENSTER_MS); // that window may close or crash
        return;
      }
    }
    if (zaehlen) this.versuche += 1;
    this.setzen({ verbindet: true, hinweis: undefined });
    this.nimmt = nr;
    try {
      const kanal = await this.nehmen(bytes);
      if (nr !== this.versuch) {
        kanal.schliessen(); // a scan or „Nicht mehr in der Stunde“ came in between
        return;
      }
      if (v.verbunden()) {
        kanal.schliessen();
        this.setzen({ verbindet: false });
        return;
      }
      this.rueckweg = undefined; // used: the host sends the next one
      rueckwegVergessen();
      v.beitreten(kanal);
      this.setzen({ verbindet: false });
    } catch {
      if (nr !== this.versuch) return;
      const basis = WIEDER_MS[Math.max(this.versuche, 1) - 1];
      const pause = basis === undefined ? undefined : streuen(basis, this.zufall);
      this.setzen({ verbindet: false, hinweis: pause === undefined ? VON_SELBST_NICHT : GLEICH_NOCHMAL });
      if (pause !== undefined) {
        if (zaehlen) {
          this.zaehlenStart = Date.now();
          this.zaehlenPause = pause;
        } // only a counted try starts the pause an event waits for
        // A tap asked for the lesson here: its next tries do not ask the other window either.
        this.wieder = window.setTimeout(() => (selbst ? this.draussen() : void this.nochmal()), pause);
      }
    } finally {
      if (this.nimmt === nr) this.nimmt = 0;
    }
  }

  private nochmal(): Promise<void> | undefined {
    return this.v?.verbunden() || !imBild() || this.versuche >= MAX_VERSUCHE ? undefined : this.versuchen();
  }

  async mitCode(bytes: Uint8Array): Promise<void> {
    const v = this.v;
    if (!v) throw new Error(KEIN_CODE);
    if (v.verbunden()) return; // back already (by itself, while the code was scanned)
    let kanal: Kanal;
    try {
      kanal = await this.nehmen(bytes);
    } catch (e) {
      if (v.verbunden()) return; // an automatic try reached the place first: back all the same
      throw e;
    }
    if (v.verbunden()) {
      kanal.schliessen(); // an automatic try was quicker
      // The scanned place is spent now: if the host had sent it as the way back, it is no use (a new one comes).
      if (this.rueckweg && this.rueckweg.code === base64url(bytes)) {
        this.rueckweg = undefined;
        rueckwegVergessen();
      }
      return;
    }
    this.versuch += 1; // an automatic try still running gives way (its channel, if it comes, is closed)
    window.clearTimeout(this.wieder);
    this.rueckweg = undefined; // the place it had is gone: the host sends a new one
    rueckwegVergessen();
    v.beitreten(kanal);
    this.setzen({ verbindet: false, hinweis: undefined });
  }

  /** The place in a rejoin code — only one meant for this iPad: a wrong code says so before any network. */
  private async nehmen(bytes: Uint8Array): Promise<Kanal> {
    const p = platzCodeLesen(bytes);
    if (!p) throw new Error(KEIN_CODE);
    const ich = await eigeneIdentitaet();
    if (!fuerMich(p.kennzeichen, ich.zugang)) throw new Error(FREMDER_CODE);
    return platzNehmen(p.angebot, ich);
  }
}
