import { describe, expect, it } from 'vitest';
import { einladungsLink } from '../../../src/logic/netz/einladung';
import { einladungImOffenenTab, istEinladungsLink, seiteVon, zurueckAuf } from '../../../src/logic/navigation/zurueckSeite';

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
  const gepackt = Uint8Array.from([1, 2, 3, 250, 251, 252]);
  const link = einladungsLink('https://example.org/app/', gepackt);
  const rad = { seite: null, radSeiteOffen: false } as const;

  it('opens at the wheel and on the rejoin page', () => {
    expect(einladungImOffenenTab(link, null, rad)).toEqual(gepackt);
    expect(einladungImOffenenTab(link, null, { seite: 'wieder', radSeiteOffen: false })).toEqual(gepackt);
  });

  it('does not disturb an exercise page of the wheel, a running round, the Meldungen or the Netz page', () => {
    expect(einladungImOffenenTab(link, null, { seite: null, radSeiteOffen: true })).toBeUndefined();
    for (const seite of ['runde', 'meldungen', 'netz'] as const) {
      expect(einladungImOffenenTab(link, null, { seite, radSeiteOffen: false })).toBeUndefined();
    }
  });

  it('ignores a traversal onto a page entry (forward after a back)', () => {
    expect(einladungImOffenenTab(link, { app: 'seite' }, rad)).toBeUndefined();
  });

  it('ignores addresses without a usable invitation', () => {
    expect(einladungImOffenenTab('https://example.org/app/', null, rad)).toBeUndefined();
    expect(einladungImOffenenTab('https://example.org/app/#s=', null, rad)).toBeUndefined();
    expect(einladungImOffenenTab('https://example.org/app/#s=@@@', null, rad)).toBeUndefined();
    expect(einladungImOffenenTab('https://example.org/app/#anderes', null, rad)).toBeUndefined();
  });

  it('tells an opened link from a traversal', () => {
    expect(istEinladungsLink(link, null)).toBe(true);
    expect(istEinladungsLink(link, { app: 'seite' })).toBe(false);
    expect(istEinladungsLink('https://example.org/app/', null)).toBe(false);
  });
});
