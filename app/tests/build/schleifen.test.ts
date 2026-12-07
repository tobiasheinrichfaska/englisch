import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A loop without a bound of its own can be driven forever by one hostile message (it hung the host once:
// freierName). Every such loop in logic/ and io/ must be named here with the reason it ends.
const ERLAUBT: Record<string, string> = {
  'io/netz.ts': 'reads a finite stream and stops at MAX_AUSGEPACKT',
  'logic/stunde/abfragen.ts': 'finds the first free task id; the task list is finite',
};

function dateien(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? dateien(join(ordner, e.name)) : /\.tsx?$/.test(e.name) ? [join(ordner, e.name)] : [],
  );
}

describe('loops without a bound', () => {
  it('appear only where they are known to end', () => {
    const wurzel = join(__dirname, '../../src');
    const funde: string[] = [];
    for (const ordner of ['logic', 'io']) {
      for (const datei of dateien(join(wurzel, ordner))) {
        const rel = datei.slice(wurzel.length + 1).replace(/\\/g, '/');
        const text = readFileSync(datei, 'utf8');
        if (/for\s*\(\s*;\s*;|for\s*\([^;)]*;\s*;|while\s*\(\s*(true|1)\s*\)/.test(text) && !(rel in ERLAUBT)) funde.push(rel);
      }
    }
    expect(funde).toEqual([]);
  });
});
