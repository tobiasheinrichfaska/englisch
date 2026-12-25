import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Safari (from iPadOS 16) marks an entry pushed more than 10 s after the last tap; „Zurück“ on a marked entry skips
// it and the wheel's entry below: the second swipe in a running round left the app, on a page that opened without a
// tap the first. No browser here: hooks stubbed, the history a fake with Safari's rule; real WebKit: MT-VG.
const h = vi.hoisted(() => ({ refs: [] as { current: unknown }[], refNr: 0, effekte: [] as (() => unknown)[] }));
vi.mock('react', () => ({
  useRef: (start: unknown) => (h.refs[h.refNr++] ??= { current: start }),
  useEffect: (e: () => unknown) => void h.effekte.push(e),
}));
vi.mock('../../src/ui/fokusRettung', () => ({ fokusNachRueckgeste: () => undefined }));

interface Eintrag {
  readonly state: unknown;
  readonly markiert: boolean;
}

/** The entries of one tab: another site, then the app at its wheel. */
class Browser extends EventTarget {
  uhr = 0;
  tippZeit = -Infinity;
  eintraege: Eintrag[] = [{ state: 'davor', markiert: false }, { state: null, markiert: false }];
  stelle = 1;
  private spruenge: number[] = [];
  readonly location = { pathname: '/', search: '', hash: '', href: 'https://app.test/' };
  readonly history = this;
  get state(): unknown {
    return this.eintraege[this.stelle]?.state;
  }
  pushState(state: unknown): void {
    this.eintraege.splice(this.stelle + 1, Infinity, { state, markiert: this.uhr - this.tippZeit > 10_000 });
    this.stelle += 1;
  }
  go(weite: number): void {
    this.spruenge.push(weite);
  }
  back(): void {
    this.go(-1);
  }
  private nach(stelle: number): void {
    this.stelle = stelle;
    if (stelle > 0) this.dispatchEvent(Object.assign(new Event('popstate'), { state: this.state }));
    for (let w = this.spruenge.shift(); w !== undefined; w = this.spruenge.shift()) this.nach(stelle + w);
  }
  /** Safari's „Zurück“ (WebBackForwardList: marked entries go together with the user's entry below them). */
  wischen(): void {
    let ziel = this.stelle;
    while (this.eintraege[ziel]?.markiert) ziel -= 1;
    this.nach(ziel - 1);
  }
  /** A tap; `handler`: what the page does with it before the browser gets to the history. */
  tippen(handler?: () => void): void {
    this.tippZeit = this.uhr;
    const e = new Event('click');
    Object.defineProperty(e, 'isTrusted', { value: true });
    this.dispatchEvent(e);
    handler?.();
    const w = this.spruenge.shift();
    if (w !== undefined) this.nach(this.stelle + w);
  }
}

let b: Browser;
type Zeige = (offen: string | null, zurueck?: () => unknown) => void;
let weitererHook: () => Zeige;
let zeige: Zeige;
beforeEach(async () => {
  vi.resetModules();
  b = new Browser();
  vi.stubGlobal('window', b);
  vi.stubGlobal('history', b);
  vi.stubGlobal('performance', { now: () => b.uhr });
  const { useZurueckGeste: hook } = await import('../../src/ui/navigation/useZurueckGeste');
  weitererHook = () => {
    const refs: { current: unknown }[] = [];
    let erstes = true;
    return (offen, zurueck = () => false) => {
      h.refs = refs;
      h.refNr = 0;
      h.effekte = [];
      hook(offen, zurueck);
      // the first two effects run after every render, the others once
      for (const e of erstes ? h.effekte : h.effekte.slice(0, 2)) e();
      erstes = false;
    };
  };
  zeige = weitererHook();
});
afterEach(() => vi.unstubAllGlobals());

const inDerApp = () => b.stelle > 0;

it('a round started by a tap stays however often and late one swipes back', () => {
  zeige(null);
  b.uhr = 60_000;
  b.tippen();
  zeige('runde');
  for (let i = 0; i < 4; i += 1) {
    b.uhr += 20_000;
    b.wischen();
    expect([inDerApp(), b.state]).toEqual([true, { app: 'seite' }]);
  }
  expect(b.eintraege).toHaveLength(3);
});

it('a page that opened without a tap is safe from the first tap on, and the history does not grow', () => {
  b.uhr = 60_000;
  zeige('wieder');
  b.uhr += 5_000;
  b.tippen();
  b.uhr += 20_000;
  b.wischen();
  b.wischen();
  expect([inDerApp(), b.state]).toEqual([true, { app: 'seite' }]);
  expect(b.eintraege).toHaveLength(3);
});

it('the tap that closes such a page leaves the wheel, and one swipe leaves the app', () => {
  b.uhr = 60_000;
  zeige('netz');
  b.tippen(() => zeige(null));
  expect(b.state).toBeNull();
  b.wischen();
  expect(inDerApp()).toBe(false);
});

it('a view inside the page closes first and the page stays, with a second hook listening (wheel and App)', async () => {
  const { ebeneAnmelden } = await import('../../src/ui/navigation/innereEbenen');
  const zurueck = vi.fn();
  zeige(null);
  weitererHook()(null);
  b.uhr = 60_000;
  b.tippen();
  zeige('uebung', zurueck);
  const abmelden = ebeneAnmelden(() => abmelden());
  b.uhr += 20_000;
  b.wischen();
  expect([zurueck.mock.calls.length, b.state]).toEqual([0, { app: 'seite' }]);
  b.wischen();
  expect([zurueck.mock.calls.length, b.state]).toEqual([1, null]);
});
