import { describe, expect, it } from 'vitest';
import { EIMER_GROESSE, eimerNehmen, eimerNeu } from '../../../src/logic/stunde/drossel';

describe('Drossel: Eimer pro Verbindung', () => {
  it('lets a burst of EIMER_GROESSE through, drops the rest, and refills over time', () => {
    let e = eimerNeu(0);
    let ok = 0;
    for (let i = 0; i < EIMER_GROESSE + 10; i += 1) {
      const r = eimerNehmen(e, 0);
      e = r.eimer;
      if (r.erlaubt) ok += 1;
    }
    expect(ok).toBe(EIMER_GROESSE);
    expect(eimerNehmen(e, 0).erlaubt).toBe(false);
    expect(eimerNehmen(e, 100).erlaubt).toBe(true); // 100 ms = 2 tokens
  });

  it('a clock that ran backwards adds nothing and does not break the bucket', () => {
    let e = eimerNeu(10_000);
    for (let i = 0; i < EIMER_GROESSE; i += 1) e = eimerNehmen(e, 10_000).eimer;
    expect(eimerNehmen(e, 0).erlaubt).toBe(false);
  });
});

describe('Drossel: clock stepped back (audit)', () => {
  it('refills again after the clock jumped back by minutes', () => {
    let e = eimerNeu(1_000_000);
    for (let i = 0; i < EIMER_GROESSE; i += 1) e = eimerNehmen(e, 1_000_000).eimer;
    let ok = 0;
    for (let s = 0; s < 60; s += 1) {
      const r = eimerNehmen(e, 1_000_000 - 300_000 + s * 1000);
      e = r.eimer;
      if (r.erlaubt) ok += 1;
    }
    expect(ok).toBeGreaterThanOrEqual(59); // only the very first call (no time passed yet) may wait
  });
});
