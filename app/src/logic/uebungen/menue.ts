// The exercise data as the Reibräder's tree: areas on the lower wheel, exercises on the upper one.
import type { Knoten } from '../navigation/baum';
import type { AppDaten, Uebung } from './typen';

export function baumAus(daten: AppDaten): Knoten {
  return {
    id: 'start',
    name: daten.titel,
    kinder: daten.bereiche.map((b) => ({
      id: b.id,
      name: b.name,
      kinder: b.uebungen.map((u) => ({ id: `${b.id}/${u.id}`, name: u.name, seite: u.id })),
    })),
  };
}

export function uebungMitId(daten: AppDaten, id: string): Uebung | undefined {
  for (const b of daten.bereiche) {
    const u = b.uebungen.find((x) => x.id === id);
    if (u) return u;
  }
  return undefined;
}
