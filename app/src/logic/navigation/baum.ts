// The app's exercises as a tree for the Reibräder: areas on
// the lower wheel, their exercises on the upper one. The pages are not a fixed list —
// every exercise id comes from the exercise data (see ../uebungen/menue.ts).

/** An exercise id, unique in the tree. */
export type SeitenId = string;

/** A distributing node (`kinder`) or a page (`seite`). Ids are unique in the tree. */
export interface Knoten {
  readonly id: string;
  readonly name: string;
  readonly kinder?: readonly Knoten[];
  readonly seite?: SeitenId;
  readonly geplant?: true;
}

/** The pages at the ends of a tree, in order (a page standing in several areas once each). */
export function seitenIn(baum: Knoten): SeitenId[] {
  if (baum.seite) return [baum.seite];
  return (baum.kinder ?? []).flatMap(seitenIn);
}

/** Every node that shows this page (one per area it stands in). */
export function knotenMitSeite(baum: Knoten, seite: SeitenId): Knoten[] {
  return [
    ...(baum.seite === seite ? [baum] : []),
    ...(baum.kinder ?? []).flatMap((k) => knotenMitSeite(k, seite)),
  ];
}

/** The nodes from the root to the node with this id (empty if absent). */
export function wegZu(baum: Knoten, id: string): Knoten[] {
  if (baum.id === id) return [baum];
  for (const kind of baum.kinder ?? []) {
    const weg = wegZu(kind, id);
    if (weg.length > 0) return [baum, ...weg];
  }
  return [];
}

/** The root child a node belongs to (its area), the root itself for the root. */
export function bereichVon(baum: Knoten, id: string): Knoten {
  return wegZu(baum, id)[1] ?? baum;
}
