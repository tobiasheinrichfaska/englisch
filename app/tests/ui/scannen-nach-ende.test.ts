import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

// R98-S1: the lesson ends while the iPad shows its join page. The page turns the camera on, but it still held „a code
// is being worked on“ from the earlier join and ignored every code: the reset hung on a value that was true only in
// the render pass React drops (a state set while rendering). No jsdom here: the hooks are stubbed the way React runs
// them — a pass that sets state is dropped with its effects, only the last pass's effects run.
const h = vi.hoisted(() => ({ werte: [] as unknown[], deps: [] as (readonly unknown[] | undefined)[], platz: 0, gesetzt: false, effekte: [] as (() => void)[], kontext: new Map<unknown, unknown>() }));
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
const antworten = vi.hoisted(() => vi.fn());
vi.mock('../../src/io/netz', async (original) => ({
  ...(await original<typeof import('../../src/io/netz')>()),
  beschreibungLesen: async () => ({ art: 'angebot', id: Uint8Array.of(1), sdp: '' }),
  beschreibungPacken: async () => Uint8Array.of(7),
  antworten,
}));
vi.mock('../../src/io/kamera', async (original) => ({
  ...(await original<typeof import('../../src/io/kamera')>()),
  kameraFreigabe: async () => ({ stop() {} }),
}));
vi.mock('../../src/io/identitaet', () => ({ eigeneIdentitaet: async () => undefined }));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}
const heisst = (k: Knoten, name: string) => typeof k.type === 'function' && k.type.name === name;
function finde(knoten: unknown, name: string): Knoten | undefined {
  if (Array.isArray(knoten)) {
    for (const k of knoten) {
      const t = finde(k, name);
      if (t) return t;
    }
    return undefined;
  }
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return undefined;
  const k = knoten as Knoten;
  return heisst(k, name) ? k : finde(k.props.children, name);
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

const LEHRER = { id: 'gastgeber', name: 'Lehrergerät', weg: 'direkt im WLAN', log: [] };
const leer = { sitzung: null, verbunden: [] as unknown[], ausweis: undefined as unknown, meldung: undefined, meldungFrisch: false, beitreten: vi.fn() };
const einladung = (n: number) => `https://x/#s=${btoa(String.fromCharCode(1, 2, 3, n)).replace(/=+$/, '')}`;

describe('the join page after the lesson ended (R98-S1)', () => {
  beforeEach(() => {
    h.werte = [];
    h.deps = [];
    antworten.mockReset();
    vi.stubGlobal('window', { location: { hash: '', href: 'https://x/' }, history: { state: null, replaceState() {} } });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function seite() {
    const { NetzSeite } = await import('../../src/ui/netz/NetzSeite');
    const { Kontext } = await import('../../src/ui/stunde/stunde');
    const { WiederKontext } = await import('../../src/ui/stunde/wiederaufnahme');
    h.kontext.set(WiederKontext, { verbindet: false, kannVersuchen: false, hinweis: undefined, mitCode: vi.fn() });
    const mit = (api: object) => h.kontext.set(Kontext, { ...leer, ...api });
    // `ausweis` set: NetzSeite opens on joining at once; the panel itself then starts without a place.
    mit({ ausweis: { name: 'iPad 1' } });
    const Beitreten = finde(rendere(() => NetzSeite({ daten: {} as never, onZurueck() {} })), 'Beitreten')?.type as (p: object) => unknown;
    h.werte = [];
    h.deps = [];
    mit({});
    const zeige = () => rendere(() => Beitreten({}));
    const scanne = (n: number) => {
      const kamera = finde(zeige(), 'KameraScan');
      expect(kamera).toBeDefined();
      (kamera?.props['onText'] as (t: string) => void)(einladung(n));
    };
    return { mit, zeige, scanne };
  }

  it('the camera reads the next invitation', async () => {
    const { mit, zeige, scanne } = await seite();
    antworten.mockResolvedValueOnce({ sdp: '', abbrechen() {}, verbunden: async () => ({}) });
    scanne(1);
    // In the lesson …
    mit({ sitzung: { rolle: 'geraet', name: 'iPad 1' }, verbunden: [{ ...LEHRER, getrennt: false }], ausweis: { name: 'iPad 1' } });
    await vi.waitFor(() => expect(leer.beitreten).toHaveBeenCalled());
    await new Promise((f) => setTimeout(f, 0));
    expect(finde(zeige(), 'KameraScan')).toBeUndefined();
    // … then out of it, no place kept.
    mit({ verbunden: [{ ...LEHRER, getrennt: true }] });
    antworten.mockReturnValueOnce(new Promise(() => undefined));
    scanne(2);
    await vi.waitFor(() => expect(antworten).toHaveBeenCalledTimes(2));
  });

  it('a code read twice before the page moves on is answered once', async () => {
    const { zeige } = await seite();
    antworten.mockReturnValue(new Promise(() => undefined));
    const onText = finde(zeige(), 'KameraScan')?.props['onText'] as (t: string) => void;
    onText(einladung(1));
    onText(einladung(1));
    onText(einladung(2));
    await vi.waitFor(() => expect(antworten).toHaveBeenCalled());
    await new Promise((f) => setTimeout(f, 0));
    expect(antworten).toHaveBeenCalledTimes(1);
  });
});
