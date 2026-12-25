import { describe, expect, it } from 'vitest';
import { fragmentAbraeumen, istLinkzustand, istSeitenzustand, ohneTippGelegt, seiteneintragAnlegen } from '../../src/logic/navigation/zurueckSeite';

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

describe('the marks of the history entries', () => {
  it.each([
    [{ app: 'seite' }, true, false, false],
    [{ app: 'seite', ohneTipp: true }, true, false, true],
    [{ app: 'link' }, false, true, false],
    [{ app: 'anderes' }, false, false, false],
    ['seite', false, false, false],
    [null, false, false, false],
    [undefined, false, false, false],
  ])('%j', (state, seite, link, ohneTipp) => {
    expect([istSeitenzustand(state), istLinkzustand(state), ohneTippGelegt(state)]).toEqual([seite, link, ohneTipp]);
  });
});
