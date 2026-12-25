// Rear (or only) camera → frames → jsQR (Apache-2.0). Frames
// are scaled down before decoding: fast enough, and a code filling much of the picture still has
// several pixels per module.
import jsQR from 'jsqr';

const MAX_SEITE = 1000;
const TAKT_MS = 80;

export interface Scanner {
  stop(): void;
}

/** Why the camera did not start, in words for the page. */
export function kameraFehler(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Die Kamera ist hier nicht erlaubt (Browser-Frage abgelehnt oder auf dieser Seite gesperrt).';
  }
  // Before NotFoundError: that is also what we throw ourselves when the browser offers no camera at all.
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'Dieser Browser gibt hier keine Kamera frei (nur über https).';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Dieses Gerät hat keine Kamera gefunden.';
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Die Kamera wird gerade von einer anderen App benutzt oder lässt sich nicht starten.';
  }
  return `Die Kamera ließ sich nicht starten (${name || String(e)}).`;
}

/**
 * The camera on, without a picture (for iPads that join straight from the camera app's
 * link): while a page may use the camera, Safari and Chrome name the device's real WLAN address in WebRTC
 * instead of a *.local name a local network often cannot resolve. Held until the answer
 * is made, then stopped.
 */
export async function kameraFreigabe(): Promise<Scanner> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no mediaDevices', 'NotFoundError');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  return {
    stop() {
      for (const spur of stream.getTracks()) spur.stop();
    },
  };
}

/**
 * The camera picture in `video`; every code it sees goes to `onCode` until stopped. `weg` = the camera view was left:
 * the camera goes off at once, also while it is still starting — in WebKit play() may never settle once the video is
 * out of the page, so nothing may wait for it.
 */
export async function scannerStarten(video: HTMLVideoElement, onCode: (text: string) => void, weg?: AbortSignal): Promise<Scanner> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no mediaDevices', 'NotFoundError');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  let gestoppt = false;
  let takt = 0;
  const stop = () => {
    gestoppt = true;
    clearTimeout(takt);
    for (const spur of stream.getTracks()) spur.stop();
    if (video.srcObject === stream) video.srcObject = null;
  };
  if (weg?.aborted) {
    stop();
    throw new DOMException('left while the camera was starting', 'AbortError');
  }
  weg?.addEventListener('abort', stop, { once: true });
  video.srcObject = stream;
  video.muted = true;
  video.setAttribute('playsinline', 'true');
  try {
    await video.play();
  } catch (fehler) {
    stop(); // else the camera stays lit and held
    throw fehler;
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const schauen = () => {
    if (gestoppt) return;
    try {
      if (ctx && video.videoWidth > 0) {
        const faktor = Math.min(1, MAX_SEITE / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * faktor);
        canvas.height = Math.round(video.videoHeight * faktor);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const bild = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(bild.data, bild.width, bild.height, { inversionAttempts: 'dontInvert' });
        if (code?.data) onCode(code.data);
      }
    } catch {
      // One bad frame (or a failing onCode) must not end the scanning with the camera still lit.
    } finally {
      if (!gestoppt) takt = window.setTimeout(schauen, TAKT_MS);
    }
  };
  schauen();
  return { stop };
}
