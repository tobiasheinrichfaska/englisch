import { describe, expect, it } from 'vitest';
import { FRIST_MS, fokusEntscheid, type FokusLage } from '../../../src/logic/fokus/rettung';

const lage = (teil: Partial<FokusLage>): FokusLage => ({
  vergangenMs: 40,
  aufSeite: false,
  aufKnopf: true,
  knopfVerbunden: true,
  knopfGesperrt: false,
  ...teil,
});

describe('fokusEntscheid', () => {
  it('rescues when the focus fell to the page after the press', () => {
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, knopfVerbunden: false }))).toBe('retten');
  });

  it('rescues when the pressed button is still focused but gone or disabled', () => {
    expect(fokusEntscheid(lage({ knopfVerbunden: false }))).toBe('retten');
    expect(fokusEntscheid(lage({ knopfGesperrt: true }))).toBe('retten');
  });

  it('waits while the pressed button is still focused and usable', () => {
    expect(fokusEntscheid(lage({}))).toBe('warten');
  });

  it('leaves the focus alone when the page moved it to another element', () => {
    expect(fokusEntscheid(lage({ aufKnopf: false }))).toBe('fertig');
  });

  it('does not touch the focus later than the frist (an update from another device)', () => {
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, vergangenMs: FRIST_MS + 1 }))).toBe('fertig');
    expect(fokusEntscheid(lage({ aufSeite: true, aufKnopf: false, vergangenMs: FRIST_MS }))).toBe('retten');
  });
});
