// Playing the invitation in a loop and listening for it with the microphone (logic/ton/modem.ts). The
// microphone runs without echo cancellation, noise suppression and gain control — those filters would
// remove the tones. A ScriptProcessorNode hands over every sample without a worklet file (the page is one
// file with a strict CSP).
import { empfaenger, schleife, type Hoerstand } from '../logic/ton/modem';

/** Why the microphone did not start, in words for the page. */
export function mikrofonFehler(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Das Mikrofon ist hier nicht erlaubt (Browser-Frage abgelehnt oder auf dieser Seite gesperrt). Bitte den Code mit der Kamera scannen.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Dieses Gerät hat kein Mikrofon gefunden.';
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return 'Dieser Browser gibt hier kein Mikrofon frei (nur über https).';
  return `Das Mikrofon ließ sich nicht starten (${name || String(e)}).`;
}

export interface Ton {
  stop(): void;
}

export interface Sender extends Ton {
  /** Plays this invitation round and round (instead of the one before); nothing without one. */
  spielen(nachricht: Uint8Array | undefined): void;
}

/** Make it in a tap: Safari plays sound only from an audio context a tap has started. */
export function einladungsSender(): Sender {
  const ctx = new AudioContext();
  void ctx.resume();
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
      void ctx.close();
    },
  };
}

/**
 * The microphone on; `onStand` after every buffer. It stays on until stopped — also while the iPad makes
 * its answer, so the browser names the device's real WLAN address as it does with the camera.
 */
export async function einladungHoeren(onStand: (stand: Hoerstand, lautstaerke: number) => void): Promise<Ton> {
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
    void ctx.close();
    throw e;
  }
  const mikrofon = stream;
  return {
    stop() {
      for (const spur of mikrofon.getTracks()) spur.stop();
      void ctx.close();
    },
  };
}
