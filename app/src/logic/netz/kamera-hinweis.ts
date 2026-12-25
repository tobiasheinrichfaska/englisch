/** What the host page says when its camera is not usable: the reason and the way without it (nothing: it works). */
export function kameraHinweis(fehler?: string): string | undefined {
  return fehler ? `${fehler} Die Antwort des iPads kann dann als Text eingefügt werden.` : undefined;
}
