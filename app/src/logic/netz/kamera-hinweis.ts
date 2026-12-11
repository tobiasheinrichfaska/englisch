/**
 * What the host page does when the camera decision is in: the reason (if the camera is not usable) and
 * whether it must survive the first invitation, which otherwise clears the hint when it starts.
 */
export function kameraHinweis(fehler?: string): { hinweis?: string; hinweisBehalten: boolean } {
  if (!fehler) return { hinweisBehalten: false };
  return { hinweis: `${fehler} Die Antwort des iPads kann dann als Text eingefügt werden.`, hinweisBehalten: true };
}
