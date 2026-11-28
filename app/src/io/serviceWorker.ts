// Registers the service worker next to the page (public/sw.js). It only lets Chrome on Android offer
// the install by itself and keeps no copy of anything — see the comment there. A page opened from the
// disk (file://, as in the local tests) cannot have one; the app works the same without it.

export type Anmeldung =
  | { readonly art: 'angemeldet' }
  | { readonly art: 'uebersprungen'; readonly grund: string }
  | { readonly art: 'fehler'; readonly grund: string };

/** Only a page from a web server can have a service worker: http(s), never file://. */
export function serviceWorkerMoeglich(protokoll: string): boolean {
  return protokoll === 'https:' || protokoll === 'http:';
}

export async function serviceWorkerAnmelden(): Promise<Anmeldung> {
  if (!serviceWorkerMoeglich(location.protocol)) {
    return { art: 'uebersprungen', grund: `Seite über ${location.protocol}` };
  }
  // Missing outside a secure context (http on another address than localhost) and in some private windows.
  if (!('serviceWorker' in navigator)) {
    return { art: 'uebersprungen', grund: 'Browser ohne Service Worker' };
  }
  try {
    await navigator.serviceWorker.register('./sw.js');
    return { art: 'angemeldet' };
  } catch (e) {
    return { art: 'fehler', grund: e instanceof Error ? e.message : String(e) };
  }
}
