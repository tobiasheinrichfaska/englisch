import { describe, expect, it } from 'vitest';
import { MAX_BYTES } from '../../../src/logic/ton/modem';
import { sendezustand } from '../../../src/logic/ton/sendezustand';

describe('sendezustand', () => {
  const kurz = new Uint8Array(40);
  it('plays only with an invitation that fits', () => {
    expect(sendezustand(true, kurz, false)).toBe('laeuft');
    expect(sendezustand(true, new Uint8Array(MAX_BYTES + 1), false)).toBe('zuLang');
    expect(sendezustand(false, kurz, false)).toBe('aus');
  });
  it('never says it plays without an invitation (R86-S1): it waits for one, or says nothing while one is made', () => {
    expect(sendezustand(true, undefined, true)).toBe('wartet');
    expect(sendezustand(true, undefined, false)).toBe('bereitet');
    expect(sendezustand(false, undefined, true)).toBe('aus');
  });
});
