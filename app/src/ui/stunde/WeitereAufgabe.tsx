import { useState } from 'react';
import { ausgewaehlt } from '../../logic/stunde/stunde';
import type { AppDaten } from '../../logic/uebungen/typen';
import { FARBE, knopf } from '../uebungen/stil';
import { GeraeteUndKinder } from './GeraeteUndKinder';
import { ARBEITSFELD } from './RundenRollen';
import { useStunde } from './stunde';
import { UebungFuerAlle } from './UebungFuerAlle';


/** „Weitere Aufgabe“ on the teacher's device while tasks run: the free iPads and children get one more. */
export function WeitereAufgabe({ daten, onFertig }: { daten: AppDaten; onFertig: () => void }) {
  const { sitzung } = useStunde();
  const [abgewaehlt, setAbgewaehlt] = useState<ReadonlySet<string>>(new Set());
  const stand = sitzung?.rolle === 'gastgeber' ? sitzung.stand : undefined;
  if (!stand) return null;
  return (
    <section aria-label="Weitere Aufgabe" {...{ [ARBEITSFELD]: 'oben' }} style={{ display: 'flex', flexDirection: 'column', gap: 12, background: FARBE.flaeche, borderRadius: 14, padding: 12 }}>
      {/* The lesson message has its live region in the round (Fuss or the end page) below: said once. */}
      <GeraeteUndKinder abgewaehlt={abgewaehlt} onAbgewaehlt={setAbgewaehlt} ansagen={false} />
      <UebungFuerAlle daten={daten} kinder={ausgewaehlt(stand, abgewaehlt)} onGestartet={onFertig} />
      <button type="button" style={{ ...knopf, alignSelf: 'flex-start' }} onClick={onFertig}>
        Schließen
      </button>
    </section>
  );
}
