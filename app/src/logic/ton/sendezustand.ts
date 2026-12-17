import { MAX_BYTES } from './modem';

/**
 * What the teacher's sound invitation is doing, for the line under its button:
 * - 'aus': not switched on;
 * - 'laeuft': it plays the open invitation in a loop;
 * - 'zuLang': switched on, but the invitation does not fit into the sound (nothing plays);
 * - 'wartet': switched on, but no invitation could be made (nothing plays until „Noch einmal“ makes one);
 * - 'bereitet': switched on while the next invitation is being made (a moment after each iPad): nothing plays and
 *   nothing is said, so the line does not change twice for every iPad that joins.
 */
export type Sendezustand = 'aus' | 'laeuft' | 'zuLang' | 'wartet' | 'bereitet';

export function sendezustand(an: boolean, bytes: Uint8Array | undefined, einladungFehlt: boolean): Sendezustand {
  if (!an) return 'aus';
  if (bytes === undefined) return einladungFehlt ? 'wartet' : 'bereitet';
  return bytes.length > MAX_BYTES ? 'zuLang' : 'laeuft';
}
