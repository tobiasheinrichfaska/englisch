// public/sw.js is plain JavaScript outside the type check. On purpose it keeps no copy of
// anything, so no old version of the page can linger. The guard runs the worker with stand-ins for the
// browser; three workers that break the rule show that it fails on them.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const SW = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
const ORT = 'https://example.invalid/app/';

type Handler = (event: unknown) => void;

/** The worker's code without its comments (they may well speak of caches). */
const ohneKommentare = (quelle: string) =>
  quelle.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const VERBOTEN: readonly (readonly [RegExp, string])[] = [
  [/\bcaches\b/, 'uses the Cache API'],
  [/\bindexedDB\b/, 'stores data in IndexedDB'],
  [/\bimportScripts\b/, 'loads further scripts'],
];

/** Runs the worker with stand-ins for the browser; returns every problem found. */
async function pruefen(quelle: string): Promise<string[]> {
  const code = ohneKommentare(quelle);
  const probleme = VERBOTEN.filter(([muster]) => muster.test(code)).map(([, was]) => was);

  const handler = new Map<string, Handler>();
  const zugriffe: string[] = [];
  const abrufe: unknown[] = [];
  let netz: () => Promise<Response> = () => Promise.resolve(new Response('from the server'));
  // Every cache always has a copy, so a worker that would serve one does it here.
  const aufzeichnen = (name: string, antwort: (methode: string) => unknown): unknown =>
    new Proxy(
      {},
      {
        get: (_ziel, methode) =>
          methode === 'then'
            ? undefined
            : () => {
                zugriffe.push(`${name}.${String(methode)}`);
                return Promise.resolve(antwort(String(methode)));
              },
      },
    );
  const kopie = () => new Response('from the cache');
  const cache = aufzeichnen('cache', (m) => (m === 'match' ? kopie() : undefined));
  const caches = aufzeichnen('caches', (m) =>
    m === 'open' ? cache : m === 'match' ? kopie() : m === 'keys' ? [] : undefined,
  );
  const kontext: Record<string, unknown> = {
    caches,
    fetch: (anfrage: unknown) => {
      abrufe.push(anfrage);
      return netz();
    },
    addEventListener: (typ: string, h: Handler) => handler.set(typ, h),
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]) },
    registration: { scope: ORT },
    Response,
    URL,
    console,
  };
  kontext.self = kontext;
  vm.runInContext(quelle, vm.createContext(kontext));

  const warten: unknown[] = [];
  const ereignis = (zusatz: object = {}) => ({ waitUntil: (p: unknown) => warten.push(p), ...zusatz });
  handler.get('install')?.(ereignis());
  handler.get('activate')?.(ereignis());
  await Promise.all(warten);

  const abruf = handler.get('fetch');
  if (!abruf) return [...probleme, 'has no fetch handler (Chrome then offers no install)'];
  /** What the worker answers itself for `anfrage` (nothing = left to the browser). */
  const senden = (anfrage: object): Promise<unknown>[] => {
    const antworten: Promise<unknown>[] = [];
    abruf(
      ereignis({
        request: anfrage,
        respondWith: (a: unknown) => antworten.push(Promise.resolve(a)),
      }),
    );
    return antworten;
  };

  // The page with network: exactly what the server sent, fetched for this very request.
  const seite = { url: ORT, mode: 'navigate', method: 'GET', destination: 'document' };
  const vomServer = new Response('from the server');
  netz = () => Promise.resolve(vomServer);
  abrufe.length = 0;
  const online = senden(seite);
  const [erste] = await Promise.allSettled(online);
  if (online.length === 0) {
    probleme.push('does not answer the page (Chrome ignores an empty fetch handler)');
  } else if (
    online.length > 1 ||
    erste?.status !== 'fulfilled' ||
    erste.value !== vomServer ||
    abrufe[0] !== seite
  ) {
    probleme.push('does not pass the page on from the network unchanged');
  }

  // The page without network: the browser's own error, never something kept.
  netz = () => Promise.reject(new TypeError('Failed to fetch'));
  const offline = await Promise.allSettled(senden(seite));
  if (offline.some((e) => e.status === 'fulfilled')) {
    probleme.push('answers the page from a copy when the network is gone');
  }

  // Every other request, e.g. an MP3 with its range request: left to the browser.
  netz = () => Promise.resolve(new Response('from the server'));
  abrufe.length = 0;
  const ton = senden({
    url: `${ORT}vorlesen/abc.mp3`,
    mode: 'no-cors',
    method: 'GET',
    destination: 'audio',
    headers: { Range: 'bytes=0-' },
  });
  await Promise.allSettled(ton);
  if (ton.length > 0 || abrufe.length > 0) probleme.push('answers other files itself (MP3, icons …)');

  if (zugriffe.length > 0) probleme.push(`touches a cache: ${[...new Set(zugriffe)].join(', ')}`);
  return probleme;
}

// What PWA tutorials usually write: the page from the network, kept, and served from the copy offline.
const NETZ_ZUERST = `
self.addEventListener('install', (e) => e.waitUntil(caches.open('v1').then((c) => c.addAll(['./']))));
self.addEventListener('fetch', (e) => {
  e.respondWith(
    fetch(e.request)
      .then((antwort) => {
        const kopie = antwort.clone();
        caches.open('v1').then((c) => c.put(e.request, kopie));
        return antwort;
      })
      .catch(() => caches.match(e.request)),
  );
});`;

// The stored page first, the network only without a copy.
const CACHE_ZUERST = `
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((treffer) => treffer || fetch(e.request)));
});`;

// Keeps nothing, but Chrome skips an empty handler — and with it the install offer.
const LEER = `self.addEventListener('fetch', () => {});`;

describe('service worker (public/sw.js): never a copy of the page', () => {
  it('passes the page on from the network, leaves every other request alone, keeps nothing', async () => {
    expect(await pruefen(SW)).toEqual([]);
  });

  it('the guard fails on a worker that keeps the page and serves it offline', async () => {
    const probleme = await pruefen(NETZ_ZUERST);
    expect(probleme).toContain('uses the Cache API');
    expect(probleme).toContain('answers the page from a copy when the network is gone');
    expect(probleme.some((p) => p.startsWith('touches a cache: caches.open'))).toBe(true);
  });

  it('the guard fails on a worker that answers from its cache first', async () => {
    const probleme = await pruefen(CACHE_ZUERST);
    expect(probleme).toContain('does not pass the page on from the network unchanged');
    expect(probleme).toContain('answers the page from a copy when the network is gone');
  });

  it('the guard fails on an empty fetch handler (no install offer in Chrome)', async () => {
    expect(await pruefen(LEER)).toEqual([
      'does not answer the page (Chrome ignores an empty fetch handler)',
    ]);
  });

  it('takes over at once: install calls skipWaiting, activate claims the open windows', async () => {
    const aufrufe: string[] = [];
    const handler = new Map<string, Handler>();
    const kontext: Record<string, unknown> = {
      addEventListener: (typ: string, h: Handler) => handler.set(typ, h),
      skipWaiting: () => aufrufe.push('skipWaiting'),
      clients: { claim: () => (aufrufe.push('claim'), Promise.resolve()) },
    };
    kontext.self = kontext;
    vm.runInContext(SW, vm.createContext(kontext));
    handler.get('install')?.({ waitUntil: () => {} });
    const warten: unknown[] = [];
    handler.get('activate')?.({ waitUntil: (p: unknown) => warten.push(p) });
    await Promise.all(warten);
    expect(aufrufe).toEqual(['skipWaiting', 'claim']);
  });
});
