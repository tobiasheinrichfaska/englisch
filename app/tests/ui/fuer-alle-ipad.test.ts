import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verbindungText } from '../../src/logic/stunde/verbindung';

// „🔊 Für alle“ as an iPad gets it. No jsdom here: the hooks are stubbed with a small state store, and flushSync notes
// what runs inside it. The browser check (tests/e2e/pruefen.mjs, „🔊 Für alle“) shows both in the page.
let zustaende: unknown[] = [];
let refs: { current: unknown }[] = [];
let memos: { wert: unknown; von: readonly unknown[] }[] = [];
let effekte: (() => unknown)[] = [];
let platz = 0;
/** Calls of flushSync, and state setters called outside of one. */
let fluesse = 0;
let imFluss = false;
let ausserhalb = 0;
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => {
      const i = platz++;
      if (!(i in zustaende)) zustaende[i] = typeof start === 'function' ? (start as () => unknown)() : start;
      const setzen = (neu: unknown) => {
        if (!imFluss) ausserhalb += 1;
        zustaende[i] = typeof neu === 'function' ? (neu as (alt: unknown) => unknown)(zustaende[i]) : neu;
      };
      return [zustaende[i], setzen];
    },
    useRef: (start?: unknown) => (refs[platz++] ??= { current: start }),
    useMemo: (f: () => unknown, von: readonly unknown[]) => {
      const i = platz++;
      const alt = memos[i];
      if (alt && alt.von.every((d, k) => Object.is(d, von[k]))) return alt.wert;
      return (memos[i] = { wert: f(), von }).wert;
    },
    useEffect: (f: () => unknown) => void effekte.push(f),
    useLayoutEffect: () => undefined,
    useSyncExternalStore: (_: unknown, lesen: () => unknown) => lesen(),
  };
});
vi.mock('react-dom', () => ({
  flushSync: (f: () => unknown) => {
    fluesse += 1;
    imFluss = true;
    try {
      return f();
    } finally {
      imFluss = false;
    }
  },
}));
let ergebnis: 'mp3' | 'fehler' = 'mp3';
let hoerer: (() => void)[] = [];
/** A clip starts to sound on this iPad. */
const klingt = () => hoerer.forEach((f) => f());
vi.mock('../../src/io/vorlesen', () => ({
  vorlesen: () => Promise.resolve(ergebnis),
  beimAbspielen: (f: () => void) => {
    hoerer.push(f);
    return () => undefined;
  },
}));

async function ipad() {
  const { StundeAnbieter } = await import('../../src/ui/stunde/StundeKontext');
  const zeige = () => {
    platz = 0;
    effekte = [];
    const baum = StundeAnbieter({ daten: { bereiche: [] } as never, children: null }) as unknown as { props: { value: { meldung?: string; beitreten: (k: unknown) => void } } };
    return baum.props.value;
  };
  const api = zeige();
  // the first effects; those that need a page (timers, storage) are not what this is about
  for (const f of effekte) {
    try {
      f();
    } catch {
      /* no page here */
    }
  }
  let empfangen: (text: string) => void = () => undefined;
  api.beitreten({ senden: () => true, beiNachricht: (f: typeof empfangen) => void (empfangen = f), beiEnde: () => undefined, schliessen: () => undefined, weg: '' });
  const spielen = async () => {
    empfangen(verbindungText({ t: 'spielen', text: 'zoo', um: Date.now() }));
    await new Promise((r) => setTimeout(r, 0));
  };
  return { spielen, empfangen: (t: string) => empfangen(t), meldung: () => zeige().meldung };
}

beforeEach(() => {
  zustaende = [];
  refs = [];
  memos = [];
  hoerer = [];
  ergebnis = 'mp3';
  fluesse = 0;
});

describe('„🔊 Für alle“ on an iPad', () => {
  it('the hint of a clip that failed goes as soon as any later clip sounds (regression: it stayed until the next card)', async () => {
    const p = await ipad();
    ergebnis = 'fehler';
    await p.spielen();
    expect(p.meldung()).toMatch(/^Vorlesen hat nicht geklappt/);
    ergebnis = 'mp3';
    await p.spielen();
    klingt();
    expect(p.meldung()).toBeUndefined();
  });

  it('a clip that sounds leaves a message that is no such hint', async () => {
    const p = await ipad();
    ergebnis = 'fehler';
    await p.spielen();
    p.empfangen(verbindungText({ t: 'voll', grund: 'platz' }));
    const absage = p.meldung();
    expect(absage).not.toBe(undefined);
    expect(absage).not.toMatch(/^Vorlesen/);
    klingt();
    expect(p.meldung()).toBe(absage);
  });

  it('every message is on the screen before the next one is handled (regression: the old card stopped the new clip)', async () => {
    const p = await ipad();
    fluesse = 0;
    ausserhalb = 0;
    p.empfangen(verbindungText({ t: 'ping', n: 1 }));
    expect(fluesse).toBe(1);
    p.empfangen(verbindungText({ t: 'voll', grund: 'platz' }));
    expect(fluesse).toBe(2);
    expect(ausserhalb).toBe(0);
  });

  it('the shared round stops the old card before the new one can be tapped, and its own hint goes with any clip', () => {
    const quelle = readFileSync('src/ui/stunde/GemeinsameRunde.tsx', 'utf8');
    expect(quelle).toMatch(/useLayoutEffect\(\(\) => \(\) => anhalten\(\), \[u\?\.aufgabe, u\?\.karte\]\)/);
    expect(quelle).toMatch(/useEffect\(\(\) => beimAbspielen\(\(\) => setMeldungText\(undefined\)\), \[\]\)/);
  });
});
