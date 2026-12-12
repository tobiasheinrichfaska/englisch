import { useEffect, useRef, useState } from 'react';
import { neuAnfangenFragen } from '../../logic/uebungen/seite';
import { useInnereEbene } from '../navigation/innereEbenen';
import { FARBE, hauptknopf, knopf } from './stil';

/**
 * The „Level N“ button of a running round. A tap resets the whole round, so with progress it first asks
 * „Neu anfangen?“ (an element of the page, no history entry: the system's back closes the question first).
 * Focus goes to the safe „Nein, weiter“ and comes back to the button when the question closes.
 */
export function NeuAnfangen({
  levelNr,
  index,
  beruehrt = false,
  onNeu,
}: {
  levelNr: number;
  /** Step of the round; progress when beyond the first. */
  index: number;
  /** Something was already done on the first step. */
  beruehrt?: boolean;
  onNeu: () => void;
}) {
  const [offen, setOffen] = useState(false);
  const knopfRef = useRef<HTMLButtonElement>(null);
  const neinRef = useRef<HTMLButtonElement>(null);
  const schliessen = () => {
    setOffen(false);
    knopfRef.current?.focus();
  };
  useInnereEbene(offen, schliessen);
  useEffect(() => {
    if (offen) neinRef.current?.focus();
  }, [offen]);
  // The round stays mounted but hidden behind „Wer macht mit?“ („Namen ändern“): an open question would stay
  // registered as an inner level there, so the system's back would only close the invisible popup. It closes with the
  // round (no focus move: the button is hidden too).
  useEffect(() => {
    if (!offen) return;
    const bereich = knopfRef.current?.closest<HTMLElement>('[data-fokus-bereich]');
    if (!bereich) return;
    const beobachter = new MutationObserver(() => {
      if (bereich.hidden) setOffen(false);
    });
    beobachter.observe(bereich, { attributes: true, attributeFilter: ['hidden'] });
    return () => beobachter.disconnect();
  }, [offen]);
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        ref={knopfRef}
        type="button"
        // The button starts the level afresh (at once, or after the question): the name says so. Never a state the
        // name says as well (no aria-pressed); „expanded“ only while the question is open.
        aria-label={`Level ${levelNr + 1} – neu anfangen`}
        aria-expanded={offen ? true : undefined}
        data-fokus-nie=""
        onClick={() => (neuAnfangenFragen(index, beruehrt) ? setOffen(true) : onNeu())}
        style={{ ...knopf, padding: '4px 10px', fontSize: 15, minHeight: 44 }}
      >
        Level {levelNr + 1}
      </button>
      {offen && (
        <div
          role="group"
          aria-label="Neu anfangen?"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              schliessen();
            }
          }}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: 8,
            zIndex: 5,
            // Border and padding count into the width, and the box never grows past the screen: the button starts at
            // the page's 12 px edge, so at 320 px (Slide Over) 280 px plus padding and border would stick out on the
            // right and give the page scroller a horizontal scroll (WCAG 1.4.10). min() is in Safari 15.4.
            boxSizing: 'border-box',
            width: 'min(280px, calc(100vw - 24px))',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: 16,
            background: '#fff',
            color: FARBE.text,
            border: `2px solid ${FARBE.rand}`,
            borderRadius: 14,
            boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
          }}
        >
          <strong style={{ fontSize: 22 }}>Neu anfangen?</strong>
          <span style={{ fontSize: 18 }}>Dann geht es wieder von vorn los.</span>
          <button ref={neinRef} type="button" style={{ ...hauptknopf, minHeight: 48 }} onClick={schliessen}>
            Nein, weiter
          </button>
          <button type="button" style={{ ...knopf, minHeight: 48 }} onClick={onNeu}>
            Ja, neu
          </button>
        </div>
      )}
    </span>
  );
}
