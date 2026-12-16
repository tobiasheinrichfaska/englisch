// Publishing the built app into a bunny.net storage zone. The rules: only the files a build is known to
// consist of, only what changed, the service worker and then index.html last, nothing is ever deleted
// (open pages keep working), and afterwards the result is read back. Network and waiting are passed in,
// so the whole run is testable offline. Runs under Node directly (type stripping), no dependencies.
import { createHash } from 'node:crypto';

export interface Datei {
  readonly pfad: string;
  readonly inhalt: Uint8Array;
}

export interface Ziel {
  readonly zone: string;
  readonly adresse: string;
  readonly passwort: string;
}

export interface Umgebung {
  readonly holen: (url: string, init?: RequestInit) => Promise<Response>;
  readonly warten: (ms: number) => Promise<void>;
  readonly melden: (zeile: string) => void;
}

const SPEICHER = 'https://storage.bunnycdn.com';
const SEITEN_DATEIEN = [
  'index.html',
  'sw.js',
  'manifest.json',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
];
const TON_ORDNER = 'vorlesen/';
const TON = /^vorlesen\/[0-9a-f]{40}\.mp3$/;
/** Read back through the public address; the MP3 files are compared by their checksum in the storage. */
const UEBER_DIE_ADRESSE = ['index.html', 'sw.js', 'manifest.json'];
const GLEICHZEITIG = 8;
const VERSUCHE = 3;

export const pruefsumme = (inhalt: Uint8Array): string => createHash('sha256').update(inhalt).digest('hex');

/** What keeps a build from being published; empty when it is complete and holds nothing else. */
export function paketFehler(pfade: readonly string[]): string[] {
  const fehler = pfade
    .filter((pfad) => !SEITEN_DATEIEN.includes(pfad) && !TON.test(pfad))
    .map((pfad) => `unerwartete Datei im Build: ${pfad}`);
  for (const pflicht of SEITEN_DATEIEN) if (!pfade.includes(pflicht)) fehler.push(`im Build fehlt: ${pflicht}`);
  if (!pfade.some((pfad) => TON.test(pfad))) fehler.push('im Build fehlen die MP3-Dateien');
  return fehler;
}

export interface Lauf {
  /** GITHUB_RUN_ATTEMPT; missing when run by hand outside GitHub. */
  readonly versuch: string | undefined;
  readonly commit: string;
  /** The full ref, e.g. refs/heads/main. */
  readonly zweig: string;
}

/**
 * A re-run of an old workflow run builds its old commit; it must not replace what was published since.
 * `kopfLesen` returns the output of `git ls-remote` for the branch. A first attempt is not checked: it
 * would turn red only because a newer push is already waiting behind it.
 */
export function pruefeStand(lauf: Lauf, kopfLesen: (zweig: string) => string): void {
  if (lauf.versuch === undefined || lauf.versuch === '1') return;
  const zeilen = lauf.zweig === '' ? [] : kopfLesen(lauf.zweig).split('\n');
  const kopf = zeilen.map((zeile) => zeile.trim().split('\t')).find(([, ref]) => ref === lauf.zweig)?.[0];
  if (!kopf || lauf.commit === '') throw new Error('Kopf des Zweigs nicht ermittelbar, nicht veröffentlicht');
  if (kopf !== lauf.commit) {
    throw new Error('alter Stand, nicht veröffentlicht; den Workflow von Hand auf dem Zweig starten');
  }
}

export function zielFehler(ziel: Ziel): string[] {
  const fehler: string[] = [];
  if (!/^[a-z0-9-]+$/.test(ziel.zone)) fehler.push('BUNNY_ZONE fehlt oder ist kein Zonenname');
  if (!/^[a-z0-9-]+\.b-cdn\.net$/.test(ziel.adresse)) fehler.push('BUNNY_ADRESSE fehlt oder ist keine b-cdn-Adresse');
  if (ziel.passwort === '') fehler.push('BUNNY_STORAGE_PASSWORT fehlt');
  return fehler;
}

/** The files whose checksum in the storage differs or is missing, split into the order of the upload. */
export function hochzuladen(dateien: readonly Datei[], online: ReadonlyMap<string, string>): Datei[][] {
  const neu = dateien.filter((d) => online.get(d.pfad) !== pruefsumme(d.inhalt));
  const rang = (d: Datei) => (d.pfad === 'index.html' ? 2 : d.pfad === 'sw.js' ? 1 : 0);
  return [0, 1, 2].map((stufe) => neu.filter((d) => rang(d) === stufe));
}

async function nacheinanderInGruppen<T>(liste: readonly T[], tun: (eintrag: T) => Promise<void>): Promise<void> {
  let naechster = 0;
  const arbeiter = async () => {
    while (naechster < liste.length) await tun(liste[naechster++] as T);
  };
  await Promise.all(Array.from({ length: Math.min(GLEICHZEITIG, liste.length) }, arbeiter));
}

async function mitWiederholung<T>(umgebung: Umgebung, tun: () => Promise<T>): Promise<T> {
  for (let versuch = 1; ; versuch++) {
    try {
      return await tun();
    } catch (fehler) {
      if (versuch >= VERSUCHE) throw fehler;
      await umgebung.warten(2000 * versuch);
    }
  }
}

/** Path → checksum of what the storage holds, in the root and the MP3 folder. */
async function bestand(ziel: Ziel, umgebung: Umgebung): Promise<Map<string, string>> {
  const gefunden = new Map<string, string>();
  for (const ordner of ['', TON_ORDNER]) {
    await mitWiederholung(umgebung, async () => {
      const antwort = await umgebung.holen(`${SPEICHER}/${ziel.zone}/${ordner}`, {
        headers: { AccessKey: ziel.passwort, Accept: 'application/json' },
        redirect: 'error',
      });
      if (!antwort.ok) throw new Error(`Liste des Speichers nicht lesbar (HTTP ${antwort.status})`);
      const eintraege = (await antwort.json()) as {
        ObjectName: string;
        IsDirectory: boolean;
        Checksum?: string | null;
      }[];
      for (const e of eintraege) {
        if (!e.IsDirectory) gefunden.set(`${ordner}${e.ObjectName}`, (e.Checksum ?? '').toLowerCase());
      }
    });
  }
  return gefunden;
}

async function ablegen(ziel: Ziel, umgebung: Umgebung, datei: Datei): Promise<void> {
  await mitWiederholung(umgebung, async () => {
    const antwort = await umgebung.holen(`${SPEICHER}/${ziel.zone}/${datei.pfad}`, {
      method: 'PUT',
      headers: {
        AccessKey: ziel.passwort,
        'Content-Type': 'application/octet-stream',
        Checksum: pruefsumme(datei.inhalt).toUpperCase(),
      },
      body: datei.inhalt as Uint8Array<ArrayBuffer>,
      redirect: 'error',
    });
    if (antwort.status !== 200 && antwort.status !== 201) {
      throw new Error(`${datei.pfad}: Hochladen abgelehnt (HTTP ${antwort.status})`);
    }
  });
}

/** Whether the public address serves exactly this file; returns what is wrong otherwise. */
async function nachlesen(ziel: Ziel, umgebung: Umgebung, datei: Datei): Promise<string | null> {
  let problem = '';
  for (let versuch = 1; versuch <= VERSUCHE; versuch++) {
    if (versuch > 1) await umgebung.warten(5000);
    try {
      const antwort = await umgebung.holen(`https://${ziel.adresse}/${datei.pfad}`);
      const inhalt = new Uint8Array(await antwort.arrayBuffer());
      if (!antwort.ok) problem = `HTTP ${antwort.status}`;
      else if (pruefsumme(inhalt) !== pruefsumme(datei.inhalt)) problem = 'anderer Inhalt';
      else if (datei.pfad === 'index.html') {
        const erlaubt = antwort.headers.get('Permissions-Policy') ?? '';
        const gesperrt = ['camera', 'microphone'].filter((was) => !erlaubt.includes(`${was}=(self)`));
        if (gesperrt.length === 0) return null;
        problem = `die Seite gibt ${gesperrt.join(' und ')} nicht frei (Permissions-Policy)`;
      } else return null;
    } catch (fehler) {
      problem = (fehler as Error).message;
    }
  }
  return `${datei.pfad}: ${problem}`;
}

/** Uploads what changed and reads it back. Throws with the reason when anything is not as built. */
export async function veroeffentlichen(dateien: readonly Datei[], ziel: Ziel, umgebung: Umgebung): Promise<void> {
  const fehler = [...paketFehler(dateien.map((d) => d.pfad)), ...zielFehler(ziel)];
  if (fehler.length > 0) throw new Error(fehler.slice(0, 5).join('; '));

  const vorher = await bestand(ziel, umgebung);
  const stufen = hochzuladen(dateien, vorher);
  for (const stufe of stufen) await nacheinanderInGruppen(stufe, (d) => ablegen(ziel, umgebung, d));
  const anzahl = stufen.reduce((summe, stufe) => summe + stufe.length, 0);
  umgebung.melden(`Hochgeladen: ${anzahl} Dateien, unverändert: ${dateien.length - anzahl}`);

  const nachher = await bestand(ziel, umgebung);
  const abweichend = hochzuladen(dateien, nachher).flat();
  if (abweichend.length > 0) {
    const namen = abweichend.slice(0, 5).map((d) => d.pfad);
    throw new Error(`${abweichend.length} Datei(en) liegen nicht wie gebaut im Speicher: ${namen.join(', ')}`);
  }
  const probleme: string[] = [];
  for (const datei of dateien.filter((d) => UEBER_DIE_ADRESSE.includes(d.pfad))) {
    const problem = await nachlesen(ziel, umgebung, datei);
    if (problem) probleme.push(problem);
    else umgebung.melden(`${datei.pfad}: online identisch`);
  }
  if (probleme.length > 0) throw new Error(`online nicht wie gebaut — ${probleme.join('; ')}`);

  const gewollt = new Set(dateien.map((d) => d.pfad));
  const reste = [...nachher.keys()].filter((pfad) => !gewollt.has(pfad)).length;
  umgebung.melden(`Alle ${dateien.length} Dateien liegen wie gebaut im Speicher; ältere Dateien dort: ${reste} (bleiben).`);
}
