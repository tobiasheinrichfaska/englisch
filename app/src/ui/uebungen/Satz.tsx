import { useEffect, useRef } from 'react';
import type { Token } from '../../logic/uebungen/typen';
import type { WortZustand } from '../../logic/uebungen/runde';
import { FARBE, GLOSSE, ZIEL } from './stil';

/**
 * A row word by word: the English word big and tappable (it is read aloud), under it its German word
 * — or its part of the sum. A hidden word shows „?“ and is uncovered by a tap; so is hidden German.
 * As a list (`liste`) every word stands on its own chip; forbidden words (Tabu) on red chips.
 */
export function Satz({
  tokens,
  zustand,
  groesse = 34,
  liste = false,
  verboten = false,
  onWort,
  onAufdecken,
}: {
  tokens: readonly Token[];
  zustand: (t: number) => WortZustand;
  groesse?: number;
  liste?: boolean;
  verboten?: boolean;
  onWort: (token: Token) => void;
  onAufdecken: (t: number) => void;
}) {
  // The „Deutsch?“ button unmounts when pressed; focus moves to the word button of the same token, not to the page.
  const wortKnoepfe = useRef<(HTMLButtonElement | null)[]>([]);
  const fokusNach = useRef<number | null>(null);
  useEffect(() => {
    if (fokusNach.current === null) return;
    wortKnoepfe.current[fokusNach.current]?.focus({ preventScroll: true });
    fokusNach.current = null;
  });
  // A word that stands twice in a row („is“ … „is“) has the same name twice: its place is added („2. von 2“).
  const schluessel = (token: Token, t: number) => {
    const { enVerdeckt, deVerdeckt } = zustand(t);
    // A covered word is keyed by its visible German gloss (or by nothing when that is hidden too), never by the English.
    if (enVerdeckt) return `\u0001${!deVerdeckt && token.verdeckt !== 'beide' ? token.de : ''}`;
    return `${token.en}\u0000${deVerdeckt ? '' : token.de}`;
  };
  const schluesselAlle = tokens.map(schluessel);
  return (
    <div
      lang="en"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: liste ? 10 : 14,
        rowGap: liste ? 10 : 10,
        alignItems: 'flex-start',
      }}
    >
      {tokens.map((token, t) => {
        const { enVerdeckt, deVerdeckt } = zustand(t);
        // The German word under a covered „?“ is on show (Gestern → say „yesterday“) unless it would give the answer
        // away (`beide`: a hidden sum, a tense said without German); then it is not in the name either.
        const glosseSichtbar = !deVerdeckt && !(enVerdeckt && token.verdeckt === 'beide');
        const gleiche = schluesselAlle.flatMap((k, i) => (k === schluesselAlle[t] ? [i] : []));
        const platz = gleiche.length > 1 ? ` – ${gleiche.indexOf(t) + 1}. von ${gleiche.length}` : '';
        const wortName = platz ? `${token.en}${deVerdeckt ? '' : ` ${token.de}`}${platz}` : undefined;
        const rahmen = liste
          ? {
              border: `2px solid ${verboten ? FARBE.fehler : FARBE.feld}`,
              borderRadius: 12,
              padding: '6px 12px',
              background: verboten ? FARBE.fehlerHell : '#fff',
              minWidth: ZIEL,
              minHeight: ZIEL,
            }
          : { border: 'none', padding: '2px 0', background: 'none', minWidth: ZIEL, minHeight: ZIEL };
        return (
          <div key={t} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
          <button
            type="button"
            ref={(e) => {
              wortKnoepfe.current[t] = e;
            }}
            aria-label={
              enVerdeckt ? `verdeckt${glosseSichtbar ? `: ${token.de}` : ''} – antippen zum Aufdecken${platz}` : wortName
            }
            lang={enVerdeckt ? 'de' : undefined}
            onClick={() => (enVerdeckt ? onAufdecken(t) : onWort(token))}
            style={{
              ...rahmen,
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              cursor: 'pointer',
              color: FARBE.text,
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation',
            }}
          >
            {enVerdeckt ? (
              <span
                style={{
                  fontSize: groesse,
                  fontWeight: 800,
                  lineHeight: 1.1,
                  color: FARBE.leise,
                  border: `2px dashed ${FARBE.feld}`,
                  borderRadius: 10,
                  padding: '0 14px',
                }}
              >
                ?
              </span>
            ) : (
              <span style={{ fontSize: groesse, fontWeight: 800, lineHeight: 1.1, color: verboten ? FARBE.fehler : undefined }}>
                {token.en}
              </span>
            )}
            {deVerdeckt ? null : (
              <span
                lang="de"
                style={{
                  fontSize: Math.max(GLOSSE, groesse * 0.5),
                  color: FARBE.deutsch,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  // A hidden result hides its number too (12 under „twelve“, `beide`; also a tense to be said
                  // without German); English to be said keeps its German under the „?“ (Apfel → apple), so
                  // does a verb column (Simple Past …).
                  visibility: enVerdeckt && token.verdeckt === 'beide' ? 'hidden' : 'visible',
                }}
              >
                {token.de}
              </span>
            )}
          </button>
          {deVerdeckt && (
            // A sibling button, not inside the word button (buttons must not nest; this one is keyboard reachable).
            <button
              lang="de"
              type="button"
              aria-label="Deutsch aufdecken"
              onClick={() => {
                fokusNach.current = t;
                onAufdecken(t);
              }}
              style={{
                fontSize: Math.max(GLOSSE, groesse * 0.5),
                color: FARBE.leise,
                border: `1px dashed ${FARBE.feld}`,
                borderRadius: 8,
                background: 'none',
                padding: '0 10px',
                minHeight: 44,
                cursor: 'pointer',
                WebkitTapHighlightColor: 'transparent',
                touchAction: 'manipulation',
              }}
            >
              Deutsch?
            </button>
          )}
          </div>
        );
      })}
    </div>
  );
}
