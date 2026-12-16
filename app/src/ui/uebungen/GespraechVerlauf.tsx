import type { Schritt } from '../../logic/uebungen/runde';
import type { Rolle, Token } from '../../logic/uebungen/typen';
import { Satz } from './Satz';
import { FARBE } from './stil';

const offen = () => ({ enVerdeckt: false, deVerdeckt: false });

/**
 * A conversation so far (Gespräche): every line chosen before step `bis` as a bubble — role A on the left,
 * role B on the right, each with its picture; a tap on a word reads it. Each bubble is a named group (line number
 * and role) so the same word in two bubbles has two distinguishable names.
 */
export function GespraechVerlauf({
  schritte,
  bis,
  rollen,
  onWort,
}: {
  schritte: readonly Schritt[];
  bis: number;
  rollen: Readonly<Record<Rolle, string>>;
  onWort: (token: Token) => void;
}) {
  const zeilen = schritte.slice(0, bis).flatMap((s) => {
    if (s.art !== 'wahl' || s.gewaehlt === undefined) return [];
    const option = s.wahl.optionen[s.gewaehlt];
    return option ? [{ rolle: s.rolle ?? 'A', zeile: option.zeile }] : [];
  });
  if (zeilen.length === 0) return null;
  return (
    <div role="log" aria-label="Gespräch bisher" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {zeilen.map(({ rolle, zeile }, i) => (
        <div
          key={i}
          role="group"
          aria-label={`Zeile ${i + 1}, Rolle ${rolle}`}
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
            alignSelf: rolle === 'A' ? 'flex-start' : 'flex-end',
            flexDirection: rolle === 'A' ? 'row' : 'row-reverse',
            maxWidth: '90%',
          }}
        >
          <span aria-hidden="true" style={{ fontSize: 34, lineHeight: 1 }}>
            {rollen[rolle]}
          </span>
          <div
            style={{
              background: rolle === 'A' ? FARBE.gruenHell : FARBE.flaeche,
              border: `2px solid ${FARBE.rand}`,
              borderRadius: 16,
              padding: '8px 14px',
            }}
          >
            <Satz tokens={zeile.tokens} zustand={offen} groesse={22} onWort={onWort} onAufdecken={() => undefined} />
          </div>
        </div>
      ))}
    </div>
  );
}
