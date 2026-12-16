import { describe, expect, it } from 'vitest';
import { MAX_PROBEN, MAX_RUNDE_MS, MAX_WARTEN_MS, ortszeit, probeDazu, versatz, wartezeit, type Probe } from '../../../src/logic/stunde/uhr';
import { verbindungLesen, verbindungText, type Verbindungsnachricht } from '../../../src/logic/stunde/verbindung';

describe('Für alle: die Uhr des iPads gegen die des Lehrergeräts', () => {
  it('nimmt die Probe mit der kürzesten Runde – die Antwort liegt in deren Mitte', () => {
    // The host's clock runs 500 ms ahead; the slow sample (300 ms) would say 400 or 600 depending on the way.
    const proben: Probe[] = [
      { gesendet: 1000, gastgeber: 1700, zurueck: 1300 },
      { gesendet: 2000, gastgeber: 2520, zurueck: 2040 },
      { gesendet: 3000, gastgeber: 3640, zurueck: 3200 },
    ];
    expect(versatz(proben)).toBe(500);
    expect(versatz([])).toBeUndefined();
    expect(ortszeit(10_000, 500)).toBe(9_500);
    expect(ortszeit(10_000, undefined)).toBe(10_000); // no sample yet: the clocks count as equal
  });

  it('wartezeit: begrenzt auf MAX_WARTEN_MS, nie ein Timer über 2^31 oder NaN (Audit 5)', () => {
    expect(wartezeit(1800, undefined, 1000)).toBe(800);
    expect(wartezeit(900, undefined, 1000)).toBe(0);
    expect(wartezeit(1000 + 2 ** 31 + 5, undefined, 1000)).toBe(MAX_WARTEN_MS);
    expect(wartezeit(Number.MAX_SAFE_INTEGER, 0, 0)).toBe(MAX_WARTEN_MS);
    expect(wartezeit(1000, Number.POSITIVE_INFINITY, 0)).toBe(0);
    expect(wartezeit(Number.NaN, undefined, 0)).toBe(0);
    expect(wartezeit(5000, -1e9, 0)).toBe(MAX_WARTEN_MS);
  });

  it('behält die letzten MAX_PROBEN; eine rückwärts laufende oder zu lange Runde zählt nicht', () => {
    let proben: readonly Probe[] = [];
    for (let i = 0; i < MAX_PROBEN + 3; i += 1) proben = probeDazu(proben, { gesendet: i * 100, gastgeber: i * 100, zurueck: i * 100 + 10 });
    expect(proben).toHaveLength(MAX_PROBEN);
    expect(proben[0]?.gesendet).toBe(300);
    expect(probeDazu(proben, { gesendet: 50, gastgeber: 0, zurueck: 40 })).toBe(proben);
    expect(probeDazu(proben, { gesendet: 0, gastgeber: 0, zurueck: MAX_RUNDE_MS + 1 })).toBe(proben);
    expect(probeDazu(proben, { gesendet: Number.NaN, gastgeber: 0, zurueck: 1 })).toBe(proben);
  });

  it('liest „uhr“, „zeit“, „spielen“ und „meldung“ streng', () => {
    const gut: Verbindungsnachricht[] = [
      { t: 'uhr', a: 1_700_000_000_000 },
      { t: 'zeit', a: 1, b: 2 },
      { t: 'spielen', text: 'Five minus three is two', um: 1_700_000_000_800 },
      { t: 'meldung', text: 'five', datei: `${'a'.repeat(40)}.mp3`, wo: 'Rechnen › Minus · Level 2' },
      { t: 'meldung', text: 'five', datei: '', wo: '' },
    ];
    for (const n of gut) expect(verbindungLesen(verbindungText(n))).toEqual(n);
    for (const falsch of [
      { t: 'uhr', a: -1 },
      { t: 'uhr', a: 1.5 },
      { t: 'uhr', a: 1, b: 2 },
      { t: 'zeit', a: 1 },
      { t: 'spielen', text: '', um: 1 },
      { t: 'spielen', text: 'x'.repeat(301), um: 1 },
      { t: 'spielen', text: 'fi\u0007ve', um: 1 },
      { t: 'spielen', text: 'five' },
      { t: 'meldung', text: 'five', datei: '../x.mp3', wo: '' },
      { t: 'meldung', text: 'five', datei: '', wo: 'x'.repeat(121) },
      { t: 'meldung', text: 'five', datei: '', wo: '', von: 'iPad 9' }, // the host names the device, never the iPad
    ]) {
      expect(verbindungLesen(JSON.stringify(falsch))).toBeUndefined();
    }
  });
});
