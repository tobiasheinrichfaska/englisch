import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// R99-F1: the teacher's focus rests on „Ping senden“; the iPad's connection ends and is back within a few
// milliseconds. Newer Chromium drops the focus of a disabled button only with the next frame, so the look after the
// focusout ran when the button was usable again, took the loss for a tap on nothing, and the focus stayed at the top
// of the page. No jsdom here: a few stand-ins for the page, the timers are the real order.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (wirkung: () => void) => wirkung(),
}));

type Hoerer = (e: unknown) => void;

class Attrappe {
  tabIndex = 0;
  isConnected = true;
  disabled = false;
  style: Record<string, string> = {};
  constructor(
    readonly tagName: string,
    readonly parentElement: Attrappe | null,
    private readonly attribute: Record<string, string> = {},
  ) {}
  hasAttribute(n: string) { return n in this.attribute; }
  getAttribute(n: string) { return this.attribute[n] ?? null; }
  getClientRects() { return [1]; }
  closest(auswahl: string): Attrappe | null {
    return this.hasAttribute(auswahl.slice(1, -1)) ? this : (this.parentElement?.closest(auswahl) ?? null);
  }
  matches(auswahl: string) { return auswahl === ':disabled' && this.disabled; }
  focus() {
    if (this.disabled || seite.activeElement === this) return;
    seite.activeElement = this;
    melden('focusin', this);
  }
}

class KnopfAttrappe extends Attrappe {}

const hoerer = new Map<string, Hoerer[]>();
const melden = (art: string, target: Attrappe) => hoerer.get(art)?.forEach((f) => f({ target }));
const body = new Attrappe('BODY', null);
const seite = {
  body,
  documentElement: new Attrappe('HTML', null),
  activeElement: body as Attrappe,
  addEventListener: (art: string, f: Hoerer) => hoerer.set(art, [...(hoerer.get(art) ?? []), f]),
  removeEventListener: () => undefined,
};
let mutation: () => void = () => undefined;

const main = new Attrappe('MAIN', body);
const karte = new Attrappe('DIV', main, { role: 'group', 'aria-label': 'Verbindung: iPad 1' });
let ping: Attrappe;

const wo = () => seite.activeElement.tagName;
const sperren = (an: boolean) => {
  ping.disabled = an;
  mutation();
};
/** The browser's part: the focus falls from the control to the page. */
const fallen = () => {
  seite.activeElement = body;
  melden('focusout', ping);
};

beforeEach(async () => {
  vi.useFakeTimers();
  hoerer.clear();
  seite.activeElement = body;
  ping = new KnopfAttrappe('BUTTON', karte);
  vi.stubGlobal('document', seite);
  vi.stubGlobal('window', { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (n: number) => clearTimeout(n) });
  vi.stubGlobal('HTMLElement', Attrappe);
  vi.stubGlobal('HTMLButtonElement', KnopfAttrappe);
  vi.stubGlobal('MutationObserver', class {
    constructor(f: () => void) { mutation = f; }
    observe() {}
    disconnect() {}
  });
  const { useFokusRettung } = await import('../../src/ui/fokusRettung');
  useFokusRettung();
  ping.focus();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('focus lost without a press: the control is disabled and back within milliseconds', () => {
  it('the focus falls after the disabling, the control is usable before the look at the focusout: back on it', () => {
    sperren(true);
    fallen();
    sperren(false);
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('BUTTON');
  });

  it('the browser never dropped the focus (off and on within a frame): the next loss is still repaired', () => {
    sperren(true);
    sperren(false);
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('BUTTON');
    sperren(true);
    fallen();
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('DIV');
  });

  it('a tap on nothing still leaves the focus alone, also when the page changes afterwards', () => {
    fallen();
    vi.advanceTimersByTime(10);
    sperren(true);
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('BODY');
  });
});

// R100-T1: the tick „iPad 1 macht mit“ is disabled when the only child leaves on the iPad; only buttons counted as
// disabled, so the focus of the teacher's keyboard stayed at the top of the page.
describe.each(['INPUT', 'SELECT', 'TEXTAREA'])('focus lost without a press: a disabled %s counts like a button', (art) => {
  let feld: Attrappe;
  const feldSperren = (an: boolean) => {
    feld.disabled = an;
    mutation();
  };
  const feldFallen = () => {
    seite.activeElement = body;
    melden('focusout', feld);
  };
  beforeEach(() => {
    feld = new Attrappe(art, karte);
    feld.focus();
  });

  it('the focus goes to its group', () => {
    feldSperren(true);
    feldFallen();
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('DIV');
  });

  it('also when the browser keeps the focus on the disabled control (WebKit)', () => {
    feldSperren(true);
    vi.advanceTimersByTime(200);
    expect(wo()).toBe('DIV');
  });

  it('usable again within milliseconds: back on it', () => {
    feldSperren(true);
    feldFallen();
    feldSperren(false);
    vi.advanceTimersByTime(200);
    expect(wo()).toBe(art);
  });
});

// R102-U1: the focus rests on „Weiter ▶“ in the bottom bar of a shared round, and another device turns the card: the
// button goes with the old card, and the focus stayed at the top of the page. The new „Weiter ▶“ acts on the next
// child's card, so the bar itself takes the focus.
describe('focus lost without a press in the bottom bar of a shared round', () => {
  const leiste = new Attrappe('SECTION', main, { role: 'group', 'aria-label': 'Wer dran ist', 'data-fokus-eigen': '' });
  let weiter: Attrappe;
  const umblaettern = () => {
    weiter.isConnected = false;
    weiter.getClientRects = () => [];
    seite.activeElement = body;
    melden('focusout', weiter);
    mutation();
  };
  beforeEach(() => {
    leiste.getClientRects = () => [1];
    weiter = new KnopfAttrappe('BUTTON', leiste);
    weiter.focus();
  });

  it('another device turned the card: the bar takes it', () => {
    umblaettern();
    vi.advanceTimersByTime(200);
    expect(seite.activeElement).toBe(leiste);
  });

  it('another device ended the round, the bar is gone too: nothing takes the focus (MT-FR step 9)', () => {
    leiste.getClientRects = () => [];
    umblaettern();
    vi.advanceTimersByTime(200);
    expect(seite.activeElement).toBe(body);
  });

  it('the focus on the bar itself, and the bar goes: nothing takes it', () => {
    leiste.focus();
    leiste.getClientRects = () => [];
    seite.activeElement = body;
    melden('focusout', leiste);
    mutation();
    vi.advanceTimersByTime(200);
    expect(seite.activeElement).toBe(body);
  });

  it('the bar put it on a button itself (own tap): it stays there', () => {
    const neu = new KnopfAttrappe('BUTTON', leiste);
    umblaettern();
    neu.focus();
    vi.advanceTimersByTime(200);
    expect(seite.activeElement).toBe(neu);
  });

  it('the person is elsewhere: it stays there', () => {
    ping.focus();
    weiter.isConnected = false;
    mutation();
    vi.advanceTimersByTime(200);
    expect(seite.activeElement).toBe(ping);
  });
});
