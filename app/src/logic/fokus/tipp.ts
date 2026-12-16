/**
 * Bottom bar of a shared round: whether the state change just seen is the answer to this device's own tap.
 * A change made by another device (the teacher turns the card, someone grabs) must never move the focus here,
 * even within the seconds a tap stays remembered.
 */

export type FussKnopf = 'zurueck' | 'weiter' | 'vorgelesen' | 'schnappen';

/** What the state looked like at the tap, or now. */
export interface FussLage {
  readonly karte: number;
  readonly vorgelesen: boolean;
  readonly leser: string | undefined;
}

export interface Tipp {
  readonly knopf: FussKnopf;
  readonly bis: number;
  readonly vorher: FussLage;
}

/** True when the tap is still fresh and the state changed in the way this button causes. */
export function tippWirkt(tipp: Tipp, jetzt: FussLage, zeit: number): boolean {
  if (tipp.bis < zeit) return false;
  switch (tipp.knopf) {
    case 'zurueck':
    case 'weiter':
      return jetzt.karte !== tipp.vorher.karte;
    case 'vorgelesen':
      return jetzt.vorgelesen && !tipp.vorher.vorgelesen;
    case 'schnappen':
      return jetzt.leser !== undefined && jetzt.leser !== tipp.vorher.leser;
  }
}
