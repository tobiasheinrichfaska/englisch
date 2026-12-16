import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import { einmaligesVerbraucht } from '../../src/logic/navigation/zurueckSeite';
import { platzCode } from '../../src/logic/netz/identitaet';
import { datenLesen } from '../../src/logic/uebungen/typen';
import { NetzSeite } from '../../src/ui/netz/NetzSeite';
import { Kontext, type StundeApi } from '../../src/ui/stunde/stunde';
import { WiederKontext, type WiederApi } from '../../src/ui/stunde/wiederaufnahme';

// A live region mounted with a text shows it only after a moment (Ansage.tsx), which the server renderer never
// reaches: here it shows its text at once, so the page's messages can be read.
vi.mock('../../src/ui/Ansage', async (original) => ({
  ...(await original<typeof import('../../src/ui/Ansage')>()),
  Ansage: ({ children }: { children?: ReactNode }) => createElement('p', { role: 'status' }, children),
}));

const ANGEBOT = {
  ufrag: 'Hu7c',
  pwd: '3tH9mKqLz8VbN2xC5yR1wA0e',
  fingerabdruck: Uint8Array.from({ length: 32 }, (_, i) => i),
  setup: 'actpass',
  kandidaten: [{ adresse: { art: 'ipv4', bytes: Uint8Array.of(192, 168, 178, 23) }, port: 61234 }],
} as never;
/** The invitation of a camera app link (any bytes that are no rejoin code). */
const EINLADUNG = Uint8Array.from([1, 2, 3, 4]);
/** A rejoin code („iPad 1 wieder aufnehmen“) of a camera app link. */
const PLATZ = platzCode({ ufrag: 'Ab3dEf7h', pwd: 'Q1w2E3r4T5y6U7i8O9p0AsDf' }, ANGEBOT);
/** After `ende` (or `entfernt`): no session, no stored place, the connection kept as `getrennt`. */
const getrennt = [{ id: 'gastgeber', name: 'Lehrergerät', weg: 'direkt im WLAN', getrennt: true, log: [] }];

type Netz = { readonly eingeladen?: Uint8Array; readonly ausUebung?: true; readonly scannen?: true };

/** The Netz page as it mounts anew after the lesson ended under a task, with what App kept in `netz`. */
function nachDemEnde(netz: Netz | null, meldung: string, mitCode: () => Promise<void>, meldungFrisch = true): string {
  const api = {
    sitzung: null,
    verbunden: getrennt,
    meldung,
    meldungNr: 1,
    meldungFrisch,
    ausweis: undefined,
    naechste: 1,
    ansicht: undefined,
    beendenGesperrt: false,
    stundeBeenden() {},
  } as unknown as StundeApi;
  const wieder = { codes: new Map(), verbindet: false, kannVersuchen: false, hinweis: undefined, bereitstellen() {}, versuchen() {}, mitCode } as unknown as WiederApi;
  vi.stubGlobal('window', { location: { hash: '', href: 'https://x/' } });
  return renderToStaticMarkup(
    createElement(
      Kontext.Provider,
      { value: api },
      createElement(WiederKontext.Provider, { value: wieder }, createElement(NetzSeite, { daten: datenLesen(roh), eingeladen: netz?.eingeladen, onZurueck() {} })),
    ),
  );
}

/** Joined by the camera app's link, a task took the screen (the Netz page unmounted), then the lesson ended. */
function verlauf(eingeladen: Uint8Array): Netz | null {
  let netz: Netz | null = { eingeladen };
  netz = einmaligesVerbraucht(netz, undefined); // the page with the link, before joining
  expect(netz?.eingeladen).toBe(eingeladen);
  netz = einmaligesVerbraucht(netz, 'geraet'); // joined: a session, a task shows
  netz = einmaligesVerbraucht(netz, undefined); // `ende`: no session
  return netz;
}

describe('the invitation of the link is used once (R69-S1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is dropped once this iPad sits in a lesson; the page itself stays; a host keeps it', () => {
    const geoeffnet = { eingeladen: EINLADUNG } as const;
    expect(einmaligesVerbraucht(geoeffnet, undefined)).toBe(geoeffnet);
    expect(einmaligesVerbraucht(geoeffnet, 'geraet')).toEqual({});
    // A device that leads a lesson itself: its page warns and offers „Eigene Stunde beenden und beitreten“.
    expect(einmaligesVerbraucht(geoeffnet, 'gastgeber')).toBe(geoeffnet);
    expect(einmaligesVerbraucht({ eingeladen: EINLADUNG, scannen: true } as const, 'geraet')).toEqual({});
  });

  it.each(['Das Lehrergerät hat die Stunde beendet.', 'Das Lehrergerät hat dieses iPad aus der Stunde genommen.'])(
    'after „%s“: the page does not offer the old invitation again',
    (meldung) => {
      const netz = verlauf(EINLADUNG);
      expect(netz).toEqual({});
      const html = nachDemEnde(netz, meldung, async () => {});
      expect(html).not.toContain('Beitreten ▶');
      expect(html).not.toContain('Das Lehrergerät lädt dieses iPad in die Stunde ein.');
    },
  );

  it('with a rejoin code: the page does not knock at the ended lesson by itself', () => {
    const netz = verlauf(PLATZ);
    expect(netz).toEqual({});
    const mitCode = vi.fn(async () => {});
    const html = nachDemEnde(netz, 'Das Lehrergerät hat die Stunde beendet.', mitCode);
    // Without a code, no place and no session the page starts at its choice: the join panel (whose effect would
    // call wieder.mitCode with the code) is not even mounted.
    expect(html).toContain('>Gerät aufnehmen</h1>');
    expect(html).not.toContain('>Beitreten</h1>');
    expect(mitCode).not.toHaveBeenCalled();
  });

  it('before the fix the same page held the invitation and offered it (the trigger)', () => {
    const html = nachDemEnde({ eingeladen: EINLADUNG }, 'Das Lehrergerät hat die Stunde beendet.', async () => {});
    expect(html).toContain('Beitreten ▶');
  });
});

describe('the choice page shows the lesson\'s message only while it is news (R70-S1)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ENDE = 'Das Lehrergerät hat die Stunde beendet.';

  it('right after the end it says the lesson ended (MT-39 step 7)', () => {
    const html = nachDemEnde({}, ENDE, async () => {});
    expect(html).toContain('>Gerät aufnehmen</h1>');
    expect(html).toContain(ENDE);
  });

  it('opened when the message has faded (as at the wheel), it says nothing old', () => {
    const html = nachDemEnde({}, ENDE, async () => {}, false);
    expect(html).toContain('>Gerät aufnehmen</h1>');
    expect(html).not.toContain(ENDE);
  });

  it('a new invitation link opened after the fade shows the invitation, not the old message (R71-T1)', () => {
    const html = nachDemEnde({ eingeladen: EINLADUNG }, ENDE, async () => {}, false);
    expect(html).toContain('Das Lehrergerät lädt dieses iPad in die Stunde ein.');
    expect(html).not.toContain(ENDE);
  });

  it('the join page right after the end (or a refusal) still says why (MT-39, MT-85)', () => {
    const html = nachDemEnde({ eingeladen: EINLADUNG }, ENDE, async () => {});
    expect(html).toContain(ENDE);
  });

  // No jsdom here: the fade is the provider's timer, checked in the source; the wheel and the page read it.
  it('the provider fades the message after MELDUNG_FRISCH_MS; the wheel uses the same flag', () => {
    const anbieter = readFileSync('src/ui/stunde/StundeKontext.tsx', 'utf8');
    expect(anbieter).toMatch(/setTimeout\(\(\) => setMeldungFrisch\(false\), MELDUNG_FRISCH_MS\)/);
    expect(readFileSync('src/ui/App.tsx', 'utf8')).toMatch(/const amRad = meldungFrisch \? meldung : undefined;/);
  });
});
