import { afterEach, describe, expect, it, vi } from 'vitest';
import { scannerStarten } from '../../src/io/kamera';

afterEach(() => vi.unstubAllGlobals());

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
