import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// R105-T1: the teacher's device refuses the camera; the red reason went as soon as the invitation was made anew by
// itself (back online, 30 s away) or an iPad had joined, and the page asked to hold the answer before a camera that is
// off. No jsdom here: the hooks are stubbed (as in scannen-nach-ende.test.ts), the page's events are called by hand.
const h = vi.hoisted(() => ({ werte: [] as unknown[], deps: [] as (readonly unknown[] | undefined)[], platz: 0, gesetzt: false, effekte: [] as (() => void)[], kontext: new Map<unknown, unknown>(), id: Uint8Array.of(1, 2, 3, 4) }));
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  const effekt = (tun: () => unknown, deps?: readonly unknown[]) => {
    const i = h.platz++;
    h.effekte.push(() => {
      const alt = h.deps[i];
      if (alt && deps && deps.every((d, n) => Object.is(d, alt[n]))) return;
      h.deps[i] = deps;
      tun();
    });
  };
  return {
    ...echt,
    useState: (start: unknown) => {
      const i = h.platz++;
      if (!(i in h.werte)) h.werte[i] = typeof start === 'function' ? (start as () => unknown)() : start;
      const setzen = (neu: unknown) => {
        const wert = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(h.werte[i]) : neu;
        if (Object.is(wert, h.werte[i])) return;
        h.werte[i] = wert;
        h.gesetzt = true;
      };
      return [h.werte[i], setzen];
    },
    useRef: (start?: unknown) => {
      const i = h.platz++;
      if (!(i in h.werte)) h.werte[i] = { current: start };
      return h.werte[i];
    },
    useEffect: effekt,
    useLayoutEffect: effekt,
    useContext: (k: unknown) => h.kontext.get(k),
  };
});
const netz = vi.hoisted(() => ({ anbieten: vi.fn() }));
vi.mock('../../src/io/netz', async (original) => ({
  ...(await original<typeof import('../../src/io/netz')>()),
  anbieten: netz.anbieten,
  beschreibungPacken: async (_art: string, id: Uint8Array) => id,
  // Every text that is Base64 is the right answer to the open invitation (its id: the last one made).
  beschreibungLesen: async () => ({ art: 'antwort', id: h.id, sdp: '' }),
  neueId: () => (h.id = Uint8Array.of(...h.id.map((n) => n + 1))),
}));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}
const heisst = (k: Knoten, name: string) => typeof k.type === 'function' && k.type.name === name;
/** Every element of the tree the component returned (its children components are not entered). */
function alle(knoten: unknown): Knoten[] {
  if (Array.isArray(knoten)) return knoten.flatMap(alle);
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return [];
  const k = knoten as Knoten;
  return [k, ...alle(k.props.children)];
}

/** One committed render of a component: passes until none sets state, then the effects of the last pass. */
function rendere(bauen: () => unknown): unknown {
  for (let n = 0; n < 10; n += 1) {
    h.platz = 0;
    h.effekte = [];
    h.gesetzt = false;
    const baum = bauen();
    if (h.gesetzt) continue;
    h.effekte.forEach((e) => e());
    return baum;
  }
  throw new Error('rendert endlos');
}

const VERBOTEN = 'Die Kamera ist hier nicht erlaubt.';
const GRUND = `${VERBOTEN} Die Antwort des iPads kann dann als Text eingefügt werden.`;
const KEINE = 'Das ist keine Antwort auf diese Einladung.';

describe('the teacher\'s device without a camera (R105-T1)', () => {
  const fenster = new Map<string, () => void>();
  const dokument = { visibilityState: 'visible', ereignis: () => {} };
  beforeEach(() => {
    h.werte = [];
    h.deps = [];
    h.id = Uint8Array.of(1, 2, 3, 4);
    fenster.clear();
    netz.anbieten.mockReset().mockImplementation(async () => ({ sdp: '', verbinden: async () => ({}), abbrechen() {} }));
    vi.stubGlobal('window', { location: { hash: '', href: 'https://x/' }, addEventListener: (n: string, f: () => void) => fenster.set(n, f), removeEventListener() {} });
    dokument.visibilityState = 'visible';
    vi.stubGlobal('document', {
      get visibilityState() {
        return dokument.visibilityState;
      },
      addEventListener: (_n: string, f: () => void) => (dokument.ereignis = f),
      removeEventListener() {},
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function seite() {
    const { NetzSeite } = await import('../../src/ui/netz/NetzSeite');
    const { Kontext } = await import('../../src/ui/stunde/stunde');
    const { WiederKontext } = await import('../../src/ui/stunde/wiederaufnahme');
    h.kontext.set(WiederKontext, { codes: new Map(), bereitstellen() {} });
    const aufnehmen = vi.fn();
    h.kontext.set(Kontext, { sitzung: { rolle: 'gastgeber' }, verbunden: [], naechste: 1, eroeffnen() {}, aufnehmen });
    const Gastgeber = alle(rendere(() => NetzSeite({ daten: {} as never, onZurueck() {} }))).find((k) => heisst(k, 'Gastgeber'))?.type as (p: object) => unknown;
    h.werte = [];
    h.deps = [];
    const baum = () => alle(rendere(() => Gastgeber({ daten: {}, onBeendet() {} })));
    const rot = () => baum().filter((k) => k.props['rolle'] === 'alert').map((k) => k.props.children).filter(Boolean) as string[];
    const link = () => baum().find((k) => k.props['testid'] === 'einladung-link')?.props['wert'];
    /** The next invitation stands there. */
    const neue = async (alt: unknown) => vi.waitFor(() => { const l = link(); expect(l).toBeTruthy(); expect(l).not.toBe(alt); });
    const knopf = (text: string) => (baum().find((k) => k.type === 'button' && k.props.children === text)?.props['onClick'] as () => void)();
    const kamera = () => baum().find((k) => heisst(k, 'KameraScan'))?.props as { onFehler(t: string): void; onBereit(): void };
    const antwort = (text: string) => {
      (baum().find((k) => k.props['data-testid'] === 'antwort-eingabe')?.props['onChange'] as (e: object) => void)({ target: { value: text } });
      knopf('Verbinden');
    };
    return { rot, link, neue, knopf, kamera, antwort, aufnehmen };
  }

  it('the reason stays when the device is back online and when it was away for 31 s', async () => {
    const s = await seite();
    s.kamera().onFehler(VERBOTEN);
    await s.neue(undefined);
    expect(s.rot()).toEqual([GRUND]);
    let alt = s.link();
    fenster.get('online')?.();
    await s.neue(alt);
    expect(s.rot()).toEqual([GRUND]);
    alt = s.link();
    const jetzt = Date.now();
    vi.spyOn(Date, 'now').mockReturnValueOnce(jetzt).mockReturnValueOnce(jetzt + 31_000);
    dokument.visibilityState = 'hidden';
    dokument.ereignis();
    dokument.visibilityState = 'visible';
    dokument.ereignis();
    await s.neue(alt);
    expect(s.rot()).toEqual([GRUND]);
  });

  it('it stays when an invitation failed and „Noch einmal“ made one; the failure goes', async () => {
    const s = await seite();
    netz.anbieten.mockRejectedValueOnce(new Error('kein Angebot'));
    s.kamera().onFehler(VERBOTEN);
    await vi.waitFor(() => expect(s.rot()).toEqual([GRUND, 'kein Angebot']));
    s.knopf('Noch einmal');
    await s.neue(undefined);
    expect(s.rot()).toEqual([GRUND]);
  });

  it('it stands beside a refused answer and after an iPad joined; the refusal goes', async () => {
    const s = await seite();
    s.kamera().onFehler(VERBOTEN);
    await s.neue(undefined);
    s.antwort('???');
    await vi.waitFor(() => expect(s.rot()).toHaveLength(2));
    expect(s.rot()[0]).toBe(GRUND);
    expect(s.rot()[1]).toContain(KEINE);
    const alt = s.link();
    s.antwort('AAAA');
    await vi.waitFor(() => expect(s.aufnehmen).toHaveBeenCalled());
    await s.neue(alt);
    expect(s.rot()).toEqual([GRUND]);
  });

  it('with the camera allowed there is no such sentence', async () => {
    const s = await seite();
    s.kamera().onBereit();
    await s.neue(undefined);
    fenster.get('online')?.();
    expect(s.rot()).toEqual([]);
  });
});
