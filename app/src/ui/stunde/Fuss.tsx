import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { anhalten } from '../../io/vorlesen';
import { ichTue, mitGeraet } from '../../logic/stunde/anzeige';
import { darfBlaettern, dranBei, istGastgeber, kinderAn, kinderDerAufgabe, leserBei, schnappenDarf, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { tippWirkt, type FussKnopf, type FussLage, type Tipp } from '../../logic/fokus/tipp';
import { rundenSchritte } from '../../logic/uebungen/runde';
import type { RundenLevel } from '../../logic/uebungen/typen';
import { FARBE, hauptknopf, knopf } from '../uebungen/stil';
import { LeserWahl } from './LeserWahl';
import { useStunde } from './stunde';

/** How long „Vorgelesen ✓“ waits for the teacher's device before it says so (instead of seeming to hang). */
const ANTWORT_MS = 4000;

/**
 * Which button of the bottom bar was tapped last. The next card re-mounts the bar (its key holds the card), and
 * „Vorgelesen ✓“ and „Ich lese!“ disappear: the focus would fall to the page. The bar puts it on the same-named
 * button of the new state, else on a neighbour, else on itself — but only when it really got lost, and only for
 * a tap of this device (a change made by another device never moves the focus).
 */
let zuletztGetippt: Tipp | undefined;
const merkeTipp = (knopf: FussKnopf, vorher: FussLage) => {
  zuletztGetippt = { knopf, bis: Date.now() + 2 * ANTWORT_MS, vorher };
};
/** The tap's request was refused: a later change is none of this device's doing. */
const vergissTipp = () => {
  zuletztGetippt = undefined;
};


/** After the state changed: puts the focus back into the bar when this device's tap lost it (see above). */
function fokusNachTipp(fuss: HTMLElement, jetzt: FussLage) {
  const tipp = zuletztGetippt;
  const aktiv = document.activeElement;
  if (!tipp || (aktiv && aktiv !== document.body && document.contains(aktiv))) return;
  if (tipp.bis < Date.now()) {
    zuletztGetippt = undefined;
    return;
  }
  // Only the change this tap causes counts: not one of another device, not a refused request.
  if (!tippWirkt(tipp, jetzt, Date.now())) return;
  const ziel = [tipp.knopf, 'weiter', 'zurueck']
    .map((k) => fuss.querySelector<HTMLElement>(`button[data-fuss="${k}"]:not(:disabled)`))
    .find((e) => e) ?? fuss;
  ziel.focus({ preventScroll: true });
  zuletztGetippt = undefined;
}


/**
 * The bottom of the task, always in sight, so the name of who is on turn is seen at once (in a
 * conversation the bubbles would push it out of view): who reads now
 * (on the teacher's device a chooser to give the card to another child), „Ich lese!“ while a card is open to
 * grab, „Vorgelesen ✓“ and the buttons to turn.
 */
export function Fuss({ stand, u, level, ich }: { stand: Stand; u: LaufendeUebung; level: RundenLevel; ich: string }) {
  const { anfragen, meldung } = useStunde();
  const gastgeber = istGastgeber(stand, ich);
  const platz = dranBei(stand, u.karte, u.aufgabe);
  const leser = leserBei(stand, u.karte, u.aufgabe);
  const meinZug = platz?.geraet.id === ich;
  const darf = darfBlaettern(stand, ich, u.aufgabe);
  const schritt = rundenSchritte(level, u.seed, u.wahlen)[u.karte];
  const offeneWahl = schritt?.art === 'wahl' && schritt.gewaehlt === undefined;
  const wartet = u.zuhoeren && !u.vorgelesen && !gastgeber;
  const offen = u.modus === 'schnappen' && !leser;
  const duerfen = schnappenDarf(stand, u.aufgabe);
  const hier = gastgeber ? [] : kinderAn(stand, ich).filter((k) => kinderDerAufgabe(stand, u.aufgabe).some((x) => x.id === k.id));
  // „Ich lese!“ was tapped: wait for the host — the grab wins (a new state) or is refused (then tap again).
  const [geschnappt, setGeschnappt] = useState(false);
  useEffect(() => {
    if (!geschnappt) return undefined;
    const t = window.setTimeout(() => setGeschnappt(false), ANTWORT_MS);
    return () => window.clearTimeout(t);
  }, [geschnappt]);
  // „Vorgelesen ✓“ was tapped: until the host's state says so the button waits; no answer in time → say it.
  const [gesendet, setGesendet] = useState(false);
  const [keineAntwort, setKeineAntwort] = useState(false);
  useEffect(() => {
    if (!gesendet || u.vorgelesen) return undefined;
    const t = window.setTimeout(() => {
      setGesendet(false);
      setKeineAntwort(true);
    }, ANTWORT_MS);
    return () => window.clearTimeout(t);
  }, [gesendet, u.vorgelesen]);
  const fuss = useRef<HTMLDivElement>(null);
  const lage: FussLage = { karte: u.karte, vorgelesen: u.vorgelesen, leser: leser?.id };
  const leserId = leser?.id;
  useEffect(() => {
    if (fuss.current) fokusNachTipp(fuss.current, { karte: u.karte, vorgelesen: u.vorgelesen, leser: leserId });
  }, [u.karte, u.vorgelesen, u.wahlen, leserId]);
  const zeile: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 700, color: meinZug ? FARBE.gruen : FARBE.text };

  return (
    <div
      ref={fuss}
      tabIndex={-1}
      data-testid="fuss"
      // fokusNachTipp puts the focus back once the host's state arrives; the global rescue would pick „Zurück“ early.
      data-fokus-eigen=""
      style={{ outline: 'none', position: 'sticky', bottom: 0, zIndex: 1, background: '#fff', borderTop: `2px solid ${FARBE.rand}`, padding: '10px 0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      {gastgeber ? (
        <label data-testid="wer-dran" style={{ ...zeile, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          Jetzt {level.verb}:
          <LeserWahl stand={stand} u={u} karte={u.karte} verb={level.verb} />
          {leser && !platz && <span style={{ fontSize: 16, color: FARBE.fehler }}>sitzt an keinem iPad – hier weiterblättern</span>}
        </label>
      ) : (
        <p data-testid="wer-dran" role="status" style={zeile}>
          {offen
            ? `Noch offen – wer ${level.verb}?`
            : leser
              ? `Jetzt ${level.verb}: ${meinZug ? `${leser.name} – du bist dran!` : mitGeraet(stand, leser)}`
              : 'Niemand sitzt an einem Gerät.'}
        </p>
      )}
      {offen && gastgeber && (
        <p style={{ margin: 0, fontSize: 17, color: FARBE.leise }}>
          {duerfen.length > 0 ? `Dürfen schnappen: ${duerfen.map((k) => mitGeraet(stand, k)).join(', ')}` : 'Niemand darf gerade schnappen.'}
        </p>
      )}
      {offen && hier.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {hier.map((k) =>
            duerfen.some((x) => x.id === k.id) ? (
              <button
                key={k.id}
                type="button"
                style={{ ...hauptknopf, fontSize: 24, opacity: geschnappt ? 0.5 : 1 }}
                disabled={geschnappt}
                data-fuss="schnappen"
                onClick={() => {
                  merkeTipp('schnappen', lage);
                  setGeschnappt(true);
                  if (!anfragen({ typ: 'schnappen', aufgabe: u.aufgabe, karte: u.karte, kind: k.id })) vergissTipp();
                }}
              >
                {ichTue(level.verb)}
                {hier.length > 1 ? ` (${k.name})` : ''}
              </button>
            ) : (
              <span key={k.id} style={{ fontSize: 17, color: FARBE.leise }}>
                {k.name} war in dieser Runde schon dran – erst die anderen.
              </span>
            ),
          )}
        </div>
      )}
      {u.zuhoeren && !u.vorgelesen && (meinZug || (gastgeber && !offen)) && (
        <button
          type="button"
          style={{ ...hauptknopf, alignSelf: 'flex-start', opacity: gesendet ? 0.5 : 1 }}
          disabled={gesendet}
          data-fuss="vorgelesen"
          onClick={() => {
            merkeTipp('vorgelesen', lage);
            setGesendet(true);
            setKeineAntwort(false);
            if (!anfragen({ typ: 'vorgelesen', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp();
          }}
        >
          {gesendet ? 'Vorgelesen ✓ …' : 'Vorgelesen ✓'}
        </button>
      )}
      {keineAntwort && !u.vorgelesen && (
        <p role="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
          Das Lehrergerät hat nicht geantwortet – bitte noch einmal „Vorgelesen ✓“ tippen.
        </p>
      )}
      {darf && (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
          <button
            type="button"
            style={{ ...knopf, opacity: u.karte === 0 ? 0.4 : 1 }}
            disabled={u.karte === 0}
            data-fuss="zurueck"
            onClick={() => { merkeTipp('zurueck', lage); anhalten(); if (!anfragen({ typ: 'zurueck', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp(); }}
          >
            ◀ Zurück
          </button>
          <button
            type="button"
            style={{ ...hauptknopf, opacity: wartet || offeneWahl ? 0.4 : 1 }}
            disabled={wartet || offeneWahl}
            data-fuss="weiter"
            onClick={() => { merkeTipp('weiter', lage); anhalten(); if (!anfragen({ typ: 'weiter', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp(); }}
          >
            {offeneWahl ? 'Erst wählen' : wartet ? 'Erst „Vorgelesen ✓“' : u.karte === u.karten - 1 ? 'Fertig ✓' : 'Weiter ▶'}
          </button>
        </div>
      )}
      {meldung && (
        <p role="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
          {meldung}
        </p>
      )}
    </div>
  );
}
