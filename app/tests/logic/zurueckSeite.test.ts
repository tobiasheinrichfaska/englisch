import { describe, expect, it } from 'vitest';
import { fragmentAbraeumen, seiteneintragAnlegen,seiteneintragBeimStart, vorwaertsAufSeitenEintrag } from '../../src/logic/navigation/zurueckSeite';

describe('fragmentAbraeumen', () => {
  const fenster = (hash: string, state: unknown) => {
    const aufrufe: unknown[][] = [];
    return {
      aufrufe,
      fenster: {
        location: { hash, pathname: '/app/', search: '?x=1' },
        history: { state, replaceState: (...a: unknown[]) => void aufrufe.push(a) },
      },
    };
  };
  it('takes the fragment off and keeps the page state of the entry', () => {
    const { aufrufe, fenster: f } = fenster('#s=AAAA', { app: 'seite' });
    expect(fragmentAbraeumen(f)).toBe(true);
    expect(aufrufe).toEqual([[{ app: 'seite' }, '', '/app/?x=1']]);
  });
  it('seiteneintragAnlegen: the fragment goes off the entry below and stays on the new one', () => {
    const aufrufe: string[] = [];
    seiteneintragAnlegen({
      location: { hash: '#s=AAAA', pathname: '/app/', search: '' },
      history: {
        state: null,
        replaceState: (_s: unknown, _u: string, url: string) => void aufrufe.push(`replace ${url}`),
        pushState: (s: unknown, _u: string, url: string) => void aufrufe.push(`push ${JSON.stringify(s)} ${url}`),
      },
    });
    expect(aufrufe).toEqual(['replace /app/', 'push {"app":"seite"} /app/#s=AAAA']);
  });
  it('does nothing without a fragment', () => {
    const { aufrufe, fenster: f } = fenster('', { app: 'seite' });
    expect(fragmentAbraeumen(f)).toBe(false);
    expect(aufrufe).toEqual([]);
  });
});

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
