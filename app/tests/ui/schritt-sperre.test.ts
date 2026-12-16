import { afterEach, describe, expect, it, vi } from 'vitest';
import { schrittVersuch, type Stempel } from '../../src/logic/navigation/entprellen';
import { schrittZeit } from '../../src/ui/uebungen/entprellen';

// The step guard of the rounds stamps with `schrittZeit()`: the time of the tap being handled (window.event), so a
// second tap that waited behind a slowly drawn step is still seen as part of the double tap.
describe('schrittZeit (clock of the step guard)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const zu = (handler: number, tipp: number | undefined) => {
    vi.stubGlobal('performance', { now: () => handler });
    vi.stubGlobal('window', { event: tipp === undefined ? undefined : { timeStamp: tipp } });
  };
  it('uses the time of the event, not of its handler', () => {
    zu(1800, 1001);
    expect(schrittZeit()).toBe(1001);
  });
  it('outside an event it is now', () => {
    zu(1800, undefined);
    expect(schrittZeit()).toBe(1800);
  });
  it('a double tap whose second tap is handled 800 ms later (slow step) is refused', () => {
    const stempel: Stempel = { letzte: null };
    zu(1010, 1000);
    expect(schrittVersuch(stempel, true, schrittZeit())).toBe(true);
    zu(1810, 1001);
    expect(schrittVersuch(stempel, true, schrittZeit())).toBe(false);
  });
});
