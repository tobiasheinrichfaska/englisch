import { describe, expect, it } from 'vitest';
import { einladungImOffenenTab, seiteVon, zurueckAuf } from '../../../src/logic/navigation/zurueckSeite';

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

describe('an invitation link opened in the tab that already runs the app', () => {
  it('opens at the wheel and on the rejoin page', () => {
    expect(einladungImOffenenTab({ seite: null, radSeiteOffen: false })).toBe(true);
    expect(einladungImOffenenTab({ seite: 'wieder', radSeiteOffen: true })).toBe(true);
  });

  it('does not disturb an exercise page of the wheel, a running round, the Meldungen or the Netz page', () => {
    expect(einladungImOffenenTab({ seite: null, radSeiteOffen: true })).toBe(false);
    for (const seite of ['runde', 'meldungen', 'netz'] as const) {
      expect(einladungImOffenenTab({ seite, radSeiteOffen: true })).toBe(false);
    }
  });
});
