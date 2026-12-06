// Reading aloud on every device of a task at once (synchronous playback):
// the teacher's device names a start a little ahead on its own clock, and every iPad starts
// the clip when its clock shows that moment. For that an iPad learns how far its clock is from the host's: it sends
// its time („uhr“), the host answers with its own („zeit“); of several such samples the one with the shortest round
// trip counts (the rule of NTP: the shorter the way, the less it can be off). Pure.

/** How far ahead the host sets the start: time for the message to arrive and the clip to load. */
export const VORLAUF_MS = 800;
/** Samples kept per connection; older ones drop out (a clock drifts a little). */
export const MAX_PROBEN = 8;
/** A sample whose round trip took longer than this says too little about the clocks. */
export const MAX_RUNDE_MS = 2000;

/** One sample: this device's time when it asked, the host's time in its answer, this device's time on arrival. */
export interface Probe {
  readonly gesendet: number;
  readonly gastgeber: number;
  readonly zurueck: number;
}

/** The samples with a new one: the last MAX_PROBEN; one that ran backwards or took too long is left out. */
export function probeDazu(proben: readonly Probe[], p: Probe): readonly Probe[] {
  const runde = p.zurueck - p.gesendet;
  if (![p.gesendet, p.gastgeber, p.zurueck].every(Number.isFinite) || runde < 0 || runde > MAX_RUNDE_MS) return proben;
  return [...proben, p].slice(-MAX_PROBEN);
}

/**
 * The host's clock minus this device's, in ms, from the sample with the shortest round trip (the host's answer is
 * taken to lie halfway) — undefined without a sample.
 */
export function versatz(proben: readonly Probe[]): number | undefined {
  let beste: Probe | undefined;
  for (const p of proben) {
    if (!beste || p.zurueck - p.gesendet < beste.zurueck - beste.gesendet) beste = p;
  }
  return beste ? beste.gastgeber - (beste.gesendet + beste.zurueck) / 2 : undefined;
}

/** The moment `um` of the host's clock on this device's clock (without a sample: the clocks are taken as equal). */
export const ortszeit = (um: number, v: number | undefined): number => um - (v ?? 0);

/** The longest an iPad waits for a „Für alle“ start: a wild clock sample or message must not park a clip for hours. */
export const MAX_WARTEN_MS = 3000;

/** How long to wait from `jetzt` for the host's moment `um`: 0 .. MAX_WARTEN_MS (also for NaN and huge values). */
export function wartezeit(um: number, v: number | undefined, jetzt: number): number {
  const w = ortszeit(um, v) - jetzt;
  return Number.isFinite(w) ? Math.min(MAX_WARTEN_MS, Math.max(0, w)) : 0;
}
