import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A 20-letter child name in a shared round must not push a line off a 320 px screen (WCAG 1.4.10): every
// element of the round that carries a name spreads NAME_UMBRUCH into its style. The real layout is checked in the
// browser (pruefen.mjs, „Gemeinsame Runde: langer Name“); this keeps the styles from losing it.
const quelle = (datei: string) => readFileSync(new URL(`../../src/ui/stunde/${datei}`, import.meta.url), 'utf8');

describe('long names in a shared round', () => {
  it('the turn pill, the listener lines and the header line break anywhere', () => {
    const q = quelle('GemeinsameRunde.tsx');
    expect(q).toMatch(/fontSize: meinZug \? 30 : 24,\s*\.\.\.NAME_UMBRUCH/);
    expect(q).toMatch(/fontWeight: 700, \.\.\.NAME_UMBRUCH \}\}>\s*🤫/);
    expect(q).toMatch(/fontWeight: 700, \.\.\.NAME_UMBRUCH \}\}>\s*Hör zu/);
    expect(q).toMatch(/<span style=\{NAME_UMBRUCH\}>\s*\{uebung\?\.name/);
  });

  it('the grab button and the grab lines break anywhere', () => {
    const q = quelle('Fuss.tsx');
    expect(q).toMatch(/\.\.\.hauptknopf, \.\.\.NAME_UMBRUCH, fontSize: 24/);
    expect(q).toMatch(/color: FARBE\.leise, \.\.\.NAME_UMBRUCH \}\}>\s*\{k\.name\} war/);
    expect(q).toMatch(/color: FARBE\.leise, \.\.\.NAME_UMBRUCH \}\}>\s*\{duerfen/);
  });

  it('the order list and the chooser may shrink below their longest name', () => {
    expect(quelle('LeserWahl.tsx')).toMatch(/const feld: CSSProperties = .*\.\.\.AUSWAHL \};/);
    const s = quelle('Steuerung.tsx');
    expect(s.match(/flex: '1 1 260px', \.\.\.NAME_UMBRUCH/g)).toHaveLength(2);
    expect(s).toMatch(/flexWrap: 'wrap', gap: 8, \.\.\.NAME_UMBRUCH/);
  });

  it('every select of a lesson keeps its widest option inside its box (WebKit counted it into the page width)', () => {
    const stil = readFileSync(new URL('../../src/ui/uebungen/stil.ts', import.meta.url), 'utf8');
    expect(stil).toMatch(/AUSWAHL: CSSProperties = \{[^}]*maxWidth: '100%', minWidth: 0[^}]*contain: 'paint'/);
    for (const datei of ['LeserWahl.tsx', 'GeraeteUndKinder.tsx', 'UebungFuerAlle.tsx']) {
      const q = quelle(datei);
      const auswahlen = q.match(/<select/g)?.length ?? 0;
      expect(auswahlen, datei).toBeGreaterThan(0);
      // each select's style spreads AUSWAHL, directly or through the field style it uses
      expect((q.match(/\.\.\.AUSWAHL/g)?.length ?? 0), datei).toBeGreaterThan(0);
    }
  });

  it('the footer row „◀ Zurück“ / „Weiter“ wraps instead of overflowing at 320 px (WebKit, 16 px)', () => {
    const q = quelle('Fuss.tsx');
    expect(q).toMatch(/justifyContent: 'space-between', flexWrap: 'wrap' \}\}>\s*<button[^>]*?[\s\S]*?◀ Zurück/);
    expect(q).toMatch(/\.\.\.hauptknopf, marginLeft: 'auto',[^\n]*\n[^\n]*\n[^\n]*data-fuss="weiter"/);
  });

  it("the reader's line on the iPad breaks anywhere (WebKit overflowed it with break-word alone)", () => {
    expect(quelle('Fuss.tsx')).toMatch(/const zeile: CSSProperties = \{[^}]*\.\.\.NAME_UMBRUCH \}/);
  });
});
