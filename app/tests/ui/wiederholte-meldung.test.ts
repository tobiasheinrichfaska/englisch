import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hoerbar } from '../../src/logic/meldungen/wiederholung';

describe('repeated identical live-region messages (WCAG 4.1.3)', () => {
  it('changes the text of every second event, never the visible words', () => {
    const a = hoerbar('Nicht ganz.', 1);
    const b = hoerbar('Nicht ganz.', 2);
    const c = hoerbar('Nicht ganz.', 3);
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
    expect(a).toBe(c);
    expect([a, b, c].map((t) => t.trim())).toEqual(['Nicht ganz.', 'Nicht ganz.', 'Nicht ganz.']);
  });
  // No jsdom here: the wiring of every place that can repeat a message is checked in the source.
  it.each([
    ['uebungen/MuenzRunde.tsx', 1],
    ['uebungen/WortRunde.tsx', 1],
    ['schreiben/SchreibRunde.tsx', 1],
    ['uebungen/Teilnehmer.tsx', 1],
    ['netz/NetzSeite.tsx', 1],
  ])('%s passes its repeatable messages through hoerbar()', (datei, mindestens) => {
    const quelle = readFileSync(`src/ui/${datei}`, 'utf8');
    expect((quelle.match(/hoerbar\(/g) ?? []).length).toBeGreaterThanOrEqual(mindestens);
  });
});
