import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// „Fertig ✓“ sits at the bottom of the writing page, and the page kept that scroll position for the next child: „Jetzt
// schreibt: Tom“ and the story so far were out of sight, the only name in sight was that of the child after (regression).
// No jsdom here: a small stand-in keeps state, refs and effect dependencies between the renders.
const h = vi.hoisted(() => ({ zellen: [] as unknown[], stelle: 0, effekte: [] as (() => unknown)[], fremd: (): void => undefined }));
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  const zelle = <T,>(neu: () => T): { wert: T } => (h.zellen[h.stelle++] ??= { wert: neu() }) as { wert: T };
  return {
    ...echt,
    useState: (start: unknown) => {
      const z = zelle(() => (typeof start === 'function' ? (start as () => unknown)() : start));
      return [z.wert, (neu: unknown) => void (z.wert = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(z.wert) : neu)];
    },
    useRef: (start?: unknown) => zelle(() => ({ current: start ?? null })).wert,
    useEffect: (tu: () => unknown, abhaengig?: readonly unknown[]) => {
      const z = zelle<readonly unknown[] | undefined>(() => undefined);
      if (!z.wert || !abhaengig || abhaengig.some((a, i) => !Object.is(a, z.wert?.[i]))) h.effekte.push(tu);
      z.wert = abhaengig;
    },
    useId: () => 'id',
    useContext: () => ({ current: { letzte: null } }),
  };
});
let gespeichert: { figuren: string[]; eintraege: { art: string; text: string; von: string }[] };
vi.mock('../../src/io/geschichte', () => ({
  geschichteLaden: () => gespeichert,
  geschichteSpeichern: (neu: typeof gespeichert) => ((gespeichert = neu), true),
  geschichteNurAufDerSeite: () => false,
  beiFremderGeschichte: (f: () => void) => void (h.fremd = f),
}));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}
const knoten = (k: unknown): Knoten[] =>
  Array.isArray(k) ? k.flatMap(knoten) : k && typeof k === 'object' && 'props' in k ? [k as Knoten, ...knoten((k as Knoten).props.children)] : [];
const text = (k: unknown): string =>
  Array.isArray(k) ? k.map(text).join('') : typeof k === 'string' || typeof k === 'number' ? String(k) : k && typeof k === 'object' && 'props' in k ? text((k as Knoten).props.children) : '';
const zeile = (t: string) => ({ art: 'beschreibung', text: t, von: 'Mia' });

describe('„Schreiben“: the next child begins at the top of the page', () => {
  const behaelter = { scrollTop: 0 };
  const level = { figuren: [{ name: 'Rex', bild: '🐶' }] } as never;
  let SchreibRunde: typeof import('../../src/ui/schreiben/SchreibRunde').SchreibRunde;
  beforeEach(async () => {
    h.zellen = [];
    behaelter.scrollTop = 0;
    vi.stubGlobal('window', { event: undefined });
    gespeichert = { figuren: [], eintraege: ['1.', '2.', '3.', '4.', '5.', '6.'].map(zeile) };
    ({ SchreibRunde } = await import('../../src/ui/schreiben/SchreibRunde'));
    tippe('Weiterschreiben');
  });
  afterEach(() => vi.unstubAllGlobals());

  /** One render with its effects; the page's elements. */
  const zeichne = () => {
    h.stelle = 0;
    h.effekte = [];
    const baum = knoten(SchreibRunde({ level, levelNr: 0, levelNamen: [{ name: 'A' }] as never, onLevel: () => undefined, namen: ['Mia', 'Tom'], onNamen: () => undefined }));
    for (const k of baum) if (k.props.ref) (k.props.ref as { current: unknown }).current = { closest: () => behaelter, focus: () => undefined };
    for (const e of h.effekte) e();
    return baum;
  };
  function tippe(anfang: string) {
    const knopf = zeichne().find((k) => k.type === 'button' && text(k).startsWith(anfang));
    expect(knopf, anfang).toBeDefined();
    (knopf?.props['onClick'] as () => void)();
    zeichne();
  }
  const schreibe = (wert: string) => {
    (zeichne().find((k) => k.type === 'textarea')?.props['onChange'] as (e: unknown) => void)({ target: { value: wert } });
    zeichne();
  };
  const seite = () => text(zeichne()[0]);
  const zeilen = () => (zeichne().find((k) => k.props['eintraege'])?.props['eintraege'] as { text: string }[]).map((e) => e.text);

  it('after „Fertig ✓“, also for the child after that', () => {
    for (const satz of ['Seven.', 'Eight.']) {
      behaelter.scrollTop = 371;
      schreibe(satz);
      expect(behaelter.scrollTop).toBe(371); // typing never moves the page
      tippe('Fertig ✓');
      expect(behaelter.scrollTop).toBe(0);
    }
  });

  it('after a part was taken back', () => {
    behaelter.scrollTop = 371;
    tippe('↩');
    expect(gespeichert.eintraege).toHaveLength(5);
    expect(behaelter.scrollTop).toBe(0);
  });

  it('with the last lines only, when the whole story was open', () => {
    tippe('Ganze Geschichte');
    expect(zeilen()).toHaveLength(6);
    schreibe('Seven.');
    tippe('Fertig ✓');
    expect(zeilen()).toEqual(['4.', '5.', '6.', 'Seven.']);
  });

  it('not at a refused line: its red hint stands at the buttons', () => {
    behaelter.scrollTop = 371;
    tippe('Fertig ✓');
    expect(seite()).toContain('Bitte zuerst etwas auf Englisch schreiben.');
    expect(behaelter.scrollTop).toBe(371);
  });

  it('not at a line of another tab while a child types here', () => {
    schreibe('My half li');
    behaelter.scrollTop = 371;
    gespeichert = { ...gespeichert, eintraege: [...gespeichert.eintraege, zeile('Seven, other tab.')] };
    h.fremd();
    expect(zeilen()).toContain('Seven, other tab.');
    expect(behaelter.scrollTop).toBe(371);
  });
});
