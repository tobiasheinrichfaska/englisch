// The invitation as sound: the teacher's device plays it in a loop, an iPad listens with its
// microphone. Checked on synthetic samples: other sample rate, noise, echo, a start in the middle.
import { describe, expect, it } from 'vitest';
import { DATEN_JE_PAKET, MAX_BYTES, schleife, sender, empfaenger } from '../../../src/logic/ton/modem';
import { zufall } from '../../../src/logic/uebungen/runde';

const einladung = (n: number, seed: number) => {
  const r = zufall(seed);
  return Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
};

/** Feeds the samples in microphone-sized buffers until the message is complete. */
function hoeren(samples: Float32Array, rate: number, puffer = 4096) {
  const e = empfaenger(rate);
  for (let i = 0; i < samples.length; i += puffer) {
    const stand = e.nimm(samples.subarray(i, i + puffer));
    if (stand.nachricht) return { ...stand, bei: i / rate };
  }
  return { ...e.nimm(new Float32Array(0)), bei: samples.length / rate };
}

const wiederholt = (eine: Float32Array, mal: number) => {
  const alle = new Float32Array(eine.length * mal);
  for (let i = 0; i < mal; i += 1) alle.set(eine, i * eine.length);
  return alle;
};

const umgerechnet = (s: Float32Array, von: number, nach: number) =>
  Float32Array.from({ length: Math.floor((s.length * nach) / von) }, (_, i) => {
    const x = (i * von) / nach;
    const a = Math.floor(x);
    return (s[a] ?? 0) + ((s[a + 1] ?? 0) - (s[a] ?? 0)) * (x - a);
  });

/** Quieter, noisy, with one echo 17 ms later — a room, roughly. */
const raum = (s: Float32Array, rate: number, rauschen: number) => {
  const r = zufall(7);
  const echo = Math.round(0.017 * rate);
  return Float32Array.from(s, (x, i) => 0.2 * x + 0.1 * (s[i - echo] ?? 0) + rauschen * (r() * 2 - 1));
};

/**
 * A reverberant room: 500 decaying echoes (RT60 0.5 s) behind a direct sound only 10 dB stronger than all
 * of them together, plus a little noise — a device a few metres from the loudspeaker.
 */
const hall = (s: Float32Array, rate: number, seed: number) => {
  const r = zufall(seed);
  const echos = Array.from({ length: 500 }, () => {
    const t = 0.004 + r() * 0.4;
    return { versatz: Math.round(t * rate), a: (r() < 0.5 ? -1 : 1) * 10 ** ((-3 * t) / 0.5) };
  });
  const g = Math.sqrt(0.1 / echos.reduce((summe, e) => summe + e.a * e.a, 0));
  const aus = Float32Array.from(s);
  for (const { versatz, a } of echos) {
    const w = a * g;
    for (let i = versatz; i < s.length; i += 1) aus[i] = (aus[i] as number) + w * (s[i - versatz] as number);
  }
  for (let i = 0; i < aus.length; i += 1) aus[i] = 0.3 * (aus[i] as number) + 0.001 * (r() * 2 - 1);
  return aus;
};

describe('the invitation as sound', () => {
  const botschaft = einladung(87, 1);

  it('is heard back as it was sent, within one loop and a bit', () => {
    const ton = wiederholt(schleife(botschaft, 48000), 2);
    const gehoert = hoeren(ton, 48000);
    expect(gehoert.nachricht).toEqual(botschaft);
    expect(gehoert.bei).toBeLessThan(schleife(botschaft, 48000).length / 48000 + 1.2);
  });

  it('a loop is short enough to wait for', () => {
    expect(schleife(botschaft, 48000).length / 48000).toBeLessThan(6);
  });

  it('listening that starts in the middle of the loop still gets the whole message', () => {
    const ton = wiederholt(schleife(botschaft, 48000), 3).subarray(48000 * 2 + 1234);
    expect(hoeren(ton, 48000).nachricht).toEqual(botschaft);
  });

  it('another sample rate on the listening device, quiet, noisy, with an echo', () => {
    const gesendet = wiederholt(schleife(botschaft, 48000), 3);
    const ton = raum(umgerechnet(gesendet, 48000, 44100), 44100, 0.02);
    expect(hoeren(ton, 44100, 1024).nachricht).toEqual(botschaft);
  });

  it.each([1, 4, 7, 8])('regression: reverberation that draws the markers out does not spoil the packets (room %i)', (seed) => {
    const ton = hall(wiederholt(schleife(botschaft, 48000), 3), 48000, seed);
    expect(hoeren(ton, 48000).nachricht).toEqual(botschaft);
  });

  it('says how much has arrived', () => {
    const eine = schleife(botschaft, 48000);
    const stand = hoeren(eine.subarray(0, Math.floor(eine.length / 2)), 48000);
    expect(stand.nachricht).toBeUndefined();
    expect(stand.gesamt).toBe(Math.ceil(botschaft.length / DATEN_JE_PAKET));
    expect(stand.teile).toBeGreaterThan(0);
    expect(stand.teile).toBeLessThan(stand.gesamt);
  });

  it('noise or silence alone gives nothing', () => {
    const r = zufall(3);
    const rauschen = Float32Array.from({ length: 48000 * 4 }, () => 0.5 * (r() * 2 - 1));
    expect(hoeren(rauschen, 48000)).toMatchObject({ teile: 0, gesamt: 0 });
    expect(hoeren(new Float32Array(48000), 48000).nachricht).toBeUndefined();
  });

  it('a new invitation replaces the pieces of the old one, never mixes with them', () => {
    const neu = einladung(87, 2);
    const alt = schleife(botschaft, 48000);
    const beides = new Float32Array(alt.length / 2 + schleife(neu, 48000).length * 2);
    beides.set(alt.subarray(0, alt.length / 2));
    beides.set(wiederholt(schleife(neu, 48000), 2), alt.length / 2);
    expect(hoeren(beides, 48000).nachricht).toEqual(neu);
  });

  it('refuses what it cannot carry', () => {
    expect(() => sender(new Uint8Array(0))).toThrow();
    expect(() => sender(new Uint8Array(MAX_BYTES + 1))).toThrow();
    expect(() => empfaenger(8000)).toThrow();
  });
});
