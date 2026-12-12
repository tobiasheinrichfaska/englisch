import type { CSSProperties } from 'react';
import { mitGeraet, naechster } from '../../logic/stunde/anzeige';
import { kinderDerAufgabe, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { FARBE, ZIEL } from '../uebungen/stil';
import { useStunde } from './stunde';

const feld: CSSProperties = { fontSize: 18, padding: 6, minHeight: ZIEL, borderRadius: 8, border: `2px solid ${FARBE.feld}`, maxWidth: '100%', minWidth: 0 };

/**
 * The children of the task to choose from for card `karte` on the teacher's device — '' = by the order, or open.
 * Its name is the visible text of the label around it („Jetzt liest:“, „Karte 3:“), not an aria-label of its own.
 */
export function LeserWahl({ stand, u, karte }: { stand: Stand; u: LaufendeUebung; karte: number }) {
  const { anfragen } = useStunde();
  const fest = Object.hasOwn(u.vergeben, String(karte)) ? u.vergeben[String(karte)] : undefined;
  const nachReihe = u.modus === 'reihum' ? naechster(stand, u, karte) : undefined;
  return (
    <select
      value={fest ?? ''}
      style={feld}
      onChange={(e) => anfragen({ typ: 'vergeben', aufgabe: u.aufgabe, karte, kind: e.target.value === '' ? null : e.target.value })}
    >
      <option value="">{u.modus === 'reihum' ? `${nachReihe ? `${mitGeraet(stand, nachReihe)} · ` : ''}nach Reihenfolge` : '— offen —'}</option>
      {kinderDerAufgabe(stand, u.aufgabe).map((k) => (
        <option key={k.id} value={k.id}>
          {mitGeraet(stand, k)}
        </option>
      ))}
    </select>
  );
}
