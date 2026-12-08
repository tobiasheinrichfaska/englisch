// Source scans for two things the browser check cannot see on a desktop engine:
// the bottom safe area of every full page (#82) and the name fields' autocorrect switches (#113).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const quelle = (pfad: string) => readFileSync(new URL(`../../src/ui/${pfad}`, import.meta.url), 'utf8');

describe('Full pages keep their bottom padding clear of the home bar', () => {
  const seiten = [
    'netz/NetzSeite.tsx',
    'meldungen/MeldungenSeite.tsx',
    'stunde/WiederBeitreten.tsx',
    'stunde/GemeinsameRunde.tsx',
    'stunde/Fuss.tsx',
    'FehlerGrenze.tsx',
  ];

  it.each(seiten)('%s pads its bottom edge with unterRand()', (pfad) => {
    const text = quelle(pfad);
    expect(text).toMatch(/import\s*\{[^}]*\bunterRand\b[^}]*\}\s*from\s*'[^']*stunde\/passung'/);
    expect(text).toMatch(/\$\{[^}]*unterRand\(\d+\)[^}]*\}/);
  });

  it('no page writes the safe-area inset by hand (only the wheel frame, which is not a page)', () => {
    for (const pfad of seiten) expect(quelle(pfad), pfad).not.toMatch(/safe-area-inset-bottom/);
  });
});

describe('Name fields switch autocorrect and spell check off', () => {
  // Every input that carries a person's name: its label says so.
  const dateien = ['uebungen/Teilnehmer.tsx', 'stunde/GeraeteUndKinder.tsx'];

  it('every such input has autoCorrect="off", spellCheck={false} and autoComplete="off"', () => {
    let felder = 0;
    for (const pfad of dateien) {
      const bloecke = quelle(pfad).match(/<input\b[^>]*?\/>|<input\b[\s\S]*?\n\s*\/>/g) ?? [];
      for (const block of bloecke) {
        if (/type="(checkbox|radio)"/.test(block)) continue;
        felder++;
        expect(block, pfad).toMatch(/autoCorrect="off"/);
        expect(block, pfad).toMatch(/spellCheck=\{false\}/);
        expect(block, pfad).toMatch(/autoComplete="off"/);
      }
    }
    // Teilnehmer: 1; GeraeteUndKinder: rename and new child
    expect(felder).toBe(3);
  });
});

describe('Double-tap zoom is off for the whole page', () => {
  it('main.tsx sets touch-action: manipulation on html and body through the CSSOM', () => {
    const text = readFileSync(new URL('../../src/main.tsx', import.meta.url), 'utf8');
    expect(text).toMatch(/document\.documentElement\.style\.touchAction\s*=\s*'manipulation'/);
    expect(text).toMatch(/document\.body\.style\.touchAction\s*=\s*'manipulation'/);
  });
});
