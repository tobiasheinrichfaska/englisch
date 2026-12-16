// Joining by two codes: what the pages decide about answers and attempts (no camera, no WebRTC here).

/** What helps after an answer was refused or failed: its code is of no further use. */
const NAECHSTER_SCHRITT = 'Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.';

export const KEINE_ANTWORT = `Das ist keine Antwort auf diese Einladung. ${NAECHSTER_SCHRITT}`;

/** After a connection that did not come about. */
export const nachFehlschlag = (grund: string): string => `${grund} ${NAECHSTER_SCHRITT}`;

/**
 * The camera sees a code in every frame: each text is looked at once. One that `ansehen` could not look at
 * (false: no invitation open, the host is just connecting) stays unread and is tried again.
 */
export async function einmalLesen(gelesen: Set<string>, text: string, ansehen: (text: string) => Promise<boolean>): Promise<void> {
  if (gelesen.has(text)) return;
  gelesen.add(text); // before anything is awaited: the next frames must not look again meanwhile
  if (!(await ansehen(text))) gelesen.delete(text);
}

/**
 * The channel an attempt waited for. Once the attempt was given up (`gilt` false) it ends quietly: a channel
 * that still comes is closed, a late error says nothing — undefined either way.
 */
export async function nurAktuell<K extends { schliessen(): void }>(gilt: () => boolean, kommt: Promise<K>): Promise<K | undefined> {
  try {
    const kanal = await kommt;
    if (gilt()) return kanal;
    kanal.schliessen();
    return undefined;
  } catch (e) {
    if (gilt()) throw e;
    return undefined;
  }
}
