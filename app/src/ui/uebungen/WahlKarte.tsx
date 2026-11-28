import type { Token, Wahl } from '../../logic/uebungen/typen';
import { Satz } from './Satz';
import { FARBE, hauptknopf, knopf } from './stil';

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
}: {
  wahl: Wahl;
  gewaehlt: number | undefined;
  onWaehlen: (option: number) => void;
  onWort: (token: Token) => void;
  onAnhoeren: (text: string | undefined) => void;
  /** False on the devices that only follow (shared round): the reactions show, choosing is not theirs. */
  waehlbar?: boolean;
}) {
  const klein = { ...knopf, padding: '8px 14px', fontSize: 17 };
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
      {wahl.optionen.map((option, i) => {
        const dieses = gewaehlt === i;
        return (
          <div
            key={i}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              border: `3px solid ${dieses ? FARBE.gruen : FARBE.rand}`,
              background: dieses ? FARBE.gruenHell : '#fff',
              borderRadius: 16,
              padding: 14,
            }}
          >
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span aria-hidden="true" style={{ fontSize: 26, fontWeight: 800, color: FARBE.leise }}>
                {BUCHSTABE[i] ?? i + 1}
              </span>
              <Satz tokens={option.zeile.tokens} zustand={offen} groesse={28} onWort={onWort} onAufdecken={() => undefined} />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" style={klein} onClick={() => onAnhoeren(option.zeile.sprechen)}>
                🔊 Anhören
              </button>
              {(waehlbar || dieses) && <button
                type="button"
                disabled={!waehlbar}
                aria-pressed={dieses}
                style={dieses ? { ...hauptknopf, padding: '8px 14px', fontSize: 17 } : klein}
                onClick={() => onWaehlen(i)}
              >
                {dieses ? `${BUCHSTABE[i] ?? i + 1} gewählt ✓` : `${BUCHSTABE[i] ?? i + 1} ${wahl.frage ? 'wählen' : 'sagen'}`}
              </button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
