// Fixture: an invented tree of nine areas with three pages each (some pages stand in two areas).
// The geometry tests rely on its exact shape.
import type { Knoten } from '../../../src/logic/navigation/baum';

const bereich = (id: string, name: string, seiten: readonly [string, string][]): Knoten => ({
  id,
  name,
  kinder: seiten.map(([seite, seitenName]) => ({ id: `${id}/${seite}`, name: seitenName, seite })),
});

export const BAUM: Knoten = {
  id: 'start',
  name: 'Start',
  kinder: [
    bereich('garten', 'Garten', [['kalender', 'Kalender'], ['beete', 'Beete'], ['karten', 'Karten']]),
    bereich('kueche', 'Küche', [['beete', 'Beete'], ['kraeuter', 'Kräuter'], ['werkzeug', 'Werkzeug']]),
    bereich('werkstatt', 'Werkstatt', [['holz', 'Holz'], ['metall', 'Metall'], ['werkzeug', 'Werkzeug']]),
    bereich('reisen', 'Reisen', [['karten', 'Karten'], ['zuege', 'Züge'], ['faehren', 'Fähren']]),
    bereich('musik', 'Musik', [['kalender', 'Kalender'], ['instrumente', 'Instrumente'], ['lieder', 'Lieder']]),
    bereich('sammlung', 'Sammlung', [['weitere', 'Weitere'], ['muenzen', 'Münzen'], ['steine', 'Steine']]),
    bereich('wetter', 'Wetter', [['wolken', 'Wolken'], ['winde', 'Winde'], ['wetterstationen', 'Wetterstationen']]),
    bereich('bibliothek', 'Bibliothek', [['romane', 'Romane'], ['atlanten', 'Atlanten'], ['lexika', 'Lexika']]),
    bereich('sterne', 'Sterne', [['planeten', 'Planeten'], ['kometen', 'Kometen'], ['monde', 'Monde']]),
  ],
};
