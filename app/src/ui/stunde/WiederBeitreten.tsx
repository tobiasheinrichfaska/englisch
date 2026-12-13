import { Ansage } from '../Ansage';
import { unterRand } from '../../logic/stunde/passung';
import { FARBE, hauptknopf, knopf } from '../uebungen/stil';
import { useStunde } from './stunde';
import { useWiederaufnahme } from './wiederaufnahme';
import { useSchrittSperre } from '../uebungen/entprellen';

/**
 * An iPad that was in a lesson and is out of it now — reloaded, or its connection ended (wieder.ts): with the
 * place the host keeps for it, it goes back by itself („Verbinde wieder …“, wiederaufnahme.ts); else it scans its
 * rejoin code on the host („iPad 2 wieder aufnehmen“, no answer needed) or, as the last way, the invitation and
 * shows its answer. It gets its old name back either way; its children stayed seated.
 */
export function WiederBeitreten({ onScannen }: { onScannen: () => void }) {
  const { ausweis, meldung, ohneStunde } = useStunde();
  const wieder = useWiederaufnahme();
  // „Nicht mehr in der Stunde“ gives the place up: it asks the step guard, which „Noch einmal versuchen“ stamps (that
  // one goes away while it tries, and „Nicht mehr in der Stunde“ can move under the finger).
  const schrittFrei = useSchrittSperre();
  if (!ausweis) return null;
  return (
    <main
      style={{ position: 'fixed', inset: 0, overflowY: 'auto', touchAction: 'manipulation', background: '#fff', color: FARBE.text, fontFamily: 'system-ui, sans-serif', padding: `16px 16px ${unterRand(40)}`, boxSizing: 'border-box' }}
    >
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 30 }}>Wieder in die Stunde?</h1>
        <p style={{ margin: 0, fontSize: 20 }}>
          Dieses iPad war eben „{ausweis.name}“ in der Stunde. Seine Kinder sind auf dem Lehrergerät noch eingetragen.
        </p>
        {/* One always-mounted region: „Verbinde wieder …“ and the hint replace each other in it. */}
        <Ansage style={wieder.verbindet ? { margin: 0, fontSize: 22, fontWeight: 700 } : { margin: 0, fontSize: 18, color: FARBE.leise }}>
          {wieder.verbindet ? 'Verbinde wieder mit dem Lehrergerät …' : [meldung, wieder.hinweis].filter(Boolean).join(' ')}
        </Ansage>
        {!wieder.verbindet && (
          <>
            <ol style={{ margin: 0, paddingLeft: 22, fontSize: 18, lineHeight: 1.5 }}>
              <li>Auf dem Lehrergerät „Per QR aufnehmen“ öffnen – läuft gerade eine Übung: „iPad aufnehmen“.</li>
              <li>Hier „Code scannen“ tippen und den Code „{ausweis.name} wieder aufnehmen“ scannen – fertig.</li>
              <li>
                Steht dort kein Code für dieses iPad: den Code der Einladung scannen und die Antwort dieses iPads vor die Kamera des
                Lehrergeräts halten – dann heißt es wieder „{ausweis.name}“.
              </li>
            </ol>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button type="button" style={hauptknopf} onClick={onScannen}>
                Code scannen
              </button>
              {wieder.kannVersuchen && (
                <button type="button" style={knopf} onClick={() => { schrittFrei(false); wieder.versuchen(); }}>
                  Noch einmal versuchen
                </button>
              )}
              <button type="button" data-fokus-nie="" style={knopf} onClick={() => { if (schrittFrei(true)) ohneStunde(); }}>
                Nicht mehr in der Stunde
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
