/**
 * Two iPads of one round can run different builds of the app (an old home-screen app after a publication): the
 * host sends the card number, this device builds the steps from its own bundled data. True when this device has
 * no step for the card the host shows, so the card cannot be drawn here.
 */
export function schrittFehlt(schritte: readonly unknown[], karte: number): boolean {
  return !Number.isInteger(karte) || karte < 0 || karte >= schritte.length;
}

/** Bottom padding of a full page: at least `mindestens` px, more under the home indicator of a notched device. */
export function unterRand(mindestens: number): string {
  return `max(${mindestens}px, env(safe-area-inset-bottom))`;
}
