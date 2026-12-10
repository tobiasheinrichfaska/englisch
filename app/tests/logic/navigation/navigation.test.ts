// Wheel geometry, the coupled Reibräder and their gear train; the tree they are tested on is a
// fixture (beispielBaum.ts).
import { describe, expect, it } from 'vitest';
import type { SeitenId } from '../../../src/logic/navigation/baum';
import { BAUM } from './beispielBaum';
import {
  abwurf,
  entfalten,
  feldBreite,
  feldKeil,
  keilPfad,
  radWinkel,
  sanft,
  schwung,
  winkelDiff,
  zahnradPfad,
  type Keil,
} from '../../../src/logic/navigation/rad';
import {
  ZAHNZAHLEN,
  drehungen,
  hintergrundradAn,
  kopfkreis,
  uebersetzung,
  verhaeltnis,
  zahnradzug,
  type Getrieberad,
} from '../../../src/logic/navigation/getriebe';
import {
  OBEN,
  einrastenGruppe,
  einrastenSeite,
  gliederung,
  gruppeUnter,
  gruppenKeil,
  gruppenMitte,
  reibmasse,
  oberKnopf,
  schriftFuerStrahl,
  seiteBei,
  seiteUnter,
  seitenBreite,
  seitenKeil,
  strahlSchrift,
  tFuerDrehung,
  zuGruppe,
  nachbar,
  wischen,
  wischErlaubt,
  type Lage,
} from '../../../src/logic/navigation/ring';

describe('Radgeometrie', () => {
  const nah = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

  it('angles: 0 at the top, clockwise', () => {
    nah(radWinkel(0, -10, 0, 0), 0);
    nah(radWinkel(10, 0, 0, 0), Math.PI / 2);
    nah(radWinkel(-10, 0, 0, 0), -Math.PI / 2);
    nah(Math.abs(radWinkel(0, 10, 0, 0)), Math.PI);
  });

  it('shortest turn across the top', () => {
    nah(winkelDiff(0.1, -0.1), -0.2);
    nah(winkelDiff(3, -3), 2 * Math.PI - 6);
    nah(winkelDiff(0, 7 * Math.PI), Math.PI);
  });

  it('a flick runs on and stops', () => {
    let lauf = { dreh: 0, v: 0.01 };
    let schritte = 0;
    while (lauf.v !== 0 && schritte < 1000) {
      lauf = schwung(lauf.dreh, lauf.v, 16);
      schritte += 1;
    }
    expect(lauf.v).toBe(0);
    expect(lauf.dreh).toBeGreaterThan(2);
    expect(lauf.dreh).toBeLessThan(0.01 / 0.004);
    expect(schwung(1, 0, 16)).toEqual({ dreh: 1, v: 0 });
  });

  it('morph: the fields unfold out of the field opened, side by side, into the wheel', () => {
    const quelle = feldKeil(5, 0.3, 8);
    const start = entfalten(quelle, 3, 0, 0);
    // p = 0: three equal pieces that fill the source field exactly.
    nah(start[0]?.mitte ?? 0, quelle.mitte - quelle.breite / 3);
    nah(start[2]?.mitte ?? 0, quelle.mitte + quelle.breite / 3);
    nah(
      start.reduce((s, k) => s + k.breite, 0),
      quelle.breite,
    );
    // p = 1: the wheel turned by `dreh`.
    entfalten(quelle, 3, 0.2, 1).forEach((k, j) => {
      nah(winkelDiff(k.mitte, feldKeil(j, 0.2, 3).mitte), 0);
      nah(k.breite, feldBreite(3));
    });
    // In between they touch and keep their order.
    const mitten = entfalten(quelle, 4, 0, 0.5);
    for (let j = 1; j < 4; j += 1) {
      const a = mitten[j - 1] as Keil;
      const b = mitten[j] as Keil;
      nah(b.mitte - a.mitte, (a.breite + b.breite) / 2);
    }
    // A page opening: one field growing over the whole ring around its own centre.
    const voll = entfalten(quelle, 1, quelle.mitte, 1)[0] as Keil;
    nah(winkelDiff(voll.mitte, quelle.mitte), 0);
    nah(voll.breite, 2 * Math.PI);
    expect(sanft(0)).toBe(0);
    expect(sanft(1)).toBe(1);
    expect(sanft(0.5)).toBe(0.5);
    expect(sanft(2)).toBe(1);
  });

  it('a field path never draws an arc of half a turn or more (regression: curves flipping)', () => {
    const boegen = (pfad: string) => pfad.match(/A[^A-Z]+/g) ?? [];
    for (const breite of [0.3, Math.PI / 2, Math.PI, Math.PI + 1e-12, 4, 2 * Math.PI]) {
      const pfad = keilPfad({ mitte: 1.1, breite }, 96, 36);
      // every arc: small-arc flag 0, at most a quarter turn
      for (const bogen of boegen(pfad)) expect(bogen).toMatch(/^A\d+ \d+ 0 0 [01] /);
      const stuecke = Math.ceil(breite / (Math.PI / 2) - 1e-9);
      expect(boegen(pfad)).toHaveLength(2 * stuecke);
    }
    // A half circle (wheel with two fields) is drawn as two quarter arcs per side.
    expect(boegen(keilPfad({ mitte: 0, breite: Math.PI }, 96, 36))).toHaveLength(4);
    expect(keilPfad({ mitte: 0, breite: 0 }, 96, 36)).toBe('');
    // Ends where it should: outer start at the left edge of the field.
    expect(
      keilPfad({ mitte: 0, breite: Math.PI / 2 }, 100, 40).startsWith('M-70.711 -70.711'),
    ).toBe(true);
  });

  it('letting go after a rest throws nothing (regression: the wheel ran on)', () => {
    // A quarter turn in 480 ms, the last sample at 480 ms.
    const proben = Array.from({ length: 13 }, (_, i) => ({ t: i * 40, dreh: (i / 12) * 1.5708 }));
    const imZug = proben.filter((p) => p.t >= 400);
    expect(abwurf(imZug, 490)).toBeGreaterThan(0.003);
    // The finger rested 150 ms, then let go: no speed.
    expect(abwurf(imZug, 630)).toBe(0);
    // The old way (moves counted whenever they were) would have thrown it on.
    expect(abwurf(imZug, 630, Infinity)).toBeGreaterThan(0.003);
    expect(abwurf([], 10)).toBe(0);
    expect(abwurf([{ t: 5, dreh: 1 }], 10)).toBe(0);
  });
});


describe('Reibräder', () => {
  const gl = gliederung(BAUM);
  const nah = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

  it('the level as areas and their pages in a row', () => {
    expect(gl.gruppen.map((g) => [g.knoten.name, g.start, g.anzahl])).toEqual([
      ['Garten', 0, 3],
      ['Küche', 3, 3],
      ['Werkstatt', 6, 3],
      ['Reisen', 9, 3],
      ['Musik', 12, 3],
      ['Sammlung', 15, 3],
      ['Wetter', 18, 3],
      ['Bibliothek', 21, 3],
      ['Sterne', 24, 3],
    ]);
    expect(gl.seiten).toHaveLength(27);
    expect(gl.seiten[25]?.knoten.name).toBe('Kometen');
    expect(gl.seiten[25]?.gruppe).toBe(8);
    // A field without pages is a page of its own.
    const flach = gliederung({
      id: 'x',
      name: 'X',
      kinder: [{ id: 'a', name: 'A', seite: 'kometen' }],
    });
    expect(flach.gruppen[0]?.anzahl).toBe(1);
    expect(flach.seiten[0]?.knoten.id).toBe('a');
  });

  it('areas need not have three pages: an area below is as wide as its pages above', () => {
    // one area may have only 2 pages, another 4
    const seite = (id: string) => ({ id, name: id, seite: 'kometen' as SeitenId });
    const ungleich = gliederung({
      id: 'start',
      name: 'Start',
      kinder: [
        { id: 'a', name: 'A', kinder: [seite('a1'), seite('a2')] },
        { id: 'b', name: 'B', kinder: [seite('b1'), seite('b2'), seite('b3'), seite('b4')] },
        { id: 'c', name: 'C', kinder: [seite('c1'), seite('c2'), seite('c3')] },
      ],
    });
    const w = seitenBreite(ungleich);
    nah(w, (2 * Math.PI) / 9);
    expect(ungleich.gruppen.map((g) => [g.start, g.anzahl])).toEqual([
      [0, 2],
      [2, 4],
      [6, 3],
    ]);
    // each area below spans exactly the angle of its pages above
    ungleich.gruppen.forEach((g, i) => {
      const bereich = gruppenKeil(ungleich, i, 0);
      nah(bereich.breite, g.anzahl * w);
      const erste = seitenKeil(ungleich, g.start, 0);
      const letzte = seitenKeil(ungleich, g.start + g.anzahl - 1, 0);
      nah(erste.mitte - w / 2, bereich.mitte - bereich.breite / 2);
      nah(letzte.mitte + w / 2, bereich.mitte + bereich.breite / 2);
    });
    // settling on the areas still finds each middle (B: between its second and third page)
    expect(zuGruppe(ungleich, 1, 0)).toBe(3.5);
    expect(einrastenGruppe(ungleich, 3.2)).toBe(3.5);
  });

  it('an area covers exactly its pages, at the pointer when t is its middle', () => {
    const t = 4; // Küche's middle
    const bereich = gruppenKeil(gl, 1, t);
    nah(bereich.mitte, 0);
    const seiten = [3, 4, 5].map((k) => seitenKeil(gl, k, t));
    nah(seiten[0]?.mitte ?? 0, -seitenBreite(gl));
    nah((seiten[0]?.mitte ?? 0) - seitenBreite(gl) / 2, bereich.mitte - bereich.breite / 2);
    nah((seiten[2]?.mitte ?? 0) + seitenBreite(gl) / 2, bereich.mitte + bereich.breite / 2);
    expect(seiteBei(gl, 4.4)).toBe(4);
    expect(seiteBei(gl, -0.6)).toBe(26);
  });

  it('what lies under an angle, on a wheel at the top and on the page wheel (Reibräder)', () => {
    const w = seitenBreite(gl);
    expect(seiteUnter(gl, 0, 7)).toBe(7);
    expect(seiteUnter(gl, w * 1.2, 7)).toBe(8);
    expect(gruppeUnter(gl, -w * 2, 7)).toBe(1);
    // The page wheel: contact at its bottom (π), counting the other way round.
    const oben: Lage = { versatz: Math.PI, richtung: -1 };
    expect(seiteUnter(gl, Math.PI, 7, oben)).toBe(7);
    expect(seiteUnter(gl, Math.PI + w, 7, oben)).toBe(6);
    nah(seitenKeil(gl, 6, 7, oben).mitte, Math.PI + w);
  });

  it('friction: turning the area wheel turns the page wheel the other way, same angle', () => {
    const oben: Lage = { versatz: Math.PI, richtung: -1 };
    const dt = tFuerDrehung(gl, 0.3, OBEN);
    // the finger turns the lower wheel clockwise by 0.3: its areas follow …
    nah(gruppenKeil(gl, 2, 6 + dt).mitte - gruppenKeil(gl, 2, 6).mitte, 0.3);
    // … and the page wheel turns by the same angle the other way
    nah(seitenKeil(gl, 7, 6 + dt, oben).mitte - seitenKeil(gl, 7, 6, oben).mitte, -0.3);
    // turning the page wheel directly moves its pages with the finger
    const direkt = tFuerDrehung(gl, 0.2, oben);
    nah(seitenKeil(gl, 7, 6 + direkt, oben).mitte - seitenKeil(gl, 7, 6, oben).mitte, 0.2);
  });

  it('settles on an area middle (area wheel) or a page (page wheel), the shorter way', () => {
    expect(einrastenGruppe(gl, 5.2)).toBe(4);
    expect(einrastenGruppe(gl, 5.6)).toBe(7);
    expect(einrastenGruppe(gl, -1.4)).toBe(-2); // Sterne (25) the short way round
    expect(einrastenSeite(5.6)).toBe(6);
    expect(zuGruppe(gl, 8, 1)).toBe(-2);
    expect(zuGruppe(gl, 1, 1)).toBe(4);
    expect(gruppenMitte(gl, 8)).toBe(25);
  });

  it('Reibräder: the area wheel stands whole on the screen, touching the page wheel', () => {
    for (const [b, h] of [
      [390, 792],
      [360, 640],
      [820, 1100],
    ] as const) {
      const m = reibmasse(b, h);
      expect(m.rUnten).toBeLessThan(m.rOben);
      // whole: inside the width and the height
      expect(2 * m.rUnten).toBeLessThanOrEqual(b);
      expect(m.untenY + m.rUnten).toBeLessThanOrEqual(h);
      expect(m.untenY - m.rUnten).toBeGreaterThan(0);
      // the wheels touch: the page wheel's bottom and the area wheel's top are the contact
      expect(m.obenY + m.rOben).toBeCloseTo(m.kontakt, 9);
      expect(m.untenY - m.rUnten).toBeCloseTo(m.kontakt, 9);
      expect(m.rOben).toBeLessThanOrEqual(b * 0.92);
    }
  });

  it('upper hub button: whole on the screen at every size, unchanged on tablets', () => {
    for (let h = 200; h <= 1200; h += 10) {
      for (const b of [320, 568, 667, 844, 1024, 1366]) {
        const m = reibmasse(b, h);
        const k = oberKnopf(m.rOben, m.obenY);
        expect(k.y - k.r, `${b}x${h} top`).toBeGreaterThanOrEqual(0);
        expect(k.y + k.r, `${b}x${h} bottom`).toBeLessThanOrEqual(h);
      }
    }
    // the normal tablet sizes keep their place
    const a = reibmasse(820, 1180);
    expect(oberKnopf(a.rOben, a.obenY).y).toBeCloseTo(64, 9);
    const q = reibmasse(1024, 480);
    expect(oberKnopf(q.rOben, q.obenY).y).toBeCloseTo(45.712, 9);
  });

  it('a gear: every tooth four corners, root and tip radius, one tooth at the top', () => {
    const pfad = zahnradPfad(12, 30, 38);
    expect(pfad.match(/[ML]/g)).toHaveLength(48);
    expect(pfad.endsWith('Z')).toBe(true);
    const punkte = [...pfad.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) =>
      Math.hypot(Number(m[1]), Number(m[2])),
    );
    for (const r of punkte) expect([30, 38].some((x) => Math.abs(r - x) < 0.01)).toBe(true);
    // the tip of the first tooth straddles the top (x of its two tip corners opposite)
    const [, spitzeLinks, spitzeRechts] = [...pfad.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(
      (m) => Number(m[1]),
    );
    expect(spitzeLinks).toBeCloseTo(-(spitzeRechts ?? 0), 3);
  });

  it('gear train: the ratio is right — same angle, the other way', () => {
    expect(uebersetzung()).toBeCloseTo(-1, 12);
    // the hub gears differ in size
    expect(ZAHNZAHLEN.unten).not.toBe(ZAHNZAHLEN.oben);
    const zug = zahnradzug({ x: 195, y: 616 }, { x: 195, y: 91 });
    const name = (n: string) => zug.raeder.findIndex((r) => r.name === n);
    for (const eingang of [0, 0.3, -1.7, 5]) {
      const d = drehungen(zug, eingang);
      const d0 = drehungen(zug, 0);
      // the upper hub gear turns by exactly the lower one's angle, the other way
      nah((d[name('oben')] ?? 0) - (d0[name('oben')] ?? 0), -eingang);
      // the compound gear's two wheels turn together
      expect(d[name('verbundKlein')]).toBe(d[name('verbundGross')]);
    }
  });

  it('gear train: each gear turns by its ratio to the lower hub gear (turning one turns all)', () => {
    const zug = zahnradzug({ x: 195, y: 616 }, { x: 195, y: 91 });
    const d0 = drehungen(zug, 0);
    const d1 = drehungen(zug, 0.5);
    zug.raeder.forEach((rad, i) => {
      nah((d1[i] ?? 0) - (d0[i] ?? 0), 0.5 * verhaeltnis(rad.name));
    });
    expect(verhaeltnis('oben')).toBeCloseTo(uebersetzung(), 12);
    expect(verhaeltnis('verbundKlein')).toBe(-0.5);
  });

  it('gear train: the gear behind under a point, the one drawn last on top', () => {
    const zug = zahnradzug({ x: 195, y: 616 }, { x: 195, y: 91 });
    const rad = (n: string) => zug.raeder.find((r) => r.name === n) as Getrieberad;
    const zw = rad('zwischen');
    expect(hintergrundradAn(zug, zw.x, zw.y)?.name).toBe('zwischen');
    // on the compound axle the small gear lies in front of the big one
    const vk = rad('verbundKlein');
    expect(hintergrundradAn(zug, vk.x, vk.y)?.name).toBe('verbundKlein');
    const aussen = kopfkreis(rad('verbundGross'), zug.modul) - 1;
    expect(hintergrundradAn(zug, vk.x + aussen, vk.y)?.name).toBe('verbundGross');
    // the hub gears are no background gears (behind the lower hub lies the big compound gear)
    expect(hintergrundradAn(zug, 195, 616)?.name).toBe('verbundGross');
    expect(hintergrundradAn(zug, -5000, -5000)).toBeUndefined();
  });

  it('gear train: meshing gears stand pitch radius + pitch radius apart, the chain closes', () => {
    const unten = { x: 195, y: 616 };
    const oben = { x: 195, y: 91 };
    const zug = zahnradzug(unten, oben);
    const r = (n: string) => zug.raeder.find((x) => x.name === n) as Getrieberad;
    const abstand = (a: Getrieberad, b: Getrieberad) => Math.hypot(a.x - b.x, a.y - b.y);
    const paare = [
      ['unten', 'verbundKlein'],
      ['verbundGross', 'zwischen'],
      ['zwischen', 'oben'],
    ] as const;
    for (const [a, b] of paare) {
      expect(abstand(r(a), r(b))).toBeCloseTo(r(a).teilkreis + r(b).teilkreis, 6);
    }
    expect([r('unten').x, r('unten').y]).toEqual([195, 616]);
    expect([r('oben').x, r('oben').y]).toEqual([195, 91]);
    // one tooth size for all: pitch radius / teeth is the same
    for (const rad of zug.raeder) expect(rad.teilkreis / rad.zaehne).toBeCloseTo(zug.modul / 2, 9);
    // zigzag: compound gear to the right of the way, idler to the left
    expect(r('verbundKlein').x).toBeGreaterThan(195);
    expect(r('zwischen').x).toBeLessThan(r('verbundKlein').x);
  });

  it('gear train: where two gears meet, a tooth of one stands in a gap of the other', () => {
    const zug = zahnradzug({ x: 195, y: 616 }, { x: 195, y: 91 });
    const i = (n: string) => zug.raeder.findIndex((x) => x.name === n);
    for (const eingang of [0, 0.41, 2.2]) {
      const d = drehungen(zug, eingang);
      for (const [a, b] of [
        ['unten', 'verbundKlein'],
        ['verbundGross', 'zwischen'],
        ['zwischen', 'oben'],
      ] as const) {
        const ra = zug.raeder[i(a)] as Getrieberad;
        const rb = zug.raeder[i(b)] as Getrieberad;
        const richtung = Math.atan2(rb.x - ra.x, ra.y - rb.y);
        const teilung = (2 * Math.PI * ra.teilkreis) / ra.zaehne;
        const sa = ra.teilkreis * (richtung - (d[i(a)] ?? 0));
        const sb = rb.teilkreis * (richtung + Math.PI - (d[i(b)] ?? 0));
        const rest = ((((sa + sb - teilung / 2) % teilung) + teilung) % teilung) / teilung;
        expect(Math.min(rest, 1 - rest)).toBeLessThan(1e-6);
      }
    }
  });

  it('names along a ray read outward, never on their head', () => {
    expect(strahlSchrift(0)).toBe(-90); // top: reads upward
    expect(strahlSchrift(Math.PI / 2)).toBe(0); // right: reads to the right
    expect(strahlSchrift(Math.PI)).toBe(90); // bottom: reads downward
    expect(strahlSchrift(-0.2)).toBeCloseTo(-101.46, 1); // just left of the top: still upward
    // lower left: turned round to read inward
    expect(strahlSchrift((5 * Math.PI) / 4 + 0.1)).toBeCloseTo(-39.27, 1);
    for (let a = 0; a < 2 * Math.PI; a += 0.05) {
      expect(Math.abs(strahlSchrift(a))).toBeLessThanOrEqual(135);
    }
    expect(schriftFuerStrahl('Wetterstationen', 150) * 0.58 * 15).toBeLessThanOrEqual(138);
    expect(schriftFuerStrahl('QR', 150)).toBe(16);
  });
});

describe('swiping between the pages of an area', () => {
  it('a swipe counts only on an unzoomed page', () => {
    expect(wischErlaubt(undefined)).toBe(true);
    expect(wischErlaubt(1)).toBe(true);
    expect(wischErlaubt(1.01)).toBe(true);
    expect(wischErlaubt(1.02)).toBe(false);
    expect(wischErlaubt(2.5)).toBe(false);
  });
  it('a quick sideways swipe goes on; short, slow or up/down ones do not', () => {
    expect(wischen(-120, 10, 250)).toBe(1);
    expect(wischen(120, -20, 250)).toBe(-1);
    expect(wischen(-40, 0, 200)).toBe(0);
    expect(wischen(-120, 0, 900)).toBe(0);
    expect(wischen(-100, 70, 200)).toBe(0);
  });

  it('the page beside in the same area, none past its ends', () => {
    const werkstatt = BAUM.kinder?.find((k) => k.id === 'werkstatt');
    if (!werkstatt?.kinder) throw new Error('kein Bereich Werkstatt');
    const [holz, metall, werkzeug] = werkstatt.kinder;
    if (!holz || !metall || !werkzeug) throw new Error('Werkstatt hat nicht drei Seiten');
    expect(werkzeug.name).toBe('Werkzeug');
    expect(nachbar(werkstatt, metall, 1)).toBe(werkzeug);
    expect(nachbar(werkstatt, metall, -1)).toBe(holz);
    expect(nachbar(werkstatt, werkzeug, 1)).toBeUndefined();
    expect(nachbar(werkstatt, holz, -1)).toBeUndefined();
  });
});
