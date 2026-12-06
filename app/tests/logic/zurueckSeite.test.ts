import { describe, expect, it } from 'vitest';
import { seiteneintragBeimStart, vorwaertsAufSeitenEintrag } from '../../src/logic/navigation/zurueckSeite';

describe('seiteneintragBeimStart', () => {
  it('steps back off the entry a page pushed before the reload', () => {
    expect(seiteneintragBeimStart({ app: 'seite' }, '')).toBe('zurueck');
  });
  it('keeps the entry for the page that opens again from an invitation fragment (no new entry per reload)', () => {
    expect(seiteneintragBeimStart({ app: 'seite' }, '#s=AAAA')).toBe('uebernehmen');
  });
  it('leaves other entries alone', () => {
    expect(seiteneintragBeimStart(null, '')).toBe('nichts');
    expect(seiteneintragBeimStart(undefined, '#s=AAAA')).toBe('nichts');
    expect(seiteneintragBeimStart('seite', '')).toBe('nichts');
    expect(seiteneintragBeimStart({ app: 'anderes' }, '')).toBe('nichts');
  });
});

describe('vorwaertsAufSeitenEintrag', () => {
  it('steps back off a page entry reached by forward while no page is open', () => {
    expect(vorwaertsAufSeitenEintrag({ app: 'seite' }, false)).toBe('zurueck');
  });
  it('leaves the entry of an open page and ordinary entries alone', () => {
    expect(vorwaertsAufSeitenEintrag({ app: 'seite' }, true)).toBe('nichts');
    expect(vorwaertsAufSeitenEintrag(null, false)).toBe('nichts');
    expect(vorwaertsAufSeitenEintrag({ app: 'anderes' }, false)).toBe('nichts');
  });
});
