import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gespraechAnweisung } from '../../src/logic/uebungen/runde';

// In listening mode (the default of a conversation) the sentences are covered: the instruction above the choice must
// not ask to read a sentence aloud while the hint below says „Erst anhören, dann alle zusammen nachsprechen …“.
const quelle = (pfad: string) => readFileSync(new URL(`../../src/ui/${pfad}`, import.meta.url), 'utf8');

describe('instruction above a choice in a conversation', () => {
  it('asks to say the sentence while the text is covered, to read it aloud once shown', () => {
    expect(gespraechAnweisung(true)).toBe('Was sagst du? Wähle einen Satz und sag ihn.');
    expect(gespraechAnweisung(false)).toBe('Was sagst du? Wähle einen Satz und lies ihn vor.');
  });

  for (const datei of ['uebungen/Runde.tsx', 'stunde/GemeinsameRunde.tsx']) {
    it(`${datei} follows the listening mode`, () => {
      const q = quelle(datei);
      expect(q).not.toContain('lies ihn vor');
      expect(q).toMatch(/\.rolle\]\} \{gespraechAnweisung\(hoeren\)\}/);
    });
  }
});
