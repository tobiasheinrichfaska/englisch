import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useInSicht } from './inSicht';

/** An empty region: out of the flow (no room, no flex gap), still in the accessibility tree. */
const LEER: CSSProperties = { position: 'absolute', width: 1, height: 1, margin: 0, padding: 0, border: 0, overflow: 'hidden' };

/**
 * How long a region that mounts together with its text stays empty first: the browser has to put the region into
 * its accessibility tree before the text arrives, or the text is often not announced (live-announcer libraries
 * wait about as long).
 */
export const ANSAGE_VERZUG_MS = 100;

/**
 * A live region that is in the page before its text arrives: a region inserted together with its text is often
 * not announced by screen readers (WCAG 4.1.3). Keep it mounted and give it text only when there is a message.
 * Text that is there at its own mount (a card that arrives with its message) shows after `ANSAGE_VERZUG_MS`;
 * a region mounted empty shows its text at once.
 * Without text it takes no room; `style` applies only while there is text, so the margin or gap of a message
 * does not show while it is empty.
 * With `nr` (the count of its messages) every new message comes into sight, see `useInSicht`.
 */
export function Ansage({
  children,
  rolle = 'status',
  style,
  nr = 0,
}: {
  children?: ReactNode;
  rolle?: 'status' | 'alert';
  style?: CSSProperties | undefined;
  nr?: number;
}) {
  const hatText = children !== undefined && children !== null && children !== false && children !== '';
  // Mounted empty, the region is ready at once; mounted with a text, it waits once.
  const [bereit, setBereit] = useState(!hatText);
  useEffect(() => {
    if (bereit) return;
    const t = setTimeout(() => setBereit(true), ANSAGE_VERZUG_MS);
    return () => clearTimeout(t);
  }, [bereit]);
  const da = bereit && hatText;
  const ref = useInSicht<HTMLParagraphElement>(nr, da);
  return (
    <p ref={ref} role={rolle} style={da ? style : LEER}>
      {da ? children : null}
    </p>
  );
}
