import { readFileSync } from 'node:fs';
import { pruefsumme, veroeffentlichen, type Datei, type Ziel } from '../../src/build/veroeffentlichen.ts';

const TON = `vorlesen/${'a'.repeat(40)}.mp3`;
const SEITE = [
  'index.html',
  'sw.js',
  'manifest.json',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
];
const bytes = (text: string) => new TextEncoder().encode(text);
const build = (): Datei[] => [...SEITE, TON].map((pfad) => ({ pfad, inhalt: bytes(`neu ${pfad}`) }));
const ZIEL: Ziel = { zone: 'zone-x', adresse: 'beispiel.b-cdn.net', passwort: 'geheim-123' };
const FREI = 'camera=(self), microphone=(self), geolocation=()';

/** A storage zone in memory, with the public address in front of it. */
function bunny(start: Record<string, string> = {}, opts: { policy?: string; putStatus?: number } = {}) {
  const speicher = new Map<string, Uint8Array>(
    Object.entries(start).map(([pfad, text]) => [pfad, bytes(text)]),
  );
  const abgelegt: string[] = [];
  const anfragen: { url: string; init: RequestInit | undefined }[] = [];
  const meldungen: string[] = [];
  const holen = async (url: string, init?: RequestInit): Promise<Response> => {
    anfragen.push({ url, init });
    const u = new URL(url);
    if (u.host === 'storage.bunnycdn.com') {
      const pfad = u.pathname.replace('/zone-x/', '');
      if (init?.method === 'PUT') {
        if (opts.putStatus) return new Response(null, { status: opts.putStatus });
        abgelegt.push(pfad);
        speicher.set(pfad, init.body as Uint8Array);
        return new Response(null, { status: 201 });
      }
      const eintraege = [...speicher]
        .filter(([p]) => p.startsWith(pfad) && !p.slice(pfad.length).includes('/'))
        .map(([p, inhalt]) => ({
          ObjectName: p.slice(pfad.length),
          IsDirectory: false,
          Checksum: pruefsumme(inhalt).toUpperCase(),
        }));
      return Response.json(eintraege);
    }
    const inhalt = speicher.get(u.pathname.slice(1));
    if (!inhalt) return new Response(null, { status: 404 });
    return new Response(inhalt as Uint8Array<ArrayBuffer>, {
      headers: { 'Permissions-Policy': opts.policy ?? FREI },
    });
  };
  const umgebung = { holen, warten: async () => {}, melden: (z: string) => meldungen.push(z) };
  return { speicher, abgelegt, anfragen, meldungen, umgebung };
}

describe('publishing the built app', () => {
  it('uploads everything into an empty zone, the service worker and then the page last', async () => {
    const b = bunny();
    await veroeffentlichen(build(), ZIEL, b.umgebung);
    expect(b.abgelegt).toHaveLength(8);
    expect(b.abgelegt.slice(-2)).toEqual(['sw.js', 'index.html']);
    expect(b.meldungen.join('\n')).toContain('index.html: online identisch');
  });

  it('uploads only what changed and deletes nothing', async () => {
    const alle = Object.fromEntries(build().map((d) => [d.pfad, `neu ${d.pfad}`]));
    const alt = `vorlesen/${'b'.repeat(40)}.mp3`;
    const b = bunny({ ...alle, 'index.html': 'alt', [alt]: 'alter Ton' });
    await veroeffentlichen(build(), ZIEL, b.umgebung);
    expect(b.abgelegt).toEqual(['index.html']);
    expect(b.speicher.has(alt)).toBe(true);
    expect(b.anfragen.some((a) => a.init?.method === 'DELETE')).toBe(false);
  });

  it('never sends the password to the public address and follows no redirect with it', async () => {
    const b = bunny();
    await veroeffentlichen(build(), ZIEL, b.umgebung);
    for (const a of b.anfragen) {
      const mitPasswort = JSON.stringify(a.init?.headers ?? {}).includes(ZIEL.passwort);
      expect(mitPasswort).toBe(a.url.startsWith('https://storage.bunnycdn.com/'));
      if (mitPasswort) expect(a.init?.redirect).toBe('error');
    }
    expect(b.meldungen.join('\n')).not.toContain(ZIEL.passwort);
  });

  it.each([
    ['an unexpected file', [...build(), { pfad: 'notiz.txt', inhalt: bytes('x') }], 'unerwartete Datei'],
    ['no page', build().filter((d) => d.pfad !== 'index.html'), 'fehlt: index.html'],
    ['no MP3', build().filter((d) => d.pfad !== TON), 'fehlen die MP3'],
  ])('refuses a build with %s before touching the storage', async (_name, dateien, grund) => {
    const b = bunny();
    await expect(veroeffentlichen(dateien, ZIEL, b.umgebung)).rejects.toThrow(grund);
    expect(b.anfragen).toHaveLength(0);
  });

  it('refuses a missing password or a foreign address', async () => {
    const b = bunny();
    await expect(veroeffentlichen(build(), { ...ZIEL, passwort: '' }, b.umgebung)).rejects.toThrow('PASSWORT');
    await expect(veroeffentlichen(build(), { ...ZIEL, adresse: 'boese.example' }, b.umgebung)).rejects.toThrow(
      'BUNNY_ADRESSE',
    );
    expect(b.anfragen).toHaveLength(0);
  });

  it('stops before the page when a file is refused', async () => {
    const b = bunny({}, { putStatus: 401 });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow('HTTP 401');
    expect(b.anfragen.some((a) => a.url.endsWith('/index.html'))).toBe(false);
  });

  it('fails when the page does not allow the microphone', async () => {
    const b = bunny({}, { policy: 'camera=(self), microphone=()' });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow('microphone nicht frei');
  });
});

describe('the publishing jobs of the workflow', () => {
  const ablauf = readFileSync(new URL('../../../.github/workflows/tests.yml', import.meta.url), 'utf8').replaceAll(
    '\r\n',
    '\n',
  );
  const job = (name: string) => ablauf.split(`\n  ${name}:\n`)[1]?.split(/\n {2}[a-z]+:\n/)[0] ?? '';

  it('run only after all checks and only for pushes to main and test', () => {
    expect(job('paket')).toContain('needs: [pruefen, webkit]');
    expect(job('paket')).toContain("github.event_name != 'pull_request'");
    expect(job('paket')).toContain("github.ref == 'refs/heads/main' || github.ref == 'refs/heads/test'");
    expect(job('veroeffentlichen')).toContain('needs: paket');
    expect(job('veroeffentlichen')).toContain("environment: ${{ github.ref_name == 'main' && 'live' || 'test' }}");
  });

  it('give the password only to the job that runs no dependencies', () => {
    expect(ablauf.split('secrets.BUNNY_STORAGE_PASSWORT')).toHaveLength(2);
    expect(job('veroeffentlichen')).toContain('secrets.BUNNY_STORAGE_PASSWORT');
    expect(job('veroeffentlichen')).not.toMatch(/npm |npx |pip /);
  });

  it('pin every action of these jobs to a commit', () => {
    const benutzt = `${job('paket')}\n${job('veroeffentlichen')}`.match(/uses: \S+/g) ?? [];
    expect(benutzt.length).toBeGreaterThan(0);
    for (const zeile of benutzt) expect(zeile).toMatch(/@[0-9a-f]{40}$/);
  });

  it('never cancel a running publication', () => {
    expect(ablauf).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
    expect(job('veroeffentlichen')).toContain('cancel-in-progress: false');
  });
});
