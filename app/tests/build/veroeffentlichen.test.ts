import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paketFehler, pruefeStand, pruefsumme, veroeffentlichen, zielFehler, type Datei, type Ziel } from '../../src/build/veroeffentlichen.ts';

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
function bunny(start: Record<string, string> = {}, opts: { policy?: string; putStatus?: number; keepOld?: boolean; served?: Record<string, string> } = {}) {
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
        // keepOld: the zone says 201 but keeps what it had.
        if (!opts.keepOld) speicher.set(pfad, init.body as Uint8Array);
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
    const verfaelscht = opts.served?.[u.pathname.slice(1)];
    const inhalt = verfaelscht === undefined ? speicher.get(u.pathname.slice(1)) : bytes(verfaelscht);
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

  it('retries a failing request and gives up after three attempts', async () => {
    const zaehler = { n: 0 };
    const b = bunny();
    const holen = b.umgebung.holen;
    const gestoert = (bisher: number) => async (url: string, init?: RequestInit) => {
      if (new URL(url).host === 'storage.bunnycdn.com' && init?.method !== 'PUT' && zaehler.n++ < bisher) {
        return new Response(null, { status: 503 });
      }
      return holen(url, init);
    };
    await veroeffentlichen(build(), ZIEL, { ...b.umgebung, holen: gestoert(2) });
    expect(b.abgelegt).toContain('index.html');

    zaehler.n = 0;
    await expect(veroeffentlichen(build(), ZIEL, { ...b.umgebung, holen: gestoert(3) })).rejects.toThrow('HTTP 503');
  });

  it('fails when the page does not allow the microphone', async () => {
    const b = bunny({}, { policy: 'camera=(self), microphone=()' });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow('microphone nicht frei');
  });

  it('fails when the page does not allow the camera', async () => {
    const b = bunny({}, { policy: 'camera=(), microphone=(self)' });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow('camera nicht frei');
  });

  it.each(['sw.js', 'manifest.json'])('reads %s back from the public address too', async (pfad) => {
    const b = bunny({}, { served: { [pfad]: 'x' } });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow(`${pfad}: anderer Inhalt`);
  });

  it.each([
    ['a 404', () => new Response(null, { status: 404 })],
    ['old bytes', () => new Response(bytes('alt'), { headers: { 'Permissions-Policy': FREI } })],
  ])('retries the public read-back and succeeds when the second answer is right (first: %s)', async (_name, erste) => {
    const b = bunny();
    const holen = b.umgebung.holen;
    const gelesen = { n: 0 };
    const verzoegert = async (url: string, init?: RequestInit) => {
      if (url === `https://${ZIEL.adresse}/index.html` && gelesen.n++ === 0) return erste();
      return holen(url, init);
    };
    await veroeffentlichen(build(), ZIEL, { ...b.umgebung, holen: verzoegert });
    expect(gelesen.n).toBe(2);
    expect(b.meldungen.join('\n')).toContain('index.html: online identisch');
  });

  it('reads the storage back and fails when the zone accepted the upload but kept the old content', async () => {
    const alt = Object.fromEntries(build().map((d) => [d.pfad, `alt ${d.pfad}`]));
    const b = bunny(alt, { keepOld: true });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow('liegen nicht wie gebaut im Speicher');
  });

  it('reads the public address back and fails when it serves other bytes than were uploaded', async () => {
    const b = bunny({}, { served: { 'index.html': 'veraltete Seite' } });
    await expect(veroeffentlichen(build(), ZIEL, b.umgebung)).rejects.toThrow(
      'online nicht wie gebaut — index.html: anderer Inhalt',
    );
  });
});

describe('the upload and what it accepts', () => {
  it('sends the checksum of every file in the Checksum header (upper case)', async () => {
    const b = bunny();
    await veroeffentlichen(build(), ZIEL, b.umgebung);
    const puts = b.anfragen.filter((a) => a.init?.method === 'PUT');
    expect(puts).toHaveLength(8);
    for (const a of puts) {
      const pfad = new URL(a.url).pathname.replace('/zone-x/', '');
      const datei = build().find((d) => d.pfad === pfad);
      expect((a.init?.headers as Record<string, string>).Checksum).toBe(pruefsumme(datei?.inhalt ?? bytes('')).toUpperCase());
    }
  });

  it('accepts only MP3 files named by a 40-digit hex hash directly in vorlesen/', () => {
    const mitTon = (ton: string) => paketFehler([...SEITE, ton]);
    expect(mitTon(TON)).toEqual([]);
    for (const falsch of [
      `vorlesen/${'a'.repeat(39)}.mp3`,
      `vorlesen/${'g'.repeat(40)}.mp3`,
      `vorlesen/unter/${'a'.repeat(40)}.mp3`,
      `x/vorlesen/${'a'.repeat(40)}.mp3`,
      `vorlesen/${'a'.repeat(40)}.mp3.txt`,
      'vorlesen/name.mp3',
    ]) {
      expect(mitTon(falsch).some((f) => f.includes('unerwartete Datei'))).toBe(true);
    }
  });

  it('accepts zone and address names of the storage only', () => {
    expect(zielFehler(ZIEL)).toEqual([]);
    for (const zone of ['', 'Zone', 'a b', 'a/b', 'zone\n']) {
      expect(zielFehler({ ...ZIEL, zone })).toHaveLength(1);
    }
    for (const adresse of [
      '',
      'x.b-cdn.net.evil.example',
      'evil.example/x.b-cdn.net',
      'a.b.b-cdn.net',
      'xb-cdn.net',
      'x.b-cdn.net/pfad',
      'https://x.b-cdn.net',
    ]) {
      expect(zielFehler({ ...ZIEL, adresse })).toHaveLength(1);
    }
  });
});

describe('a re-run of a workflow run', () => {
  const ALT = 'a'.repeat(40);
  const NEU = 'b'.repeat(40);
  const lauf = (versuch: string | undefined) => ({ versuch, commit: ALT, zweig: 'refs/heads/main' });
  const kopf = (sha: string) => () => `${sha}\trefs/heads/main\n`;

  it('must not publish a commit the branch has moved past', () => {
    expect(() => pruefeStand(lauf('2'), kopf(NEU))).toThrow('alter Stand');
  });

  it('may publish again while its commit is still the head of the branch', () => {
    expect(() => pruefeStand(lauf('2'), kopf(ALT))).not.toThrow();
  });

  it('refuses when the head or the run data cannot be told', () => {
    expect(() => pruefeStand(lauf('2'), () => '')).toThrow('nicht ermittelbar');
    expect(() => pruefeStand({ ...lauf('2'), zweig: '' }, kopf(ALT))).toThrow('nicht ermittelbar');
    expect(() => pruefeStand({ ...lauf('2'), commit: '' }, kopf(ALT))).toThrow('nicht ermittelbar');
  });

  it.each(['1', undefined])('a first attempt or a run by hand (attempt %s) asks nobody', (versuch) => {
    const fragen = () => {
      throw new Error('gefragt');
    };
    expect(() => pruefeStand(lauf(versuch), fragen)).not.toThrow();
  });

  // The real script, offline: it asks this checkout for a branch that does not exist.
  it('is checked by the publishing script before anything is uploaded', () => {
    const ergebnis = spawnSync(process.execPath, ['scripts/veroeffentlichen.ts', 'gibt-es-nicht'], {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_RUN_ATTEMPT: '2',
        GITHUB_SHA: ALT,
        GITHUB_REF: 'refs/heads/gibt-es-nicht',
        GITHUB_SERVER_URL: fileURLToPath(new URL('../../..', import.meta.url)),
        GITHUB_REPOSITORY: '.',
        BUNNY_ZONE: '',
        BUNNY_ADRESSE: '',
        BUNNY_STORAGE_PASSWORT: '',
      },
    });
    expect(ergebnis.status).toBe(1);
    expect(ergebnis.stderr).toContain('Kopf des Zweigs nicht ermittelbar');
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
