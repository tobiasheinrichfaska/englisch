import { describe, expect, it } from 'vitest';
import { ebeneAnmelden, innereEbeneSchliessen } from '../../../src/ui/navigation/innereEbenen';

describe('views inside a page and the system back gesture', () => {
  it('none open: the gesture is the page’s', () => {
    expect(innereEbeneSchliessen()).toBe(false);
  });

  it('closes the view opened last, the page stays', () => {
    const zu: string[] = [];
    const liste = ebeneAnmelden(() => zu.push('liste'));
    const detail = ebeneAnmelden(() => zu.push('detail'));
    expect(innereEbeneSchliessen()).toBe(true);
    expect(zu).toEqual(['detail']);
    detail();
    expect(innereEbeneSchliessen()).toBe(true);
    expect(zu).toEqual(['detail', 'liste']);
    liste();
    expect(innereEbeneSchliessen()).toBe(false);
  });

  it('a view closed out of order or twice leaves the others as they are', () => {
    const zu: string[] = [];
    const a = ebeneAnmelden(() => zu.push('a'));
    const b = ebeneAnmelden(() => zu.push('b'));
    a();
    a();
    expect(innereEbeneSchliessen()).toBe(true);
    expect(zu).toEqual(['b']);
    b();
    expect(innereEbeneSchliessen()).toBe(false);
  });
});
