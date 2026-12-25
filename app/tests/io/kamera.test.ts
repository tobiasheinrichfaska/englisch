import { afterEach, describe, expect, it, vi } from 'vitest';
import jsQR from 'jsqr';
import { kameraFehler, scannerStarten } from '../../src/io/kamera';

vi.mock('jsqr', () => ({ default: vi.fn(() => null) }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('kameraFehler', () => {
  const mitKamera = () => vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => Promise.reject(new Error()) } });

  it('regression: a refused camera does not promise a text field the joining device does not have', () => {
    mitKamera();
    for (const name of ['NotAllowedError', 'SecurityError']) {
      const text = kameraFehler(new DOMException('', name));
      expect(text).toMatch(/nicht erlaubt/);
      expect(text).not.toMatch(/Antwort/);
    }
  });

  it('regression: without mediaDevices it names https, not a missing camera', () => {
    vi.stubGlobal('navigator', {});
    expect(kameraFehler(new DOMException('no mediaDevices', 'NotFoundError'))).toMatch(/nur über https/);
  });

  it('regression: a camera another app holds is explained in German, not as a raw error name', () => {
    mitKamera();
    for (const name of ['NotReadableError', 'AbortError']) {
      const text = kameraFehler(new DOMException('', name));
      expect(text).toMatch(/anderen App/);
      expect(text).not.toMatch(/Error/);
    }
  });

  it('with mediaDevices a NotFoundError still means no camera', () => {
    mitKamera();
    expect(kameraFehler(new DOMException('', 'NotFoundError'))).toMatch(/keine Kamera gefunden/);
  });
});

describe('scannerStarten', () => {
  it('regression: when video.play() is refused the camera is released, not left lit', async () => {
    const stop = vi.fn();
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop }, { stop }] }) },
    });
    const video = {
      srcObject: null as unknown,
      muted: false,
      setAttribute: () => undefined,
      play: () => Promise.reject(new DOMException('refused', 'NotAllowedError')),
    };
    await expect(scannerStarten(video as unknown as HTMLVideoElement, () => undefined)).rejects.toThrow('refused');
    expect(stop).toHaveBeenCalledTimes(2);
    expect(video.srcObject).toBeNull();
  });

  /** A camera of two tracks and a video whose play() never settles (WebKit, once the video is out of the page). */
  const haengend = () => {
    const stop = vi.fn();
    const spuren = { getTracks: () => [{ stop }, { stop }] };
    const video = { srcObject: null as unknown, muted: false, setAttribute: () => undefined, play: vi.fn(() => new Promise<void>(() => undefined)) };
    return { stop, spuren, video, el: video as unknown as HTMLVideoElement };
  };

  it('regression: left before the camera was there, it goes off although play() would never settle', async () => {
    const { stop, spuren, video, el } = haengend();
    let da: (s: unknown) => void = () => undefined;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => new Promise((r) => (da = r)) } });
    const weg = new AbortController();
    const lauf = scannerStarten(el, () => undefined, weg.signal);
    lauf.catch(() => undefined);
    weg.abort();
    da(spuren);
    await vi.waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
    await expect(lauf).rejects.toThrow('left');
    expect(video.play).not.toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
  });

  it('regression: left while play() is pending, the camera goes off at once', async () => {
    const { stop, spuren, video, el } = haengend();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => Promise.resolve(spuren) } });
    const weg = new AbortController();
    void scannerStarten(el, () => undefined, weg.signal);
    await vi.waitFor(() => expect(video.play).toHaveBeenCalled());
    expect(stop).not.toHaveBeenCalled();
    weg.abort();
    expect(stop).toHaveBeenCalledTimes(2);
    expect(video.srcObject).toBeNull();
  });

  it('regression: an exception in one tick does not stop the scanning', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => undefined }] }) },
    });
    const bild = { data: new Uint8ClampedArray(4), width: 1, height: 1 };
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: () => undefined, getImageData: () => bild }) }),
    });
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.mocked(jsQR).mockReturnValue({ data: 'x' } as never);
    const video = { srcObject: null as unknown, muted: false, videoWidth: 1, videoHeight: 1, setAttribute: () => undefined, play: () => Promise.resolve() };
    const onCode = vi.fn(() => {
      throw new Error('boom');
    });
    const scanner = await scannerStarten(video as unknown as HTMLVideoElement, onCode);
    await vi.advanceTimersByTimeAsync(400);
    scanner.stop();
    expect(onCode.mock.calls.length).toBeGreaterThan(2);
  });
});
