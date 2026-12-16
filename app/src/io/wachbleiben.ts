// While a lesson runs, the screen stays on (Screen Wake Lock) and leaving the page asks first: a dark iPad
// may drop its connection, and a reload ends it. The browser drops the lock whenever the page is hidden, so it is asked for again on return.
// Without Wake Lock (Safari before 16.4, the floor is 15.4) only the question on leaving remains; iOS shows no such question at all.

interface Sperre {
  release(): Promise<void>;
}
type MitWakeLock = Navigator & { wakeLock?: { request(art: 'screen'): Promise<Sperre> } };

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
      () => undefined, // refused (power saving, no permission): the screen may go dark as before
    );
  };
  const sichtbar = () => {
    if (document.visibilityState === 'visible') anfordern();
  };
  const verlassen = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = ''; // older Chrome and Safari need it to ask
  };
  anfordern();
  document.addEventListener('visibilitychange', sichtbar);
  window.addEventListener('beforeunload', verlassen);
  return () => {
    aus = true;
    document.removeEventListener('visibilitychange', sichtbar);
    window.removeEventListener('beforeunload', verlassen);
    void sperre?.release().catch(() => undefined);
    sperre = undefined;
  };
}
