import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const quelle = (pfad: string) => readFileSync(new URL(`../../src/ui/stunde/${pfad}`, import.meta.url), 'utf8');

// The shared round runs levels with many verbs (liest, rechnet, übt, erklärt, spricht …).
describe('shared round texts do not assume „liest“', () => {
  it('the Schnappen choice names the level\'s own button text', () => {
    const s = quelle('UebungFuerAlle.tsx');
    expect(s).not.toContain('„Ich lese!“ tippt');
    expect(s).toContain('ichTue(level.verb)');
  });
  it('the listener line is verb-neutral', () => {
    const s = quelle('GemeinsameRunde.tsx');
    expect(s).not.toContain('liest vor\n');
    expect(s).toContain('Hör zu – {name} ist dran');
  });
  it('the pill and the bar take the verb of the step, not of the level (R71-D1: „liest“ while a child chose)', () => {
    for (const datei of ['GemeinsameRunde.tsx', 'Fuss.tsx']) expect(quelle(datei)).not.toMatch(/(dranZeile\([^)]*|Jetzt \{|wer \$\{|ichTue\()level\.verb/);
    expect(quelle('Fuss.tsx')).toContain('verbBei(level, schritt)');
  });
});

