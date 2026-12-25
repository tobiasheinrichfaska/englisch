import { mitGeraet } from '../../logic/stunde/anzeige';
import { naechsteReihe, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { FOKUS_ZEILE } from '../fokusRettung';
import { FARBE, NAME_UMBRUCH, kopfknopf } from '../uebungen/stil';
import { LeserWahl } from './LeserWahl';
import { ARBEITSFELD } from './RundenRollen';
import { useStunde } from './stunde';

/** On the teacher's device: the readers of this many cards after the current one can be changed. */
const NAECHSTE_KARTEN = 3;


/**
 * On the teacher's device, to adjust the children's order and give single cards to another
 * child: „Reihum“ the order from the
 * next card on with ↑/↓ — who read stays as it was —, and who reads the next cards.
 */
export function Steuerung({ stand, u }: { stand: Stand; u: LaufendeUebung }) {
  const { anfragen } = useStunde();
  const reihe = naechsteReihe(stand, u.aufgabe);
  const schieben = (i: number, richtung: -1 | 1) => {
    const neu = reihe.map((k) => k.id);
    const j = i + richtung;
    const a = neu[i];
    const b = neu[j];
    if (a === undefined || b === undefined) return;
    neu[i] = b;
    neu[j] = a;
    anfragen({ typ: 'reihe', aufgabe: u.aufgabe, reihe: neu });
  };
  const naechste = Array.from({ length: Math.max(0, Math.min(NAECHSTE_KARTEN, u.karten - u.karte - 1)) }, (_, i) => u.karte + 1 + i);
  // The order list needs two children to reorder; with nothing to show the box would be an empty region.
  if (reihe.length <= 1 && naechste.length === 0) return null;
  return (
    <section aria-label="Reihenfolge und nächste Karten" {...{ [ARBEITSFELD]: '' }} style={{ display: 'flex', gap: 18, flexWrap: 'wrap', border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 12 }}>
      {reihe.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 260px', ...NAME_UMBRUCH }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Reihenfolge ab der nächsten Karte</h3>
          <ol data-testid="reihe" style={{ margin: 0, paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {reihe.map((k, i) => (
              <li key={k.id} {...{ [FOKUS_ZEILE]: '' }} style={{ fontSize: 18, ...NAME_UMBRUCH }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, ...NAME_UMBRUCH }}>
                  {mitGeraet(stand, k)}
                  <button type="button" style={{ ...kopfknopf, opacity: i === 0 ? 0.4 : 1 }} disabled={i === 0} aria-label={`${k.name} früher`} onClick={() => schieben(i, -1)}>
                    ↑
                  </button>
                  <button
                    type="button"
                    style={{ ...kopfknopf, opacity: i === reihe.length - 1 ? 0.4 : 1 }}
                    disabled={i === reihe.length - 1}
                    aria-label={`${k.name} später`}
                    onClick={() => schieben(i, 1)}
                  >
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {naechste.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 260px', ...NAME_UMBRUCH }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Nächste Karten</h3>
          {naechste.map((k) => (
            <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, ...NAME_UMBRUCH }}>
              Karte {k + 1}:
              <LeserWahl stand={stand} u={u} karte={k} />
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
