import { useEffect, useMemo, useState } from 'react';
import { beiMeldungen, meldungenLaden, meldungenLeeren } from '../../io/meldungen';
import { kopierStand, meldungenText, zeitText } from '../../logic/meldungen/meldungen';
import { unterRand } from '../../logic/stunde/passung';
import { FARBE, hauptknopf, klein, knopf } from '../uebungen/stil';

/**
 * „Gemeldete Aussprachen“: every „Klingt falsch?“ of this device — on the teacher's device also those of the
 * iPads in the lesson — and the whole list as one text to copy.
 */
export function MeldungenSeite({ onZurueck }: { onZurueck: () => void }) {
  const [liste, setListe] = useState(meldungenLaden);
  const [versuch, setVersuch] = useState<{ text: string; ok: boolean }>();
  useEffect(() => beiMeldungen(() => setListe(meldungenLaden())), []);
  const text = useMemo(() => meldungenText(liste), [liste]);
  const stand = kopierStand(text, versuch);
  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setVersuch({ text, ok: true });
    } catch {
      // No clipboard (older Safari, file://): the text field below is selected for copying by hand.
      const feld = document.getElementById('meldungen-text');
      if (feld instanceof HTMLTextAreaElement) feld.select();
      setVersuch({ text, ok: false });
    }
  };
  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        // A scroll container has its own touch behaviour: the root's 'manipulation' does not reach inside it.
        touchAction: 'manipulation',
        background: '#fff',
        color: FARBE.text,
        fontFamily: 'system-ui, sans-serif',
        padding: `16px 16px ${unterRand(40)}`,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <button type="button" style={{ ...klein, alignSelf: 'flex-start', fontSize: 16 }} onClick={onZurueck}>
          ← Zurück
        </button>
        <h1 style={{ margin: 0, fontSize: 30 }}>Gemeldete Aussprachen</h1>
        <p style={{ margin: 0, color: FARBE.leise }}>
          Nach „⚑ Klingt falsch?“ unter einer Karte. Den Text kopieren und an die Person geben, die die App pflegt – dann wird die Aufnahme neu gemacht.
        </p>
        {liste.length === 0 ? (
          <p style={{ margin: 0 }}>Noch keine Meldung.</p>
        ) : (
          <>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {liste.map((m) => (
                <li key={`${m.von}|${m.text}`}>
                  <strong>
                    „<span lang="en">{m.text}</span>“
                  </strong>
                  <span style={{ color: FARBE.leise }}>
                    {' '}
                    · {m.wo || 'Ort unbekannt'} · {m.von}
                    {m.anzahl > 1 ? ` · ${m.anzahl}×` : ''} · {zeitText(m.zeit)}
                  </span>
                </li>
              ))}
            </ul>
            <textarea id="meldungen-text" aria-label="Gemeldete Aussprachen als Text" readOnly value={text} rows={Math.min(12, liste.length + 2)} style={{ width: '100%', fontSize: 16, boxSizing: 'border-box' }} />
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button type="button" style={hauptknopf} onClick={() => void kopieren()}>
                {stand === 'kopiert' ? 'Kopiert ✓' : 'Text kopieren'}
              </button>
              <button
                type="button"
                data-fokus-nie=""
                style={knopf}
                onClick={() => {
                  if (window.confirm('Alle Meldungen auf diesem Gerät löschen?')) meldungenLeeren();
                }}
              >
                Liste leeren
              </button>
            </div>
            {stand === 'von-hand' && (
              <p role="alert" style={{ margin: 0, color: FARBE.fehler }}>
                Kopieren ging nicht von selbst. Der Text oben ist markiert – bitte von Hand kopieren.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
