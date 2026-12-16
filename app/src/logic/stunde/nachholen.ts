// A send the channel skipped (its buffer was full: a locked or backgrounded iPad) must not leave that iPad stale
// until the next change. The host remembers which iPads missed a send and gives them the CURRENT state when they
// next speak (pure; the channels are passed in).

export interface Sender {
  senden(text: string): boolean;
}

/** Send to every device; a device whose send was skipped is remembered, one that got it is forgotten. */
export function anAlle(kanaele: ReadonlyMap<string, Sender>, text: string, verpasst: Set<string>): void {
  for (const [id, k] of kanaele) {
    if (k.senden(text)) verpasst.delete(id);
    else verpasst.add(id);
  }
}

/** A device that missed a send speaks: it gets the current state now (not the stale ones it missed). */
export function nachholen(kanal: Sender, id: string, verpasst: Set<string>, aktuell: () => string | undefined): void {
  if (!verpasst.has(id)) return;
  const text = aktuell();
  if (text === undefined) return;
  if (kanal.senden(text)) verpasst.delete(id);
}

/** „ende“ to all devices; a device that could not take it has its channel closed at once, so it learns either way. */
export function endeSenden(kanaele: Iterable<Sender & { schliessen(): void }>, text: string): void {
  for (const k of kanaele) if (!k.senden(text)) k.schliessen();
}
