import { afterEach, describe, expect, it, vi } from 'vitest';
import { rollArt, rollWeg, type RollLage } from '../../../src/logic/stunde/rollen';
import { schrittDurchMeinenTipp, tippMerken, tippVergessen } from '../../../src/ui/stunde/fussTipp';

const lage = (neu: Partial<RollLage>): RollLage => ({ gastgeber: true, eigen: false, gespraech: false, kopfSichtbar: false, arbeitet: false, ...neu });

describe('where the page goes when a card of a shared round turns', () => {
  it('an iPad: the start of the card, the newest line of a conversation — whoever turned it', () => {
    for (const eigen of [true, false]) {
      expect(rollArt(lage({ gastgeber: false, eigen, arbeitet: true }))).toBe('oben');
      expect(rollArt(lage({ gastgeber: false, eigen, gespraech: true, kopfSichtbar: true }))).toBe('zug');
    }
  });

  it('the teacher’s own step or tab: the same, also from „Weitere Aufgabe“ or the order list', () => {
    expect(rollArt(lage({ eigen: true, arbeitet: true, kopfSichtbar: true }))).toBe('oben');
    expect(rollArt(lage({ eigen: true, arbeitet: true, gespraech: true }))).toBe('zug');
  });

  it('a step of an iPad keeps what the teacher works on in place (regression: the page jumped to the top)', () => {
    expect(rollArt(lage({ arbeitet: true }))).toBe('halten');
    expect(rollArt(lage({ arbeitet: true, gespraech: true, kopfSichtbar: true }))).toBe('halten');
  });

  it('a step of an iPad shows the new card to a teacher who only watches', () => {
    expect(rollArt(lage({}))).toBe('oben');
    expect(rollArt(lage({ gespraech: true }))).toBe('zug');
    expect(rollArt(lage({ kopfSichtbar: true, arbeitet: true }))).toBe('bleiben'); // the card starts in view already
  });
});

describe('how far a part is scrolled into view', () => {
  const sicht = { oben: 0, unten: 500 };
  it.each([
    ['in view', { oben: 100, unten: 400 }, 0],
    ['below: its end reaches the bar', { oben: 300, unten: 620 }, 120],
    ['above: back to its start', { oben: -80, unten: 200 }, -80],
    ['too tall: its start', { oben: 90, unten: 700 }, 90],
  ])('%s', (_, teil, weg) => expect(rollWeg(teil, sicht)).toBe(weg));
});

describe('the teacher’s own step', () => {
  afterEach(() => {
    tippVergessen();
    vi.useRealTimers();
  });
  it('is „Weiter ▶“ or „◀ Zurück“ on the card that turned, not an iPad’s next one a moment later', () => {
    expect(schrittDurchMeinenTipp(3)).toBe(false);
    for (const knopf of ['weiter', 'zurueck'] as const) {
      tippMerken(knopf, { karte: 3, vorgelesen: false, leser: 'k1' });
      expect(schrittDurchMeinenTipp(3)).toBe(true);
      expect(schrittDurchMeinenTipp(4)).toBe(false);
    }
    tippMerken('vorgelesen', { karte: 3, vorgelesen: false, leser: 'k1' });
    expect(schrittDurchMeinenTipp(3)).toBe(false);
  });
  it('is over after a while', () => {
    vi.useFakeTimers();
    tippMerken('weiter', { karte: 3, vorgelesen: false, leser: 'k1' });
    vi.advanceTimersByTime(8001);
    expect(schrittDurchMeinenTipp(3)).toBe(false);
  });
});
