// Playing the invitation in a loop and listening for it with the microphone (logic/ton/modem.ts). The
// microphone runs without echo cancellation, noise suppression and gain control — those filters would
// remove the tones. A ScriptProcessorNode hands over every sample without a worklet file (the page is one
// file with a strict CSP).
import { AbtastrateZuNiedrig, abtastrateReicht, empfaenger, schleife, type Hoerstand } from '../logic/ton/modem';

/** Why the microphone did not start, in words for the page. */
export function mikrofonFehler(e: unknown): string {
  if (e instanceof AbtastrateZuNiedrig) {
    return 'Dieses Mikrofon ist zu schlecht für den Ton (zum Beispiel ein Bluetooth-Kopfhörer). Bitte stattdessen den Code mit der Kamera scannen.';
  }
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Das Mikrofon ist hier nicht erlaubt (Browser-Frage abgelehnt oder auf dieser Seite gesperrt). Bitte den Code mit der Kamera scannen.';
  }
  // Before NotFoundError: that is also what we throw ourselves when the browser offers no microphone at all.
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'Dieser Browser gibt hier kein Mikrofon frei (nur über https).';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Dieses Gerät hat kein Mikrofon gefunden.';
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Das Mikrofon wird gerade von einer anderen App benutzt (zum Beispiel bei einem Anruf) oder lässt sich nicht starten.';
  }
  return `Das Mikrofon ließ sich nicht starten (${name || String(e)}).`;
}

export interface Ton {
  stop(): void;
}

/** For the page, when a microphone that was on stops delivering. */
export const MIKROFON_WEG = 'Das Mikrofon liefert nichts mehr – bitte neu starten.';
/** How long an interruption may last before it is reported. */
const GEDULD_MS = 2000;

export interface Sender extends Ton {
  /** Plays this invitation round and round (instead of the one before); nothing without one. */
  spielen(nachricht: Uint8Array | undefined): void;
}

/** Make it in a tap: Safari plays sound only from an audio context a tap has started. */
export function einladungsSender(): Sender {
  const ctx = new AudioContext();
  if (!abtastrateReicht(ctx.sampleRate)) {
    void ctx.close().catch(() => undefined);
    throw new AbtastrateZuNiedrig();
  }
  void ctx.resume().catch(() => undefined);
  // A lock or an app switch leaves the context suspended (iOS: 'interrupted') and nothing sounds until it is
  // resumed, while the page still says the sound runs: resume on every change of state and when the page returns.
  const wiederAufnehmen = () => {
    if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined);
  };
  const seite = typeof document === 'undefined' ? undefined : document;
  const sichtbar = () => {
    if (seite?.visibilityState === 'visible') wiederAufnehmen();
  };
  ctx.onstatechange = wiederAufnehmen;
  seite?.addEventListener('visibilitychange', sichtbar);
  let quelle: AudioBufferSourceNode | undefined;
  return {
    spielen(nachricht) {
      quelle?.stop();
      quelle = undefined;
      if (!nachricht) return;
      const samples = schleife(nachricht, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      quelle = ctx.createBufferSource();
      quelle.buffer = buffer;
      quelle.loop = true;
      quelle.connect(ctx.destination);
      quelle.start();
    },
    stop() {
      ctx.onstatechange = null;
      seite?.removeEventListener('visibilitychange', sichtbar);
      void ctx.close().catch(() => undefined);
    },
  };
}

/**
 * The microphone on; `onStand` after every buffer. It stays on until stopped — also while the iPad makes
 * its answer, so the browser names the device's real WLAN address as it does with the camera.
 * `onAus` once, if it stops delivering by itself (the system took it, the audio context does not run);
 * never after stop(). It may come before the returned promise has settled; stopping is the caller's part.
 */
export async function einladungHoeren(
  onStand: (stand: Hoerstand, lautstaerke: number) => void,
  onAus?: () => void,
): Promise<Ton> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no mediaDevices', 'NotFoundError');
  const ctx = new AudioContext();
  let stream: MediaStream | undefined;
  try {
    await ctx.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    const horcher = empfaenger(ctx.sampleRate);
    const quelle = ctx.createMediaStreamSource(stream);
    const knoten = ctx.createScriptProcessor(4096, 1, 1);
    knoten.onaudioprocess = (e) => {
      const samples = e.inputBuffer.getChannelData(0);
      let spitze = 0;
      for (const x of samples) spitze = Math.max(spitze, Math.abs(x));
      onStand(horcher.nimm(samples), spitze);
    };
    quelle.connect(knoten);
    knoten.connect(ctx.destination); // its output stays silent; without a connection it is never called
  } catch (e) {
    for (const spur of stream?.getTracks() ?? []) spur.stop();
    void ctx.close().catch(() => undefined);
    throw e;
  }
  const mikrofon = stream;
  let vorbei = false;
  let warten: ReturnType<typeof setTimeout> | undefined;
  const melden = () => {
    if (vorbei) return;
    vorbei = true;
    clearTimeout(warten);
    onAus?.();
  };
  const gestoert = () => ctx.state !== 'running' || mikrofon.getTracks().some((spur) => spur.muted);
  // An interruption (a call, Siri, another app) may end by itself: only one that lasts is reported.
  const pruefen = () => {
    if (vorbei || !gestoert()) return;
    // Not awaited: while interrupted, resume() may stay pending.
    if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined);
    warten ??= setTimeout(() => {
      warten = undefined;
      if (gestoert()) melden();
    }, GEDULD_MS);
  };
  ctx.onstatechange = pruefen;
  for (const spur of mikrofon.getTracks()) {
    spur.onended = melden;
    spur.onmute = pruefen;
  }
  pruefen();
  return {
    stop() {
      vorbei = true;
      clearTimeout(warten);
      for (const spur of mikrofon.getTracks()) spur.stop();
      void ctx.close().catch(() => undefined);
    },
  };
}
