import type { CSSProperties } from 'react';
import { mitGeraet, naechster } from '../../logic/stunde/anzeige';
import { kinderDerAufgabe, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { FARBE, ZIEL } from '../uebungen/stil';
import { useStunde } from './stunde';

const feld: CSSProperties = { fontSize: 18, padding: 6, minHeight: ZIEL, borderRadius: 8, border: `2px solid ${FARBE.rand}`, maxWidth: '100%' };

/** The children of the task to choose from for card `karte` on the teacher's device — '' = by the order, or open. */
export function LeserWahl({ stand, u, karte, verb }: { stand: Stand; u: LaufendeUebung; karte: number; verb: string }) {
  const { anfragen } = useStunde();
  const fest = Object.hasOwn(u.vergeben, String(karte)) ? u.vergeben[String(karte)] : undefined;
  const nachReihe = u.modus === 'reihum' ? naechster(stand, u, karte) : undefined;
  return (
    <select
      aria-label={`Wer ${verb} Karte ${karte + 1}`}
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
