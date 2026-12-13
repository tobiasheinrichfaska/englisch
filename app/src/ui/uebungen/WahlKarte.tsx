import { Ansage } from '../Ansage';
import { useState } from 'react';
import type { Token, Wahl } from '../../logic/uebungen/typen';
import { Satz } from './Satz';
import { FARBE, ZIEL, hauptknopf, klein, knopf } from './stil';

const offen = () => ({ enVerdeckt: false, deVerdeckt: false });
const BUCHSTABE = ['A', 'B', 'C'];

/**
 * A choice in a story (picking between reactions steers the story): the question, then each reaction with „🔊“ and „Das wählen“; the
 * chosen one is green and can still be changed (the story then goes on from there).
 */
export function WahlKarte({
  wahl,
  gewaehlt,
  onWaehlen,
  onWort,
  onAnhoeren,
  waehlbar = true,
  nurHoeren = false,
  hoerenStart,
  onHoeren,
}: {
  wahl: Wahl;
  gewaehlt: number | undefined;
  onWaehlen: (option: number) => void;
  onWort: (token: Token) => void;
  onAnhoeren: (text: string | undefined) => void;
  /** False on the devices that only follow (shared round): the reactions show, choosing is not theirs. */
  waehlbar?: boolean;
  /**
   * Listening mode (conversations): the sentences are not shown, only A / B / C with „🔊“ — for children who
   * read slowly; „Text zeigen“ uncovers one sentence or all of them.
   */
  nurHoeren?: boolean;
  /** Whether the sentences start covered (default: in listening mode yes). The parent keeps the child's choice from step to step. */
  hoerenStart?: boolean;
  onHoeren?: (hoeren: boolean) => void;
}) {
  const [hoeren, setHoeren] = useState(nurHoeren && (hoerenStart ?? true));
  const [gezeigt, setGezeigt] = useState<ReadonlySet<number>>(new Set());
  const [chor, setChor] = useState<number>();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {wahl.frage && (
        <>
          <Satz tokens={wahl.frage.tokens} zustand={offen} groesse={32} onWort={onWort} onAufdecken={() => undefined} />
          <button type="button" style={{ ...klein, alignSelf: 'flex-start' }} onClick={() => onAnhoeren(wahl.frage?.sprechen)}>
            🔊 Frage anhören
          </button>
        </>
      )}
      {nurHoeren && (
        <>
          <button
            type="button"
            style={{ ...klein, alignSelf: 'flex-start' }}
            onClick={() => {
              setHoeren(!hoeren);
              onHoeren?.(!hoeren);
              setGezeigt(new Set());
              setChor(undefined);
            }}
          >
            {hoeren ? '📖 Text zeigen' : '👂 Nur hören'}
          </button>
          {hoeren && (
            <p style={{ margin: 0, fontSize: 18, color: FARBE.leise }}>
              {/* Only a device that may choose is told to choose (shared round: the iPads not on turn have no „sagen“). */}
              {waehlbar ? 'Erst anhören, dann alle zusammen nachsprechen, dann einen Satz wählen.' : 'Erst anhören, dann alle zusammen nachsprechen.'}
            </p>
          )}
        </>
      )}
      {wahl.optionen.map((option, i) => {
        const dieses = gewaehlt === i;
        const verdeckt = hoeren && !gezeigt.has(i);
        return (
          <div
            key={i}
            role="group"
            aria-label={`Antwort ${BUCHSTABE[i] ?? i + 1}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              border: `3px solid ${dieses ? FARBE.gruen : FARBE.feld}`,
              background: dieses ? FARBE.gruenHell : '#fff',
              borderRadius: 16,
              padding: 14,
            }}
          >
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span aria-hidden="true" style={{ fontSize: 26, fontWeight: 800, color: FARBE.leise }}>
                {BUCHSTABE[i] ?? i + 1}
              </span>
              {option.bild && (
                <span aria-hidden="true" data-testid="antwort-bild" style={{ fontSize: 40, lineHeight: 1.1, minWidth: 56 }}>
                  {option.bild}
                </span>
              )}
              {verdeckt ? (
                <button
                  type="button"
                  style={{ ...knopf, padding: '8px 16px', fontSize: 20, minHeight: ZIEL }}
                  onClick={() => setGezeigt(new Set([...gezeigt, i]))}
                >
                  Text zeigen
                </button>
              ) : (
                <Satz tokens={option.zeile.tokens} zustand={offen} groesse={28} onWort={onWort} onAufdecken={() => undefined} />
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" style={verdeckt ? { ...hauptknopf, padding: '10px 20px', fontSize: 22 } : klein} onClick={() => onAnhoeren(option.zeile.sprechen)}>
                🔊 {verdeckt ? `${BUCHSTABE[i] ?? i + 1} anhören` : 'Anhören'}
              </button>
              {nurHoeren && (
                <button
                  type="button"
                  style={klein}
                  onClick={() => {
                    setChor(i);
                    onAnhoeren(option.zeile.sprechen);
                  }}
                >
                  👥 Alle zusammen
                </button>
              )}
              {(waehlbar || dieses) && <button
                type="button"
                disabled={!waehlbar}
                style={dieses ? { ...hauptknopf, padding: '6px 12px', fontSize: 17, minHeight: ZIEL } : klein}
                onClick={() => onWaehlen(i)}
              >
                {dieses ? `${BUCHSTABE[i] ?? i + 1} gewählt ✓` : `${BUCHSTABE[i] ?? i + 1} ${wahl.frage ? 'wählen' : 'sagen'}`}
              </button>}
            </div>
            <Ansage style={{ margin: 0, fontSize: 22, fontWeight: 700, color: FARBE.gruen }}>
              {chor === i ? '👥 Alle sprechen den Satz jetzt zusammen nach!' : null}
            </Ansage>
          </div>
        );
      })}
    </div>
  );
}
