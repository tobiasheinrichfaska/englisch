// The browser checks print one long result per engine and then exit. On a pipe, process.exit dropped everything
// past the first 64 KiB, so the CI log of the WebKit job ended mid-line without the failed checks.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs of the browser checks, no types
import { zusammenfassung } from '../e2e/ausgabe.mjs';

const AUSGABE = new URL('../e2e/ausgabe.mjs', import.meta.url).href;
const PRUEFEN = fileURLToPath(new URL('../e2e/pruefen.mjs', import.meta.url));
const LANG = 300_000;

/** Runs a small ES module in a child Node whose stdout is a pipe, as on the GitHub runner. */
function lauf(quelle: string) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', quelle], { encoding: 'utf8', maxBuffer: 10_000_000 });
}

describe('Ausgabe der Browserprüfung', () => {
  it('kommt auch über 64 KiB vollständig durch die Pipe, bevor der Prozess mit Fehler endet', () => {
    const r = lauf(`import { ausgeben, beenden } from ${JSON.stringify(AUSGABE)};
await ausgeben('x'.repeat(${LANG}));
await ausgeben('ENDE');
await beenden(1);`);
    expect(r.status).toBe(1);
    expect(r.stdout.length).toBe(LANG + 1 + 'ENDE\n'.length);
    expect(r.stdout.endsWith('ENDE\n')).toBe(true);
  });

  it('wiederholt am Ende die fehlgeschlagenen Prüfungen', () => {
    expect(zusammenfassung(['✓ a', '✗ b – warum', '✓ c'])).toBe('1 PRÜFUNG(EN) FEHLGESCHLAGEN:\n✗ b – warum');
    expect(zusammenfassung(['✓ a'])).toBe('ALLE PRÜFUNGEN BESTANDEN');
  });

  it('pruefen.mjs beendet sich nur über beenden() (kein process.exit, das die Pipe abschneidet)', () => {
    const quelle = readFileSync(PRUEFEN, 'utf8');
    expect(quelle).not.toMatch(/process\.exit\(/);
    expect(quelle).not.toMatch(/console\.log\(`== \$\{engine\}/);
  });
});
