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
});
