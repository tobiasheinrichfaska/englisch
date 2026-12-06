import { describe, expect, it } from 'vitest';
import { seiteVon, zurueckAuf } from '../../../src/logic/navigation/zurueckSeite';

const keine = { inRunde: false, meldungen: false, netz: false, wieder: false };

describe('system back on the full pages', () => {
  it('the wheel is no full page', () => {
    expect(seiteVon(keine)).toBeNull();
  });

  it('names the page App shows first', () => {
    expect(seiteVon({ ...keine, netz: true })).toBe('netz');
    expect(seiteVon({ ...keine, netz: true, meldungen: true })).toBe('meldungen');
    expect(seiteVon({ ...keine, netz: true, inRunde: true })).toBe('runde');
    expect(seiteVon({ ...keine, wieder: true })).toBe('wieder');
  });

  it('the pages with a „Zurück“ close, a running round and the rejoin page stay', () => {
    expect(zurueckAuf('netz')).toBe('schliessen');
    expect(zurueckAuf('meldungen')).toBe('schliessen');
    expect(zurueckAuf('runde')).toBe('bleiben');
    expect(zurueckAuf('wieder')).toBe('bleiben');
  });
});
