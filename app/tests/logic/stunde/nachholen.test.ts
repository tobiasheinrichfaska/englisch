import { describe, expect, it } from 'vitest';
import { anAlle, endeSenden, nachholen } from '../../../src/logic/stunde/nachholen';

const kanal = (offen: { v: boolean }) => {
  const got: string[] = [];
  return {
    got,
    closed: false,
    senden(t: string) {
      if (!offen.v) return false;
      got.push(t);
      return true;
    },
    schliessen() {
      this.closed = true;
    },
  };
};

describe('Nachholen eines versäumten Stands', () => {
  it('remembers an iPad whose send was skipped and gives it the current state when it speaks', () => {
    const voll = { v: false };
    const a = kanal(voll);
    const b = kanal({ v: true });
    const kanaele = new Map([['a', a], ['b', b]]);
    const verpasst = new Set<string>();
    anAlle(kanaele, 'stand1', verpasst);
    anAlle(kanaele, 'stand2', verpasst);
    expect([...verpasst]).toEqual(['a']);
    expect(b.got).toEqual(['stand1', 'stand2']);
    voll.v = true;
    nachholen(a, 'a', verpasst, () => 'stand3');
    expect(a.got).toEqual(['stand3']); // only the current one, not the missed ones
    expect(verpasst.size).toBe(0);
    nachholen(a, 'a', verpasst, () => 'stand4');
    expect(a.got).toEqual(['stand3']);
  });

  it('keeps remembering while the channel still refuses, and forgets once a later broadcast arrives', () => {
    const o = { v: false };
    const a = kanal(o);
    const verpasst = new Set<string>();
    anAlle(new Map([['a', a]]), 's1', verpasst);
    nachholen(a, 'a', verpasst, () => 's1');
    expect(verpasst.has('a')).toBe(true);
    o.v = true;
    anAlle(new Map([['a', a]]), 's2', verpasst);
    expect(verpasst.has('a')).toBe(false);
  });

  it('closes the channel of an iPad that could not take „ende“', () => {
    const voll = kanal({ v: false });
    const gut = kanal({ v: true });
    endeSenden([voll, gut], 'ende');
    expect(voll.closed).toBe(true);
    expect(gut.closed).toBe(false);
    expect(gut.got).toEqual(['ende']);
  });
});
