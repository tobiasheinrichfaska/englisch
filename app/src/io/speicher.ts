// localStorage without surprises: every access can throw (private mode, blocked site data) or the storage can be
// missing. Then reading finds nothing, writing says false and the page goes on without keeping anything.

/** The stored text, or null if there is none or this browser keeps nothing. */
export function lesen(schluessel: string): string | null {
  try {
    return window.localStorage.getItem(schluessel);
  } catch {
    return null;
  }
}

/** Stores the text; false if this browser keeps nothing. */
export function schreiben(schluessel: string, wert: string): boolean {
  try {
    window.localStorage.setItem(schluessel, wert);
    return true;
  } catch {
    return false;
  }
}

/** Removes the entry; false if this browser keeps nothing. */
export function loeschen(schluessel: string): boolean {
  try {
    window.localStorage.removeItem(schluessel);
    return true;
  } catch {
    return false;
  }
}

/** The stored JSON, or undefined if there is none, it is broken, or this browser keeps nothing. */
export function jsonLesen(schluessel: string): unknown {
  const text = lesen(schluessel);
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Calls `f` when another tab of the app may have changed this entry (the camera app opens a new tab for every
 * scanned link, so an iPad often has several): at once by the storage event, and when this page is shown again (a
 * suspended page gets no events). `f` reads the storage again itself; the page's own writes do not call it.
 */
export function beiFremderAenderung(schluessel: string, f: () => void): () => void {
  const geaendert = (e: StorageEvent) => {
    if (e.key === schluessel || e.key === null) f(); // null: everything was cleared
  };
  const sichtbar = () => {
    if (document.visibilityState === 'visible') f();
  };
  window.addEventListener('storage', geaendert);
  window.addEventListener('pageshow', f);
  document.addEventListener('visibilitychange', sichtbar);
  return () => {
    window.removeEventListener('storage', geaendert);
    window.removeEventListener('pageshow', f);
    document.removeEventListener('visibilitychange', sichtbar);
  };
}
