// Rate limit of the teacher's device per connection: a token bucket (pure). An iPad that floods the channel
// (a bug, a hostile page) must not make the host rewrite its storage and rebroadcast the state without end.

/** Messages of one connection that may arrive at once. */
export const EIMER_GROESSE = 20;
/** Messages per second a connection may keep up. */
export const EIMER_PRO_SEKUNDE = 20;

export interface Eimer {
  readonly marken: number;
  readonly zeit: number;
}

export const eimerNeu = (jetzt: number): Eimer => ({ marken: EIMER_GROESSE, zeit: jetzt });

/** One message at `jetzt`: whether it passes and the bucket after it (a clock that ran backwards adds nothing). */
export function eimerNehmen(e: Eimer, jetzt: number): { readonly erlaubt: boolean; readonly eimer: Eimer } {
  const dazu = Math.max(0, jetzt - e.zeit) * (EIMER_PRO_SEKUNDE / 1000);
  const marken = Math.min(EIMER_GROESSE, e.marken + dazu);
  // A clock stepped back restarts the count at `jetzt`: keeping the old future stamp would block every refill.
  const zeit = jetzt;
  if (marken < 1) return { erlaubt: false, eimer: { marken, zeit } };
  return { erlaubt: true, eimer: { marken: marken - 1, zeit } };
}

/** A connection that has said nothing by then (no „anmelden“, no message) is closed by the host. */
export const ANMELDE_MS = 15000;

/** A refused iPad's channel is closed this long after „voll“ was sent, so the message arrives first. */
export const VOLL_SCHLIESSEN_MS = 1500;
