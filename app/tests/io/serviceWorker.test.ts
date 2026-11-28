// Registering public/sw.js: only for a page from a web server, never from the disk (file://, where
// the app is opened for local tests); a refusal comes back with its reason instead of being thrown.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceWorkerAnmelden, serviceWorkerMoeglich } from '../../src/io/serviceWorker';

afterEach(() => {
  vi.unstubAllGlobals();
});

function seite(protocol: string, serviceWorker?: { register: (pfad: string) => Promise<unknown> }) {
  vi.stubGlobal('location', { protocol });
  vi.stubGlobal('navigator', serviceWorker ? { serviceWorker } : {});
}

describe('service worker registration', () => {
  it('only over http(s)', () => {
    expect(serviceWorkerMoeglich('https:')).toBe(true);
    expect(serviceWorkerMoeglich('http:')).toBe(true);
    expect(serviceWorkerMoeglich('file:')).toBe(false);
    expect(serviceWorkerMoeglich('about:')).toBe(false);
  });

  it('registers ./sw.js next to the page', async () => {
    const register = vi.fn(() => Promise.resolve({}));
    seite('https:', { register });
    await expect(serviceWorkerAnmelden()).resolves.toEqual({ art: 'angemeldet' });
    expect(register).toHaveBeenCalledWith('./sw.js');
  });

  it('leaves a page opened from the disk alone', async () => {
    const register = vi.fn(() => Promise.resolve({}));
    seite('file:', { register });
    await expect(serviceWorkerAnmelden()).resolves.toEqual({
      art: 'uebersprungen',
      grund: 'Seite über file:',
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('a browser without service workers (insecure address, some private windows) is skipped', async () => {
    seite('http:');
    await expect(serviceWorkerAnmelden()).resolves.toEqual({
      art: 'uebersprungen',
      grund: 'Browser ohne Service Worker',
    });
  });

  it('a refusal comes back with its reason (e.g. sw.js missing on the server)', async () => {
    seite('https:', { register: () => Promise.reject(new TypeError('bad HTTP response code (404)')) });
    await expect(serviceWorkerAnmelden()).resolves.toEqual({
      art: 'fehler',
      grund: 'bad HTTP response code (404)',
    });
  });
});
