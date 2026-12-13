import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A clip that starts after the 4-s limit (MP3 from a slow school network) sounds while the page says
// „Vorlesen hat nicht geklappt“: every place that shows that hint takes it back when the clip starts after all
// (io/vorlesen.ts `spaet`, logic/stunde/anzeige.ts hinweisZuruecknehmen). No jsdom here: the wiring is checked in the
// source; the browser check (tests/e2e/pruefen.mjs, „Vorlesen spät“) checks it in the page.
describe('a late clip takes its hint back', () => {
  it.each(['uebungen/Runde.tsx', 'uebungen/WortRunde.tsx', 'uebungen/MuenzRunde.tsx', 'stunde/GemeinsameRunde.tsx'])(
    '%s passes a late-start callback with every clip that can show the hint',
    (datei) => {
      const quelle = readFileSync(`src/ui/${datei}`, 'utf8');
      // the round plays clips, and no vorlesen()/fuerAlle() call of it stops at one or two arguments
      expect(quelle).toMatch(/\b(vorlesen|fuerAlle)\(/);
      expect(quelle).not.toMatch(/\b(vorlesen|fuerAlle)\([^,()]*(, [^,()]*)?\)/);
      expect(quelle).toMatch(/setMeldungText\(hinweisZuruecknehmen\(hinweis\)\)/);
    },
  );
  it('the shared round takes back the hint of a clip played for all (iPad and host)', () => {
    const quelle = readFileSync('src/ui/stunde/StundeKontext.tsx', 'utf8');
    expect(quelle).toMatch(/vorlesen\(v\.text, [^\n]*, spaet\)/);
    expect(quelle).toMatch(/setMeldungText\(hinweisZuruecknehmen\(hinweis\)\)/);
    expect(quelle).toMatch(/return vorlesen\(text, um, spaet\)/);
    expect(quelle).toMatch(/return vorlesen\(text, undefined, spaet\)/);
  });
});
