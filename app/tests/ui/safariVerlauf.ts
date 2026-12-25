import { vi } from 'vitest';

// The history of one tab as Safari keeps it, and just enough of React for hooks without a DOM. Used with
// `vi.mock('react', () => reactErsatz)`.

export interface Eintrag {
  state: unknown;
  hash: string;
  readonly markiert: boolean;
}

/** The entries of one tab: another site, then the app at its wheel. */
export class Browser extends EventTarget {
  uhr = 0;
  tippZeit = -Infinity;
  eintraege: Eintrag[] = [{ state: 'davor', hash: '', markiert: false }, { state: null, hash: '', markiert: false }];
  stelle = 1;
  spruenge: number[] = [];
  readonly mikro: (() => void)[] = [];
  readonly location: { readonly pathname: string; readonly search: string; readonly hash: string; readonly href: string };
  readonly history = this;
  constructor() {
    super();
    const hash = () => this.eintraege[this.stelle]?.hash ?? '';
    this.location = {
      pathname: '/',
      search: '',
      get hash() {
        return hash();
      },
      get href() {
        return `https://app.test/${hash()}`;
      },
    };
  }
  get state(): unknown {
    return this.eintraege[this.stelle]?.state;
  }
  private neu(state: unknown, hash: string, markiert: boolean): void {
    this.eintraege.splice(this.stelle + 1, Infinity, { state, hash, markiert });
    this.stelle += 1;
  }
  pushState(...[state, , url]: [unknown, string, string]): void {
    this.neu(state, new URL(url, 'https://app.test/').hash, this.uhr - this.tippZeit > 10_000);
  }
  replaceState(...[state, , url]: [unknown, string, string?]): void {
    const e = this.eintraege[this.stelle];
    if (!e) return;
    e.state = state;
    if (url !== undefined) e.hash = new URL(url, 'https://app.test/').hash;
  }
  go(weite: number): void {
    this.spruenge.push(weite);
  }
  back(): void {
    this.go(-1);
  }
  mikroLaufen(): void {
    for (let f = this.mikro.shift(); f; f = this.mikro.shift()) f();
  }
  private melden(): void {
    this.dispatchEvent(Object.assign(new Event('popstate'), { state: this.state }));
    this.mikroLaufen();
  }
  /** The steps the page asked for: one that has no entry to go to does nothing and tells nobody. */
  laufen(): void {
    this.mikroLaufen();
    for (let w = this.spruenge.shift(); w !== undefined; w = this.spruenge.shift()) this.nach(this.stelle + w);
  }
  private nach(stelle: number): void {
    if (stelle < 0 || stelle >= this.eintraege.length) return;
    this.stelle = stelle;
    if (stelle > 0) this.melden();
  }
  /** Safari's „Zurück“ (WebBackForwardList: marked entries go together with the user's entry below them). */
  wischen(): void {
    let ziel = this.stelle;
    while (this.eintraege[ziel]?.markiert) ziel -= 1;
    this.nach(ziel - 1);
    this.laufen();
  }
  vorwaerts(): void {
    this.nach(this.stelle + 1);
    this.laufen();
  }
  /** A link into the open tab; the steps of the page still under way are lost, or come after it. */
  link(hash: string, verloren = true): void {
    if (verloren) this.spruenge = [];
    this.neu(null, hash, false);
    this.melden();
  }
  /** A tap; `handler`: what the page does with it before the browser gets to the history. */
  tippen(handler?: () => void): void {
    this.tippZeit = this.uhr;
    const e = new Event('click');
    Object.defineProperty(e, 'isTrusted', { value: true });
    this.dispatchEvent(e);
    handler?.();
    this.laufen();
  }
  /** The page loads anew on the entry `stelle`: listeners, steps under way and the last tap are gone. */
  neuGeladen(stelle = this.stelle): Browser {
    const b = new Browser();
    return Object.assign(b, { uhr: this.uhr, eintraege: this.eintraege, stelle });
  }
  /** Time passes: Safari's 10 s, and the page's timers (steps asked for arrive long before the next second). */
  warten(ms: number): void {
    this.laufen();
    for (let rest = ms; rest > 0; rest -= 1_000) {
      this.uhr += Math.min(rest, 1_000);
      vi.advanceTimersByTime(Math.min(rest, 1_000));
      this.laufen();
    }
  }
}

/** Puts the browser in place of the globals (call before the modules are imported). */
export function browserEinsetzen(b: Browser): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', b);
  vi.stubGlobal('history', b);
  vi.stubGlobal('performance', { now: () => b.uhr });
  vi.stubGlobal('queueMicrotask', (f: () => void) => void b.mikro.push(f));
}

interface Effekt {
  readonly tun: () => unknown;
  readonly deps?: readonly unknown[] | undefined;
}
interface Bauteil {
  readonly refs: { current: unknown }[];
  effekte: (Effekt & { readonly ende?: unknown })[];
}
let laufend: { teil: Bauteil; ref: number; neu: Effekt[] } = { teil: { refs: [], effekte: [] }, ref: 0, neu: [] };

const bauteil = (): Bauteil => ({ refs: [], effekte: [] });

/** One render of several components (null: not on screen any more): all cleanups first, then the effects, like React. */
function rendern(teile: readonly (readonly [Bauteil, (() => void) | null])[]): void {
  const enden: unknown[] = [];
  const starten: (() => void)[] = [];
  for (const [teil, zeichnen] of teile) {
    laufend = { teil, ref: 0, neu: [] };
    zeichnen?.();
    const { neu } = laufend;
    const alt = teil.effekte;
    const effekte: Bauteil['effekte'] = neu.map((e, i) => {
      const a = alt[i];
      if (a?.deps && e.deps?.every((d, k) => d === a.deps?.[k])) return a;
      if (a) enden.push(a.ende);
      return e;
    });
    if (!zeichnen) {
      enden.push(...alt.map((a) => a.ende));
      teil.refs.length = 0;
    }
    teil.effekte = effekte;
    effekte.forEach((e, i) => {
      if (e !== alt[i]) starten.push(() => void (teil.effekte[i] = { ...e, ende: e.tun() }));
    });
  }
  for (const ende of enden) if (typeof ende === 'function') (ende as () => void)();
  for (const start of starten) start();
}

export const reactErsatz = {
  useRef: (start: unknown) => (laufend.teil.refs[laufend.ref++] ??= { current: start }),
  useEffect: (tun: () => unknown, deps?: readonly unknown[]) => void laufend.neu.push({ tun, deps }),
  bauteil,
  rendern,
};
/** `bauteil` and `rendern` of the instance the mocked react came from (vi.resetModules makes more than one). */
export const gemocktesReact = async (): Promise<typeof reactErsatz> => (await import('react')) as unknown as typeof reactErsatz;
