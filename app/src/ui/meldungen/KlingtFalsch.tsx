import { useContext, useEffect, useRef, useState } from 'react';
import { meldungSpeichern } from '../../io/meldungen';
import { beimAbspielen, type Gespielt } from '../../io/vorlesen';
import { EIGENES, gesperrt, type Meldung } from '../../logic/meldungen/meldungen';
import { bereichFokussieren } from '../fokusRettung';
import { Kontext } from '../stunde/stunde';
import { FARBE, klein } from '../uebungen/stil';

/** How long „Klingt falsch?“ stays after a clip started to sound. */
const OFFEN_MS = 20000;

/** Visible text of the button; its accessible name starts with it (Label in Name, WCAG 2.5.3). */
export const KNOPF_TEXT = 'Klingt falsch?';

/** The report button; its name continues the visible text with what it reports. */
export function MeldeKnopf({ text, onMelden, knopfRef }: { text: string; onMelden: () => void; knopfRef?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={knopfRef}
      type="button"
      onClick={onMelden}
      data-fokus-nie=""
      style={{ ...klein, alignSelf: 'flex-start', fontSize: 15, fontWeight: 600, color: FARBE.leise }}
      aria-label={`${KNOPF_TEXT} Aussprache von „${text}“ melden`}
    >
      ⚑ {KNOPF_TEXT}
    </button>
  );
}

/**
 * „⚑ Klingt falsch?“ under the card for a while after a clip played, to report a wrong
 * pronunciation to the teacher's device. A tap keeps the report on this device; an iPad in a lesson
 * also sends it to the teacher's device, which keeps it under the iPad's name.
 */
export function KlingtFalsch() {
  const stunde = useContext(Kontext);
  const imUnterricht = stunde?.sitzung?.rolle === 'geraet';
  const [zuletzt, setZuletzt] = useState<Gespielt | undefined>();
  const letzter = useRef(-Infinity);
  const knopfRef = useRef<HTMLButtonElement>(null);
  const [gemeldet, setGemeldet] = useState<string | undefined>();
  useEffect(() => {
    let frist: number | undefined;
    const weg = beimAbspielen((g) => {
      setZuletzt(g);
      setGemeldet(undefined);
      window.clearTimeout(frist);
      frist = window.setTimeout(() => {
        // The button vanishes without a press: a person focused on it keeps a place (the card's area), not the page.
        const knopf = knopfRef.current;
        if (knopf && document.activeElement === knopf) {
          const bereich = knopf.closest<HTMLElement>('[data-fokus-bereich]') ?? knopf.closest<HTMLElement>('main');
          if (bereich) bereichFokussieren(bereich);
        }
        setZuletzt(undefined);
      }, OFFEN_MS);
    });
    return () => {
      weg();
      window.clearTimeout(frist);
    };
  }, []);
  if (!zuletzt) return null;
  const melden = () => {
    if (gesperrt(letzter.current, Date.now())) return;
    letzter.current = Date.now();
    const m: Meldung = { text: zuletzt.text, datei: zuletzt.datei, wo: zuletzt.wo, von: EIGENES, zeit: Date.now(), anzahl: 1 };
    meldungSpeichern(m);
    if (imUnterricht) stunde.melden(m);
    setGemeldet(zuletzt.text);
  };
  // The live region is there before the report is made, so the confirmation is announced (focus moves on to „Weiter“).
  const bestaetigt = gemeldet === zuletzt.text;
  return (
    <div style={{ alignSelf: 'flex-start' }}>
      {!bestaetigt && (
        <MeldeKnopf text={zuletzt.text} onMelden={melden} knopfRef={knopfRef} />
      )}
      <p role="status" style={{ margin: 0, color: FARBE.leise, fontSize: 15 }}>
        {bestaetigt &&
          (imUnterricht ? 'Gemeldet ✓ – danke! Die Meldung geht ans Lehrergerät.' : 'Gemeldet ✓ – danke! Sie steht unter „⚑ Gemeldete Aussprachen“.')}
      </p>
    </div>
  );
}
