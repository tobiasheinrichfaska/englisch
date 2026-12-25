import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Browser, browserEinsetzen, gemocktesReact } from './safariVerlauf';

// Safari (from iPadOS 16) marks an entry pushed more than 10 s after the last tap; „Zurück“ on a marked entry skips
// it and the wheel's entry below: the second swipe in a running round left the app, on a page that opened without a
// tap the first. No browser here: hooks stubbed, the history a fake with Safari's rule; real WebKit: MT-VG.
vi.mock('react', async () => (await import('./safariVerlauf')).reactErsatz);
vi.mock('../../src/ui/fokusRettung', () => ({ fokusNachRueckgeste: () => undefined }));

let b: Browser;
type Zeige = (offen: string | null, zurueck?: () => unknown) => void;
let weitererHook: () => Zeige;
let zeige: Zeige;
beforeEach(async () => {
  vi.resetModules();
  b = new Browser();
  browserEinsetzen(b);
  const { useZurueckGeste: hook } = await import('../../src/ui/navigation/useZurueckGeste');
  const { bauteil, rendern } = await gemocktesReact();
  weitererHook = () => {
    const teil = bauteil();
    return (offen, zurueck = () => false) => {
      rendern([[teil, () => hook(offen, zurueck)]]);
      b.mikroLaufen();
    };
  };
  zeige = weitererHook();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const inDerApp = () => b.stelle > 0;

it('a round started by a tap stays however often and late one swipes back', () => {
  zeige(null);
  b.uhr = 60_000;
  b.tippen();
  zeige('runde');
  for (let i = 0; i < 4; i += 1) {
    b.warten(20_000);
    b.wischen();
    expect([inDerApp(), b.state]).toEqual([true, { app: 'seite' }]);
  }
  expect(b.eintraege).toHaveLength(3);
});

it('a page that opened without a tap is safe from the first tap on, and the history does not grow', () => {
  b.uhr = 60_000;
  zeige('wieder');
  b.warten(5_000);
  b.tippen();
  b.warten(20_000);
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
  const zurueck = vi.fn(() => zeige(null));
  zeige(null);
  weitererHook()(null);
  b.uhr = 60_000;
  b.tippen();
  zeige('uebung', zurueck);
  const abmelden = ebeneAnmelden(() => abmelden());
  b.warten(20_000);
  b.wischen();
  expect([zurueck.mock.calls.length, b.state]).toEqual([0, { app: 'seite' }]);
  b.wischen();
  expect([zurueck.mock.calls.length, b.state]).toEqual([1, null]);
});

it('a page that closes onto another page: the next swipe closes that one, then one leaves the app (R97-T2)', () => {
  zeige(null);
  b.uhr = 60_000;
  b.tippen();
  const netz = () => zeige('netz', () => zeige(null));
  netz();
  b.tippen(() => zeige('meldungen', netz));
  b.warten(11_000);
  b.wischen();
  expect([inDerApp(), b.state]).toEqual([true, { app: 'seite' }]);
  b.warten(1_000);
  b.wischen();
  expect([inDerApp(), b.state]).toEqual([true, null]);
  b.wischen();
  expect(inDerApp()).toBe(false);
});

it('a link opened in a round reloaded without a tap blocks nothing: tap, then swipe (R97-T3)', () => {
  // App's part, before its hook listened: the fragment goes off the address.
  b.addEventListener('popstate', () => {
    if (b.location.hash) b.replaceState(b.state, '', '/');
  });
  b.uhr = 60_000;
  zeige('runde');
  b.warten(20_000);
  b.link('#s=AAAAAAAA');
  b.laufen();
  b.warten(20_000);
  b.tippen();
  b.warten(20_000);
  b.wischen();
  b.wischen();
  expect([inDerApp(), b.state]).toEqual([true, { app: 'seite' }]);
  b.tippen(() => zeige(null));
  b.warten(20_000);
  b.tippen(() => zeige('uebung', () => zeige(null)));
  expect(b.state).toEqual({ app: 'seite' });
});

it('a page that does not close after a swipe, and draws nothing new, gets its entry again', () => {
  b.tippen();
  zeige('uebung', () => undefined);
  b.wischen();
  b.warten(1_000);
  expect(b.state).toEqual({ app: 'seite' });
});
