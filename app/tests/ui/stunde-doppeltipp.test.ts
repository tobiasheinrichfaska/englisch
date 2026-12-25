import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { ablaufAus, rundenLevel } from '../../src/logic/stunde/ablauf';
import { schrittVersuch } from '../../src/logic/navigation/entprellen';
import { anwenden, type Anfrage } from '../../src/logic/stunde/nachrichten';
import * as S from '../../src/logic/stunde/stunde';
import { datenLesen } from '../../src/logic/uebungen/typen';

// Double taps in the shared round. On the teacher's device a removal applies at once and the next row moves under the
// finger: a double tap on a child's ✕ removed two children, one on „iPad N entfernen“ two iPads. On an iPad a won
// grab („Ich lese!“) gives the bar „◀ Zurück“ / „Weiter“ under the finger, and the second tap of a double tap sent
// every device of the task a card back; the other way round „◀ Zurück“ or „Weiter ▶“ onto an open card puts
// „Ich lese!“ under the finger, and the second tap grabbed the card. No jsdom here: the hooks are stubbed, the components are rendered as functions
// and the handlers are called at chosen tap times; the browser check (pruefen.mjs) does the real taps.
let stempel = { current: { letzte: null as number | null } };
let api: Record<string, unknown> = {};
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => [typeof start === 'function' ? (start as () => unknown)() : start, vi.fn()],
    useRef: (start?: unknown) => (start && typeof start === 'object' && 'letzte' in start ? stempel : { current: start ?? null }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useId: () => 'id',
    useContext: () => stempel,
  };
});
vi.mock('../../src/ui/stunde/stunde', () => ({ useStunde: () => api }));
vi.mock('../../src/ui/stunde/wiederaufnahme', () => ({ useWiederaufnahme: () => ({ codes: new Map(), entfernen: () => undefined }) }));
vi.mock('../../src/io/vorlesen', () => ({ anhalten: () => undefined, ortSetzen: () => undefined }));

interface Knoten {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}

/** Finds a node; function components on the way are rendered (`tief`) so their buttons can be reached. */
function finde(knoten: unknown, passt: (k: Knoten) => boolean, tief = true): Knoten | undefined {
  if (Array.isArray(knoten)) {
    for (const k of knoten) {
      const t = finde(k, passt, tief);
      if (t) return t;
    }
    return undefined;
  }
  if (!knoten || typeof knoten !== 'object' || !('props' in knoten)) return undefined;
  const k = knoten as Knoten;
  if (passt(k)) return k;
  if (tief && typeof k.type === 'function') return finde((k.type as (p: unknown) => unknown)(k.props), passt, tief);
  return finde(k.props.children, passt, tief);
}

/** Calls `handler` as a tap at `zeit` (ms, the clock of the step guard). */
function tippe(handler: unknown, zeit: number): void {
  vi.stubGlobal('performance', { now: () => zeit + 5 });
  vi.stubGlobal('window', { event: { timeStamp: zeit }, setTimeout: () => 0, clearTimeout: () => undefined });
  (handler as (() => void) | undefined)?.();
}

const ok = (r: S.Ergebnis) => {
  if (!r.ok) throw new Error(r.fehler);
  return r.stand;
};

const knopf = (label: string) => (k: Knoten) => k.type === 'button' && k.props['aria-label'] === label;

describe('double taps in the shared round', () => {
  let stand: S.Stand;
  let anfragen: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    stempel = { current: { letzte: null } };
    // The host applies a request at once (StundeKontext): the next render shows the new state.
    anfragen = vi.fn((a: Anfrage) => {
      stand = ok(anwenden(stand, a, 'haupt'));
      return true;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function geraeteUndKinder(): Promise<unknown> {
    api = { sitzung: { rolle: 'gastgeber', ich: 'haupt', stand }, verbunden: [], anfragen, meldung: undefined, meldungNr: 0 };
    const { GeraeteUndKinder } = await import('../../src/ui/stunde/GeraeteUndKinder');
    return GeraeteUndKinder({ abgewaehlt: new Set(), onAbgewaehlt: () => undefined });
  }

  it('a double tap on a child\'s ✕ removes that child, not also the next one moving under the finger', async () => {
    stand = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    stand = ok(S.geraetDazu(stand, { id: 'ipad-1', name: 'iPad 1' }));
    for (const name of ['Mia', 'Lea', 'Tom']) stand = ok(S.kindNeu(stand, name, 'ipad-1'));
    tippe(finde(await geraeteUndKinder(), knopf('Mia aus der Stunde nehmen'))?.props.onClick, 1000);
    expect(stand.kinder.map((k) => k.name)).toEqual(['Lea', 'Tom']);
    // The second tap hits Lea's ✕, now where Mia's was.
    tippe(finde(await geraeteUndKinder(), knopf('Lea aus der Stunde nehmen'))?.props.onClick, 1120);
    expect(anfragen).toHaveBeenCalledTimes(1);
    expect(stand.kinder.map((k) => k.name)).toEqual(['Lea', 'Tom']);
    // A separate tap later still removes.
    tippe(finde(await geraeteUndKinder(), knopf('Lea aus der Stunde nehmen'))?.props.onClick, 1700);
    expect(stand.kinder.map((k) => k.name)).toEqual(['Tom']);
  });

  it('„Geräte und Kinder“ drops a held Enter on its buttons (auto-repeat)', async () => {
    stand = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    const wurzel = finde(await geraeteUndKinder(), (k) => k.props['aria-label'] === 'Geräte und Kinder', false);
    const taste = wurzel?.props.onKeyDownCapture as ((e: unknown) => void) | undefined;
    expect(taste).toBeTypeOf('function');
    class Element {
      closest(): unknown {
        return this;
      }
    }
    vi.stubGlobal('Element', Element);
    const preventDefault = vi.fn();
    taste?.({ repeat: true, key: 'Enter', target: new Element(), preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('a double tap on „iPad N entfernen“ removes that iPad, not also the next one moving under the finger', async () => {
    const geraetEntfernen = vi.fn();
    const verbunden = ['ipad-1', 'ipad-2'].map((id, i) => ({ id, name: `iPad ${i + 1}`, weg: '', getrennt: true, log: [] }));
    api = { sitzung: { rolle: 'gastgeber', ich: 'haupt', stand: ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc')) }, verbunden, geraetEntfernen, anfragen, ausweis: undefined, meldung: undefined, meldungNr: 0, naechste: 3 };
    const { NetzSeite } = await import('../../src/ui/netz/NetzSeite');
    const seite = NetzSeite({ daten: datenLesen(roh), onZurueck: () => undefined });
    const gastgeber = finde(seite, (k) => typeof k.type === 'function' && (k.type as { name: string }).name === 'Gastgeber', false);
    expect(gastgeber).toBeDefined();
    const entfernen = (name: string) => {
      const inhalt = (gastgeber?.type as (p: unknown) => unknown)(gastgeber?.props);
      return finde(inhalt, (k) => k.type === 'button' && k.props.children !== undefined && String(([] as unknown[]).concat(k.props.children).join('')) === `${name} entfernen`)?.props.onClick;
    };
    tippe(entfernen('iPad 1'), 1000);
    tippe(entfernen('iPad 2'), 1120);
    expect(geraetEntfernen.mock.calls).toEqual([['ipad-1']]);
    tippe(entfernen('iPad 2'), 1700);
    expect(geraetEntfernen.mock.calls).toEqual([['ipad-1'], ['ipad-2']]);
  });

  it('„Ich lese!“ stamps the step guard: the second tap does not go a card back on „◀ Zurück“ shown in its place', async () => {
    const daten = datenLesen(roh);
    const ablauf = ablaufAus(daten);
    let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
    s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
    s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
    const schritte = ablauf('geschichten', 0, 3, []);
    if (!schritte) throw new Error('no steps');
    s = ok(S.uebungStarten(s, 'geschichten', schritte.length, 3, { level: 0, kinder: ['k1', 'k2'], modus: 'schnappen' }));
    const u0 = s.aufgaben[0];
    if (!u0) throw new Error('no task');
    s = ok(anwenden(s, { typ: 'weiter', aufgabe: u0.aufgabe, karte: 0, leser: S.leserBei(s, 0, u0.aufgabe)?.id ?? null }, 'haupt', ablauf));
    const level = rundenLevel(daten, 'geschichten', 0);
    if (!level) throw new Error('no level');
    const anfragen = vi.fn((a: Anfrage) => {
      s = ok(anwenden(s, a, 'ipad-1', ablauf));
      return true;
    });
    api = { anfragen, meldung: undefined, meldungNr: 0 };
    // The parent's guard (GemeinsameRunde): one stamp for every bar of the task.
    const schrittFrei = (pruefen: boolean) => schrittVersuch(stempel.current, pruefen, performance.now());
    const { FussInhalt } = await import('../../src/ui/stunde/Fuss');
    const fuss = () => {
      const u = s.aufgaben[0];
      if (!u) throw new Error('no task');
      return FussInhalt({ stand: s, u, level, ich: 'ipad-1', schrittFrei });
    };
    const ichLese = finde(fuss(), (k) => k.type === 'button' && k.props['data-fuss'] === 'schnappen');
    expect(ichLese).toBeDefined();
    tippe(ichLese?.props.onClick, 1000);
    expect(s.aufgaben[0]?.vergeben['1']).toBe('k1');
    const zurueck = finde(fuss(), (k) => k.type === 'button' && k.props['data-fuss'] === 'zurueck');
    expect(zurueck?.props.disabled).toBe(false);
    tippe(zurueck?.props.onClick, 1120);
    expect(anfragen.mock.calls.map(([a]) => a.typ)).toEqual(['schnappen']);
    expect(s.aufgaben[0]?.karte).toBe(1);
  });

  it('a double tap on „◀ Zurück“ onto an open card does not grab it with „Ich lese!“ shown in its place', async () => {
    // MT-64 step 6: the teacher skipped open card 0 with „Weiter ▶“, Tom grabbed card 1 on his iPad. On his iPad
    // „Ich lese!“ of the open card appears where „◀ Zurück“ was.
    const daten = datenLesen(roh);
    const ablauf = ablaufAus(daten);
    let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
    s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
    s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
    const schritte = ablauf('geschichten', 0, 3, []);
    if (!schritte) throw new Error('no steps');
    s = ok(S.uebungStarten(s, 'geschichten', schritte.length, 3, { level: 0, kinder: ['k1', 'k2'], modus: 'schnappen' }));
    const aufgabe = s.aufgaben[0]?.aufgabe ?? '';
    s = ok(anwenden(s, { typ: 'weiter', aufgabe, karte: 0, leser: null }, 'haupt', ablauf));
    s = ok(anwenden(s, { typ: 'schnappen', aufgabe, karte: 1, kind: 'k2' }, 'ipad-2', ablauf));
    const level = rundenLevel(daten, 'geschichten', 0);
    if (!level) throw new Error('no level');
    const anfragen = vi.fn((a: Anfrage) => {
      s = ok(anwenden(s, a, 'ipad-2', ablauf));
      return true;
    });
    api = { anfragen, meldung: undefined, meldungNr: 0 };
    const schrittFrei = (pruefen: boolean) => schrittVersuch(stempel.current, pruefen, performance.now());
    const { FussInhalt } = await import('../../src/ui/stunde/Fuss');
    const fuss = () => {
      const u = s.aufgaben[0];
      if (!u) throw new Error('no task');
      return FussInhalt({ stand: s, u, level, ich: 'ipad-2', schrittFrei });
    };
    const knopfIm = (name: string) => finde(fuss(), (k) => k.type === 'button' && k.props['data-fuss'] === name);
    tippe(knopfIm('zurueck')?.props.onClick, 1000);
    expect(s.aufgaben[0]?.karte).toBe(0);
    const ichLese = knopfIm('schnappen');
    expect(ichLese).toBeDefined();
    tippe(ichLese?.props.onClick, 1120);
    expect(anfragen.mock.calls.map(([a]) => a.typ)).toEqual(['zurueck']);
    expect(s.aufgaben[0]?.vergeben['0']).toBeUndefined();
    // A real grab later still works, and stamps: a second tap on „◀ Zurück“ / „Weiter ▶“ now under the finger is refused.
    tippe(knopfIm('schnappen')?.props.onClick, 1500);
    expect(s.aufgaben[0]?.vergeben['0']).toBe('k2');
    tippe(knopfIm('weiter')?.props.onClick, 1620);
    expect(s.aufgaben[0]?.karte).toBe(0);
    expect(anfragen.mock.calls.map(([a]) => a.typ)).toEqual(['zurueck', 'schnappen']);
  });

  it('a double tap on „Weiter ▶“ onto an open card does not grab it with „Ich lese!“', async () => {
    // Mia read card 0, Tom card 1: the round starts again, and card 2 is open to Tom at once.
    const daten = datenLesen(roh);
    const ablauf = ablaufAus(daten);
    let s = ok(S.stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 'sabc'));
    s = ok(S.geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(S.geraetDazu(s, { id: 'ipad-2', name: 'iPad 2' }));
    s = ok(S.kindNeu(s, 'Mia', 'ipad-1'));
    s = ok(S.kindNeu(s, 'Tom', 'ipad-2'));
    const schritte = ablauf('geschichten', 0, 3, []);
    if (!schritte) throw new Error('no steps');
    s = ok(S.uebungStarten(s, 'geschichten', schritte.length, 3, { level: 0, kinder: ['k1', 'k2'], modus: 'schnappen' }));
    const aufgabe = s.aufgaben[0]?.aufgabe ?? '';
    s = ok(anwenden(s, { typ: 'schnappen', aufgabe, karte: 0, kind: 'k1' }, 'ipad-1', ablauf));
    s = ok(anwenden(s, { typ: 'weiter', aufgabe, karte: 0, leser: 'k1' }, 'ipad-1', ablauf));
    // The last child of the round gets card 1 without grabbing.
    expect(S.leserBei(s, 1, aufgabe)?.id).toBe('k2');
    const level = rundenLevel(daten, 'geschichten', 0);
    if (!level) throw new Error('no level');
    const anfragen = vi.fn((a: Anfrage) => {
      s = ok(anwenden(s, a, 'ipad-2', ablauf));
      return true;
    });
    api = { anfragen, meldung: undefined, meldungNr: 0 };
    const schrittFrei = (pruefen: boolean) => schrittVersuch(stempel.current, pruefen, performance.now());
    const { FussInhalt } = await import('../../src/ui/stunde/Fuss');
    const fuss = () => {
      const u = s.aufgaben[0];
      if (!u) throw new Error('no task');
      return FussInhalt({ stand: s, u, level, ich: 'ipad-2', schrittFrei });
    };
    const knopfIm = (name: string) => finde(fuss(), (k) => k.type === 'button' && k.props['data-fuss'] === name);
    tippe(knopfIm('weiter')?.props.onClick, 1000);
    expect(s.aufgaben[0]?.karte).toBe(2);
    const ichLese = knopfIm('schnappen');
    expect(ichLese).toBeDefined();
    tippe(ichLese?.props.onClick, 1120);
    expect(s.aufgaben[0]?.vergeben['2']).toBeUndefined();
    tippe(knopfIm('schnappen')?.props.onClick, 1500);
    expect(s.aufgaben[0]?.vergeben['2']).toBe('k2');
    expect(anfragen.mock.calls.map(([a]) => a.typ)).toEqual(['weiter', 'schnappen']);
  });
});
