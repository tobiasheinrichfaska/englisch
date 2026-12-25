// While a lesson runs, the screen stays on (Screen Wake Lock) and leaving the page asks first: a dark iPad
// may drop its connection, and a reload ends it. The browser drops the lock whenever the page is hidden, so it is asked for again on return.
// Safari grants it only within 5 s of a tap (from 17 on also after an earlier grant on this page): a joined, rejoined
// or reloaded device is refused, so a refused or lost lock is asked for again with the next tap.
// No lock before Safari 16.4 (the floor is 15.4); in an installed app before iPadOS 18.4 it is granted but does nothing
// (WebKit bug 254545). There only the question on leaving remains; iOS shows no such question at all.

interface Sperre {
  /** True once the browser took it back (page hidden, battery low). */
  readonly released?: boolean;
  release(): Promise<void>;
}
type MitWakeLock = Navigator & { wakeLock?: { request(art: 'screen'): Promise<Sperre> } };

/** What Safari counts as a tap; `touchend` also comes where no click does. */
const TIPPEN = ['touchend', 'click', 'keydown'] as const;

/** Starts both; the returned function ends them. */
export function stundeSchuetzen(): () => void {
  let sperre: Sperre | undefined;
  let aus = false;
  const anfordern = () => {
    const wl = (navigator as MitWakeLock).wakeLock;
    if (!wl || document.visibilityState !== 'visible') return;
    wl.request('screen').then(
      (s) => {
        if (aus) void s.release().catch(() => undefined);
        else {
          void sperre?.release().catch(() => undefined); // never leave an earlier lock held
          sperre = s;
        }
      },
      () => undefined, // refused (no tap, power saving): the next tap asks again
    );
  };
  const sichtbar = () => {
    if (document.visibilityState === 'visible') anfordern();
  };
  const getippt = () => {
    if (!sperre || sperre.released) anfordern();
  };
  const verlassen = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = ''; // older Chrome and Safari need it to ask
  };
  anfordern();
  document.addEventListener('visibilitychange', sichtbar);
  window.addEventListener('beforeunload', verlassen);
  for (const art of TIPPEN) window.addEventListener(art, getippt, true);
  return () => {
    aus = true;
    document.removeEventListener('visibilitychange', sichtbar);
    window.removeEventListener('beforeunload', verlassen);
    for (const art of TIPPEN) window.removeEventListener(art, getippt, true);
    void sperre?.release().catch(() => undefined);
    sperre = undefined;
  };
}
