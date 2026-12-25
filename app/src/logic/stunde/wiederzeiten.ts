// Pauses and limits of getting an iPad back into the lesson (pure; used by io/wiederaufnahme.ts).
import { abstandErreicht } from '../meldungen/meldungen';
/**
 * After a failed try the iPad tries again by itself after these pauses (regression: a try during a WLAN
 * outage failed, and nothing tried again when the network was back); then it waits for a tap or a scan.
 */
export const WIEDER_MS = [5000, 10000, 20000, 40000, 60000, 60000, 60000, 60000, 60000, 60000]; // about 7 minutes
/** Events (back online, visible again) start a try at most this often. */
export const EREIGNIS_MIN_MS = 2000;
/** Spread of the pauses: x0.7 … x1.3, so iPads that lost the WLAN together do not all knock at the same moment. */
export function streuen(ms: number, zufall: () => number = Math.random): number {
  return Math.round(ms * (0.7 + 0.6 * Math.min(1, Math.max(0, zufall()))));
}
/** A window that waits because another one on this iPad has the lesson looks this often whether that one is still there. */
export const FENSTER_MS = 5000;
/** Automatic tries of one stored way back (connection ended, reload, back online, visible again, the pauses above). */
export const MAX_VERSUCHE = WIEDER_MS.length + 1;
/** A spent place is made anew after this pause — no tight loop when something keeps reaching it. */
export const NEU_MS = 1000;
/** The host's page was hidden this long (the device may have slept, its ports gone): its places are made anew. */
export const LANGE_WEG_MS = 30000;
/** The page was hidden since `verstecktSeit` (undefined: it was not) for LANGE_WEG_MS or more — what it knew of the network is stale. */
export function langeWeg(verstecktSeit: number | undefined, jetzt: number): boolean {
  return verstecktSeit !== undefined && abstandErreicht(verstecktSeit, jetzt, LANGE_WEG_MS);
}
/** Making a place takes the gathering of its addresses (at most 4 s); longer, and it is given up. */
export const MACHEN_MS = 10000;
/** After a failed `machen` the host tries again after these pauses (spread); the last one repeats while the lesson runs. */
export const MACHEN_WIEDER_MS = [5000, 10000, 20000, 40000, 60000];
/** A place held for an iPad that is out of the lesson is closed after this long (it would never be reached). */
export const GEHALTEN_MS = 10 * 60 * 1000;
