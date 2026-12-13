// Plays the MP3 of a text (files next to the page in vorlesen/). One clip at a time; a new tap stops
// the old one. MP3 only — no voice of the device ever speaks (device voices differ and sound
// poor): without a file the page says that the recording is missing.
import roh from '../daten/vorlesen.json';
import { wartezeit } from '../logic/stunde/uhr';
import { mp3Fuer } from '../logic/uebungen/sprechen';
import { vorlesenLesen, type Vorlesen } from '../logic/uebungen/typen';

export type VorlesErgebnis = 'mp3' | 'fehlt' | 'fehler';

let liste: Vorlesen | undefined;
let listeFehler: string | undefined;
try {
  liste = vorlesenLesen(roh);
} catch (e) {
  listeFehler = e instanceof Error ? e.message : String(e);
}

/** A broken MP3 list is shown on the page (never only logged). */
export const vorlesenFehler = (): string | undefined => listeFehler;

// One element for every clip of the page: iPadOS lets a page play sound only in answer to a tap — once a tap has
// played this element, it may play again later without one (a clip the teacher's device starts on every iPad,
// „🔊 Für alle“). A new clip stops the old one; `aufruf` tells the calls apart.
let ton: HTMLAudioElement | undefined;
let aufruf = 0;
/** Ends the running call: its promise resolves (no hint) and its timer goes. */
let beenden: (() => void) | undefined;

/** A clip that started playing: what „Klingt falsch?“ reports (logic/meldungen). */
export interface Gespielt {
  readonly text: string;
  readonly datei: string;
  readonly wo: string;
}

let ort = '';
const beimSpielen = new Set<(g: Gespielt) => void>();

/** Where the page is („Rechnen › Plus · Level 3“): goes with every clip played from now on. */
export function ortSetzen(wo: string): void {
  ort = wo;
}

/** Called each time a clip starts to sound; returns the way to stop listening. */
export function beimAbspielen(f: (g: Gespielt) => void): () => void {
  beimSpielen.add(f);
  return () => beimSpielen.delete(f);
}

export function anhalten(): void {
  aufruf += 1;
  beenden?.();
  beenden = undefined;
  ton?.pause();
}

/** How long a clip may take to start before the page says that reading aloud did not work. */
const START_MS = 4000;

/** A clip has sounded on this page: the element is free for clips started without a tap. */
let freigegeben = false;

/**
 * Taps anywhere on the page play the element once without sound, so that a clip the teacher's device starts later
 * may sound on this device too (iPadOS lets an element play without a tap only after a tap has played it). Listens to
 * pointerdown, pointerup, touchend, click and keydown (which of them counts as a tap differs between browsers: by the
 * HTML rules a touch's pointerdown does not, its pointerup and touchend do) until a play has worked.
 * Called once from main.tsx.
 */
export function tonFreischaltenBeimErstenTipp(): void {
  const arten = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
  const fertig = () => arten.forEach((a) => window.removeEventListener(a, freischalten, true));
  function freischalten() {
    if (freigegeben) return fertig();
    const erster = liste ? Object.values(liste.dateien)[0] : undefined;
    const t = (ton ??= new Audio());
    if (!erster || !t.paused) return; // something sounds: it was started in a tap, or will tell by `freigegeben`
    const nr = aufruf;
    const quelle = `vorlesen/${erster}`;
    t.muted = true;
    t.src = quelle;
    // A tap that also starts a clip (🔊 as the first tap) takes the element over: then nothing is paused here. A clip
    // set for a moment just ahead („🔊 Für alle“) gets its own source back when it starts (`los`).
    t.play().then(
      () => {
        freigegeben = true;
        fertig();
        if (nr === aufruf && t.getAttribute('src') === quelle) t.pause();
        t.muted = false;
      },
      () => {
        t.muted = false;
      },
    );
  }
  arten.forEach((a) => window.addEventListener(a, freischalten, true));
}

/**
 * Plays the text's MP3 — at once (called straight from a tap: no await before `play`, iPad and Android allow
 * sound only in answer to a touch), or at `beginn` (Date.now() time; the teacher's device has it played on every
 * iPad at once, logic/stunde/uhr.ts). A call stopped by a newer one resolves 'mp3' (no hint).
 * `spaet` is called when the clip starts to sound after all, though the call already resolved 'fehler' (slow network:
 * the file came after START_MS) — the caller takes its hint back then.
 */
export function vorlesen(text: string, beginn?: number, spaet?: () => void): Promise<VorlesErgebnis> {
  anhalten();
  const nr = aufruf;
  const pfad = liste ? mp3Fuer(liste, text) : undefined;
  if (!pfad) return Promise.resolve('fehlt');
  const t = (ton ??= new Audio());
  t.muted = false;
  t.src = pfad;
  const warten = beginn === undefined ? 0 : wartezeit(beginn, undefined, Date.now());
  return new Promise((aufloesen) => {
    let start: number | undefined;
    let ergebnis: VorlesErgebnis | undefined; // how the call resolved (the first answer counts)
    const fertig = (r: VorlesErgebnis) => {
      ergebnis ??= r;
      aufloesen(r);
    };
    // A clip that never starts must not fail silently (seen with Playwright's WebKit, which loaded
    // nothing and said nothing) — after START_MS without sound the page shows a hint.
    const frist = window.setTimeout(() => {
      if (nr === aufruf) fertig('fehler');
    }, START_MS + warten);
    beenden = () => {
      window.clearTimeout(frist);
      window.clearTimeout(start);
      fertig('mp3');
    };
    const gespielt: Gespielt = { text, datei: pfad.split('/').pop() ?? '', wo: ort };
    t.onplaying = () => {
      // The first-tap unlock plays another clip muted on this element: that is no sound of this clip (which may
      // have been refused earlier and still holds `nr === aufruf`).
      if (nr !== aufruf || t.muted) return;
      freigegeben = true;
      window.clearTimeout(frist);
      for (const f of beimSpielen) f(gespielt);
      if (ergebnis === 'fehler') spaet?.();
    };
    t.onended = () => {
      if (nr === aufruf) fertig('mp3');
    };
    t.onerror = () => {
      if (nr !== aufruf) return;
      window.clearTimeout(frist);
      fertig('fehler');
    };
    const los = () => {
      if (nr !== aufruf) return;
      // A tap while it waited may have unlocked the sound with another clip (regression: it then played „A“).
      if (t.getAttribute('src') !== pfad) t.src = pfad;
      t.muted = false;
      t.play().catch((e: unknown) => {
        if (nr !== aufruf) return;
        window.clearTimeout(frist);
        // A newer tap paused this one: no error.
        fertig(e instanceof DOMException && e.name === 'AbortError' ? 'mp3' : 'fehler');
      });
    };
    if (warten === 0) los();
    else {
      t.load(); // loaded while the others get the message
      start = window.setTimeout(los, warten);
    }
  });
}
