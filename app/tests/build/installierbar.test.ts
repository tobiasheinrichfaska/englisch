// Installable (iPad: Safari „Zum Home-Bildschirm“, Android: Chrome „App installieren“): manifest,
// icons and the links in the page fit together.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = new URL('../../', import.meta.url);
const oeffentlich = new URL('public/', app);
const index = readFileSync(new URL('index.html', app), 'utf8');

interface Bild {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: string;
}

interface Manifest {
  readonly [feld: string]: unknown;
  readonly icons: readonly Bild[];
}

const manifest = JSON.parse(
  readFileSync(new URL('manifest.json', oeffentlich), 'utf8'),
) as Manifest;

/** Width and height from the PNG header (IHDR follows the 8-byte signature). */
function pngKopf(name: string): { breite: number; hoehe: number; farbtyp: number } {
  const bytes = readFileSync(new URL(name, oeffentlich));
  expect([...bytes.subarray(0, 8)], name).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(bytes.toString('ascii', 12, 16), name).toBe('IHDR');
  return { breite: bytes.readUInt32BE(16), hoehe: bytes.readUInt32BE(20), farbtyp: bytes[25] ?? -1 };
}

/** The value of `attribut` in the first tag matching `tag` (index.html is written by hand). */
function wert(tag: RegExp, attribut: string): string | undefined {
  const gefunden = tag.exec(index)?.[0];
  return gefunden ? new RegExp(`\\s${attribut}="([^"]*)"`).exec(gefunden)?.[1] : undefined;
}

const meta = (name: string) => wert(new RegExp(`<meta\\b[^>]*\\sname="${name}"[^>]*>`), 'content');
const link = (rel: string) => wert(new RegExp(`<link\\b[^>]*\\srel="${rel}"[^>]*>`), 'href');

/** Stays inside the app's folder on the server: no address, no path from the domain root. */
const relativ = (pfad: string) => !pfad.startsWith('/') && !pfad.includes(':');

describe('installable: the web app manifest', () => {
  it('names the app and opens it standalone from its own folder', () => {
    expect(manifest).toMatchObject({
      name: 'englisch',
      short_name: 'englisch',
      lang: 'de',
      start_url: './',
      scope: './',
      display: 'standalone',
      theme_color: '#1a7f37',
      background_color: '#f6f8fa',
    });
    // Chrome installs nothing whose manifest points to a store app instead.
    expect(manifest.prefer_related_applications ?? false).toBe(false);
  });

  it('every address in it stays relative — the app lives in a subfolder of the site', () => {
    for (const pfad of [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)]) {
      expect(typeof pfad === 'string' && relativ(pfad), String(pfad)).toBe(true);
    }
  });

  it('icons 192 and 512 for any use plus a maskable one; each file has the stated pixel size', () => {
    const fuerAlles = manifest.icons.filter((i) => (i.purpose ?? 'any').split(' ').includes('any'));
    expect(fuerAlles.map((i) => i.sizes).sort()).toEqual(['192x192', '512x512']);
    expect(manifest.icons.filter((i) => i.purpose === 'maskable').map((i) => i.sizes)).toEqual([
      '512x512',
    ]);
    for (const bild of manifest.icons) {
      expect(bild.type, bild.src).toBe('image/png');
      expect(existsSync(new URL(bild.src, oeffentlich)), bild.src).toBe(true);
      const { breite, hoehe } = pngKopf(bild.src);
      expect(`${breite}x${hoehe}`, bild.src).toBe(bild.sizes);
    }
  });

  it('icons are opaque RGB (iOS fills transparent corners black, Android masks the maskable one)', () => {
    for (const name of [...manifest.icons.map((i) => i.src), 'apple-touch-icon.png']) {
      expect(pngKopf(name).farbtyp, name).toBe(2);
    }
  });
});

describe('installable: the page', () => {
  it('links the manifest and the touch icon for the iPad (180 × 180), both relative', () => {
    expect(link('manifest')).toBe('manifest.json');
    expect(link('apple-touch-icon')).toBe('apple-touch-icon.png');
    expect(pngKopf('apple-touch-icon.png')).toMatchObject({ breite: 180, hoehe: 180 });
  });

  it('has the home-screen tags; colour and title match the manifest', () => {
    expect(meta('apple-mobile-web-app-capable')).toBe('yes');
    // Chrome warns about the apple tag alone.
    expect(meta('mobile-web-app-capable')).toBe('yes');
    expect(meta('apple-mobile-web-app-title')).toBe(manifest.short_name);
    expect(meta('theme-color')).toBe(manifest.theme_color);
  });

  it('registers the service worker next to the page (public/sw.js)', () => {
    const io = readFileSync(new URL('src/io/serviceWorker.ts', app), 'utf8');
    expect(io).toContain("register('./sw.js')");
    expect(existsSync(new URL('sw.js', oeffentlich))).toBe(true);
    expect(readFileSync(new URL('src/main.tsx', app), 'utf8')).toContain('serviceWorkerAnmelden()');
  });
});
