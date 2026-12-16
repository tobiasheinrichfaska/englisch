// Publishes a built app. Usage:
//   BUNNY_ZONE=… BUNNY_ADRESSE=… BUNNY_STORAGE_PASSWORT=… node scripts/veroeffentlichen.ts <dist folder>
// The password comes from the environment and is never printed.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pruefeStand, veroeffentlichen, type Datei } from '../src/build/veroeffentlichen.ts';

const ordner = process.argv[2];

function dateienIn(pfad: string): Datei[] {
  return readdirSync(pfad, { withFileTypes: true }).flatMap((eintrag) => {
    const voll = join(pfad, eintrag.name);
    if (eintrag.isDirectory()) return dateienIn(voll);
    return [{ pfad: relative(ordner as string, voll).replaceAll('\\', '/'), inhalt: readFileSync(voll) }];
  });
}

try {
  if (!ordner) throw new Error('Aufruf: node scripts/veroeffentlichen.ts <Ordner mit dem Build>');
  // GitHub sets these; the repository is public, so asking for the head needs no token.
  pruefeStand(
    {
      versuch: process.env.GITHUB_RUN_ATTEMPT,
      commit: process.env.GITHUB_SHA ?? '',
      zweig: process.env.GITHUB_REF ?? '',
    },
    (zweig) =>
      execFileSync('git', ['ls-remote', `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`, zweig], {
        encoding: 'utf8',
        timeout: 60_000,
      }),
  );
  await veroeffentlichen(
    dateienIn(ordner),
    {
      zone: process.env.BUNNY_ZONE ?? '',
      adresse: process.env.BUNNY_ADRESSE ?? '',
      passwort: process.env.BUNNY_STORAGE_PASSWORT ?? '',
    },
    {
      holen: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(60_000) }),
      warten: (ms) => new Promise((fertig) => setTimeout(fertig, ms)),
      melden: (zeile) => console.log(zeile),
    },
  );
} catch (fehler) {
  console.error(`Veröffentlichen abgebrochen: ${(fehler as Error).message}`);
  process.exit(1);
}
