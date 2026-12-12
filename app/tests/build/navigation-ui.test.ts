// Guards for the navigation's look: Safari's tap highlight and the focus ring draw the element's
// box — a rectangle around a wheel piece. Every tappable field switches both off.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OHNE_KASTEN } from '../../src/ui/navigation/farben';

const quelle = (name: string) =>
  readFileSync(new URL(`../../src/ui/navigation/${name}`, import.meta.url), 'utf8');

describe('Navigation: keyboard focus stays visible', () => {
  it('every field that switches the browser ring off marks keyboard focus itself', () => {
    for (const name of ['Ring.tsx', 'ReibNavi.tsx']) {
      const text = quelle(name);
      const ohne = (text.match(/(style[:=]\s*\{?|\.\.\.)OHNE_KASTEN/g) ?? []).length;
      const marke = (text.match(/onFocus[^\n]*fokusMarke/g) ?? []).length;
      expect(ohne, name).toBeGreaterThan(0);
      expect(marke, name).toBeGreaterThanOrEqual(ohne);
    }
  });
});

describe('Navigation: a piece focused mid-glide is still turned into view', () => {
  it('the wheel pieces ask the wheel whether it still moves, not only whether the piece looks visible', () => {
    // A piece can look wholly visible while the wheel still glides to the previous key's piece: the glide would then end
    // on its own target and leave the focused piece cut off.
    const navi = quelle('ReibNavi.tsx');
    expect(quelle('Ring.tsx')).toMatch(/zeigen\(ganzSichtbar\(el\)\)/);
    expect(quelle('lage.ts')).toMatch(/const bewegt = \(\) => lauf\.current !== undefined/);
    expect((navi.match(/sichtbar && !lage\.bewegt\(\)/g) ?? []).length).toBe(2);
  });
});

describe('Navigation: no boxes around fields', () => {
  it('the shared style switches off tap highlight and focus ring', () => {
    expect(OHNE_KASTEN).toEqual({ WebkitTapHighlightColor: 'transparent', outline: 'none' });
  });

  it('the frame passes the transparent tap highlight down to every field', () => {
    expect(quelle('Rahmen.tsx')).toMatch(
      /WebkitTapHighlightColor: OHNE_KASTEN\.WebkitTapHighlightColor/,
    );
  });

  it('every tappable field carries the style', () => {
    for (const name of ['Ring.tsx']) {
      const text = quelle(name);
      const knoepfe = (text.match(/role(?::|=\{)[^,\n]*'button'/g) ?? []).length;
      // every use beside the import
      const mitStil = (text.match(/OHNE_KASTEN/g) ?? []).length - 1;
      expect(knoepfe, name).toBeGreaterThan(0);
      expect(mitStil, name).toBeGreaterThanOrEqual(knoepfe);
    }
  });
});

// The pages are drawn for light mode only (white rows, inherited text); in dark mode the wheel's
// light text would sit on their white rows.
describe('Navigation: the existing pages stay readable in dark mode', () => {
  it('a real page stands on a light sheet with its own dark text', () => {
    const blatt =
      /data-blatt="hell"\s*style=\{\{([^}]*)\}\}/.exec(quelle('ReibNavi.tsx'))?.[1] ?? '';
    expect(blatt).toMatch(/background: '#fff'/);
    expect(blatt).toMatch(/color: '#1d232a'/);
    expect(blatt).toMatch(/colorScheme: 'light'/);
  });
});

describe('Navigation: the page scroller keeps scrolled-to content clear of the small wheel', () => {
  it('the scroller\'s scroll-padding and the content padding both use the wheel\'s reserved room', () => {
    const navi = quelle('ReibNavi.tsx');
    const rad = quelle('MiniRad.tsx');
    expect(rad).toMatch(/RAD_FREIRAUM = MINIRAD_GROESSE \+ 2 \* MINIRAD_RAND/);
    expect(navi).toMatch(/scrollPaddingBottom: RAD_FREIRAUM/);
    expect(navi).toMatch(/padding: `12px 12px \$\{RAD_FREIRAUM\}px`/);
  });
});
