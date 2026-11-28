import { useContext, useEffect, useRef, useState } from 'react';
import { meldungSpeichern } from '../../io/meldungen';
import { beimAbspielen, type Gespielt } from '../../io/vorlesen';
import { EIGENES, gesperrt, type Meldung } from '../../logic/meldungen/meldungen';
import { Kontext } from '../stunde/stunde';
import { FARBE, knopf } from '../uebungen/stil';

/** How long „Klingt falsch?“ stays after a clip started to sound. */
const OFFEN_MS = 20000;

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
  const [gemeldet, setGemeldet] = useState<string | undefined>();
  useEffect(() => {
    let frist: number | undefined;
    const weg = beimAbspielen((g) => {
      setZuletzt(g);
      setGemeldet(undefined);
      window.clearTimeout(frist);
      frist = window.setTimeout(() => setZuletzt(undefined), OFFEN_MS);
    });
    return () => {
      weg();
      window.clearTimeout(frist);
    };
  }, []);
  if (!zuletzt) return null;
  if (gemeldet === zuletzt.text) {
    return (
      <p style={{ margin: 0, color: FARBE.leise, fontSize: 15 }}>
        {imUnterricht ? 'Gemeldet ✓ – danke! Die Meldung geht ans Lehrergerät.' : 'Gemeldet ✓ – danke! Sie steht unter „⚑ Gemeldete Aussprachen“.'}
      </p>
    );
  }
  const melden = () => {
    if (gesperrt(letzter.current, Date.now())) return;
    letzter.current = Date.now();
    const m: Meldung = { text: zuletzt.text, datei: zuletzt.datei, wo: zuletzt.wo, von: EIGENES, zeit: Date.now(), anzahl: 1 };
    meldungSpeichern(m);
    if (imUnterricht) stunde.melden(m);
    setGemeldet(zuletzt.text);
  };
  return (
    <button
      type="button"
      onClick={melden}
      style={{ ...knopf, alignSelf: 'flex-start', padding: '6px 12px', fontSize: 15, fontWeight: 600, color: FARBE.leise }}
      aria-label={`Aussprache von „${zuletzt.text}“ melden`}
    >
      ⚑ Klingt falsch?
    </button>
  );
}
