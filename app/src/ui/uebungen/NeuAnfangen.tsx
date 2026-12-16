import { useContext, useEffect, useRef, useState } from 'react';
import { aussenSchliesst } from '../../logic/navigation/aufklapper';
import { schrittVersuch } from '../../logic/navigation/entprellen';
import { neuAnfangenFragen } from '../../logic/uebungen/seite';
import { useInnereEbene } from '../navigation/innereEbenen';
import { folgeKlickSchlucken, schrittZeit, StempelKontext, useSchrittSperre } from './entprellen';
import { FARBE, hauptknopf, knopf } from './stil';

/**
 * The „Level N“ button of a running round. A tap resets the whole round, so with progress it first asks
 * „Neu anfangen?“ (an element of the page, no history entry: the system's back closes the question first).
 * Focus goes to the safe „Nein, weiter“ and comes back to the button when the question closes.
 * It covers the round below it, so it also closes (no focus move) when focus leaves it, at a tap next to it, at Escape
 * outside it and when the round moves to another step. Escape inside it (on the button too) closes it with focus on the
 * button. A tap on „Nein, weiter“ and a tap next to it only close it: both stamp the step guard, so the second tap of
 * a double tap presses nothing now under the finger, and the click of a tap next to it is swallowed, even of a press
 * held longer than the guard.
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
  // Open for one step only: when the round moves to another step (a card further), the question belonged to the old
  // one and is gone.
  const [offenBei, setOffenBei] = useState<number | null>(null);
  // Dropped at once, so a step back to that card later does not bring it back.
  if (offenBei !== null && offenBei !== index) setOffenBei(null);
  const offen = offenBei === index;
  const setOffen = (ja: boolean) => setOffenBei(ja ? index : null);
  const knopfRef = useRef<HTMLButtonElement>(null);
  const neinRef = useRef<HTMLButtonElement>(null);
  const huelleRef = useRef<HTMLSpanElement>(null);
  const schrittSperre = useSchrittSperre();
  const stempel = useContext(StempelKontext);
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
      if (bereich.hidden) setOffenBei(null);
    });
    beobachter.observe(bereich, { attributes: true, attributeFilter: ['hidden'] });
    return () => beobachter.disconnect();
  }, [offen]);
  // A tap next to the question or Escape with focus outside it closes it (focus stays where it is). Capture phase: a
  // control that stops the event still closes it. Safari gives no relatedTarget to the blur of a tap, so the tap is
  // caught here, not by onBlur. The tap only closes it: its click is swallowed however long the finger stays down
  // (`folgeKlickSchlucken`), and it stamps the step guard, so a coin laid by its pointer events (`useGleichNachSchritt`)
  // and the second tap of a double tap are dropped — this listener runs before both.
  useEffect(() => {
    if (!offen) return;
    const tipp = (e: PointerEvent) => {
      if (!aussenSchliesst(huelleRef.current, 'tipp', e.target)) return;
      schrittVersuch(stempel.current, false, schrittZeit());
      folgeKlickSchlucken(document, e.pointerId);
      setOffenBei(null);
    };
    const taste = (e: KeyboardEvent) => {
      if (aussenSchliesst(huelleRef.current, 'escape', e.target, e.key)) setOffenBei(null);
    };
    document.addEventListener('pointerdown', tipp, true);
    document.addEventListener('keydown', taste, true);
    return () => {
      document.removeEventListener('pointerdown', tipp, true);
      document.removeEventListener('keydown', taste, true);
    };
  }, [offen, stempel]);
  return (
    <span
      ref={huelleRef}
      style={{ position: 'relative', display: 'inline-flex' }}
      // Tab past „Ja, neu“ (or Shift-Tab past the button) leaves the question: it must not stay over the controls the
      // focus moved to.
      onBlur={(e) => {
        if (offen && aussenSchliesst(huelleRef.current, 'fokus', e.relatedTarget)) setOffen(false);
      }}
      // Escape inside closes the question, in it and on the „Level N“ button itself (outside the group: it did nothing
      // there); focus goes to (or stays on) the button.
      onKeyDown={(e) => {
        if (offen && e.key === 'Escape') {
          e.stopPropagation();
          schliessen();
        }
      }}
    >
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
          {/* Stamps the step guard like „Ja, neu“ (its reset stamps it): the popup is gone at once, and the second tap of a
              double tap would press what lay under it (a number choice, a coin). */}
          <button
            ref={neinRef}
            type="button"
            style={{ ...hauptknopf, minHeight: 48 }}
            onClick={() => {
              schrittSperre(false);
              schliessen();
            }}
          >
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
