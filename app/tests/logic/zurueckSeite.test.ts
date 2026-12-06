import { describe, expect, it } from 'vitest';
import { seiteneintragBeimStart } from '../../src/logic/navigation/zurueckSeite';

describe('seiteneintragBeimStart', () => {
  it('steps back off the entry a page pushed before the reload', () => {
    expect(seiteneintragBeimStart({ app: 'seite' }, '')).toBe('zurueck');
  });
  it('only drops the state when the address holds an invitation fragment', () => {
    expect(seiteneintragBeimStart({ app: 'seite' }, '#s=AAAA')).toBe('ersetzen');
  });
  it('leaves other entries alone', () => {
    expect(seiteneintragBeimStart(null, '')).toBe('nichts');
    expect(seiteneintragBeimStart(undefined, '#s=AAAA')).toBe('nichts');
    expect(seiteneintragBeimStart('seite', '')).toBe('nichts');
    expect(seiteneintragBeimStart({ app: 'anderes' }, '')).toBe('nichts');
  });
});
