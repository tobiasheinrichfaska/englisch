import { afterEach, describe, expect, it, vi } from 'vitest';
import { kameraFehler, scannerStarten } from '../../src/io/kamera';

afterEach(() => vi.unstubAllGlobals());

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
});
