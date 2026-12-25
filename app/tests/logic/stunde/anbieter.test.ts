// The provider of a shared round (ui/stunde/StundeKontext.tsx) without a browser: rendered once on the
// server side, then driven through its api — which works on refs, so no re-render is needed.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../../src/daten/uebungen.json';
import type { Kanal } from '../../../src/io/netz';
import { meldungenLaden, meldungenLeeren } from '../../../src/io/meldungen';
import { geschichteSchreiber, geschichteSpeichern } from '../../../src/io/geschichte';
import { namenLaden, namenSpeichern } from '../../../src/io/namen';
import { ausweisLaden, sicherungLaden, sicherungSpeichern } from '../../../src/io/stundeSpeicher';
import { BEENDEN_SPERRE_MS } from '../../../src/logic/stunde/anzeige';
import { anfrageText, standText } from '../../../src/logic/stunde/nachrichten';
import { ALTES_IPAD_TEXT, abdruecke } from '../../../src/logic/stunde/passung';
import { MAX_GERAETE, geraetDazu, kindNeu, namenAmGeraet, stundeNeu, uebungStarten, weiter, type Ergebnis, type Stand } from '../../../src/logic/stunde/stunde';
import { VOLL_TEXT, ZAEHLER_TEXT, verbindungText, type Verbindungsnachricht } from '../../../src/logic/stunde/verbindung';
import { ANMELDE_MS, VOLL_SCHLIESSEN_MS } from '../../../src/logic/stunde/drossel';
import { anmeldung, MAX_IPADS, VERSION_SPRUNG } from '../../../src/logic/stunde/wieder';
import { datenLesen } from '../../../src/logic/uebungen/typen';
import { StundeAnbieter } from '../../../src/ui/stunde/StundeKontext';
import { useStunde, type StundeApi } from '../../../src/ui/stunde/stunde';

// The server renderer has no snapshot for the browser-only store; the client's one will do.
// Every string a state setter receives is noted (the message line is the only string state), so a test can
// tell what the provider put on the screen without a browser.
const angezeigt: string[] = [];
// Every value any state setter receives, with the number of its useState call: a test finds the message line by
// the setter that got a message, then sees what else that setter (or the one next to it) got later.
const gesetzt: [number, unknown][] = [];
let zustandNr = 0;
vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: (start: unknown) => {
      const [wert, setzer] = echt.useState(start);
      const nr = zustandNr++;
      return [wert, (neu: unknown) => (typeof neu === 'string' && angezeigt.push(neu), gesetzt.push([nr, neu]), setzer(neu as never))];
    },
    useSyncExternalStore: (_abonnieren: unknown, lesen: () => unknown) => lesen(),
  };
});

function anbieter(): StundeApi {
  let api: StundeApi | undefined;
  const Greifer = () => {
    api = useStunde();
    return null;
  };
  renderToString(createElement(StundeAnbieter, { daten: datenLesen(roh), children: createElement(Greifer) }));
  if (!api) throw new Error('kein Anbieter');
  return api;
}

/** One iPad scans in: what the host sent to it and whether the host closed it. */
function ipad(api: StundeApi) {
  const gesendet: string[] = [];
  const zu = { geschlossen: false };
  let empfangen: (text: string) => void = () => undefined;
  const kanal: Kanal = {
    weg: 'Test',
    gegenueber: undefined,
    senden: (text) => gesendet.push(text) > 0,
    schliessen: () => void (zu.geschlossen = true),
    beiNachricht: (f) => void (empfangen = f),
    beiEnde: () => undefined,
  };
  api.aufnehmen(kanal);
  empfangen(verbindungText(anmeldung(undefined)));
  return { gesendet, zu };
}

beforeEach(() => {
  angezeigt.length = 0;
  gesetzt.length = 0;
  meldungenLeeren();
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  const speicher = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
    removeItem: (k: string) => void speicher.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('removing an iPad (regression)', () => {
  it('the host tells the iPad „entfernt“ before it closes the connection', () => {
    const api = anbieter();
    api.eroeffnen();
    const drin = ipad(api);
    drin.gesendet.length = 0;
    api.geraetEntfernen('ipad-1');
    expect(drin.gesendet).toEqual([verbindungText({ t: 'entfernt' })]);
    expect(drin.zu.geschlossen).toBe(false);
    vi.advanceTimersByTime(VOLL_SCHLIESSEN_MS);
    expect(drin.zu.geschlossen).toBe(true);
  });

  it('an iPad told „entfernt“ forgets its place and shows why, without a rejoin', () => {
    const api = anbieter();
    let empfangen: (text: string) => void = () => undefined;
    const zu = { geschlossen: false };
    api.beitreten({
      weg: 'Test',
      gegenueber: undefined,
      senden: () => true,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    angezeigt.length = 0;
    empfangen(verbindungText({ t: 'entfernt' }));
    expect(angezeigt).toContain('Das Lehrergerät hat dieses iPad aus der Stunde genommen.');
    expect(zu.geschlossen).toBe(true);
  });
});

describe('an iPad whose lesson ended opens a lesson of its own (R70-S1)', () => {
  /** An iPad joins, is told `nachricht`; then this device leads a lesson itself. What the message line holds. */
  function danachEinladen(nachricht: Verbindungsnachricht, text: string) {
    const api = anbieter();
    let empfangen: (t: string) => void = () => undefined;
    api.beitreten({
      weg: 'Test',
      gegenueber: undefined,
      senden: () => true,
      schliessen: () => undefined,
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    empfangen(verbindungText(nachricht));
    const stelle = gesetzt.findIndex(([, wert]) => wert === text);
    expect(stelle).toBeGreaterThanOrEqual(0);
    const [zeile] = gesetzt[stelle] ?? [-1];
    const zuletzt = (nr: number) => gesetzt.filter(([n]) => n === nr).at(-1)?.[1];
    // The message is news at first: the wheel and the choice page show it (MT-39 step 7).
    const [frisch, istFrisch] = gesetzt[stelle + 1] ?? [-1];
    expect(istFrisch).toBe(true);
    api.eroeffnen();
    return { meldung: zuletzt(zeile), frisch: zuletzt(frisch) };
  }

  it.each([
    [{ t: 'ende' } as const, 'Das Lehrergerät hat die Stunde beendet.'],
    [{ t: 'entfernt' } as const, 'Das Lehrergerät hat dieses iPad aus der Stunde genommen.'],
    [{ t: 'voll' } as const, VOLL_TEXT],
    [{ t: 'voll', grund: 'zaehler' } as const, ZAEHLER_TEXT],
  ])('after %j its message is gone from the new lesson', (nachricht, text) => {
    expect(danachEinladen(nachricht, text)).toEqual({ meldung: undefined, frisch: false });
  });
});

describe('an iPad that opens a lesson of its own leaves its iPad side behind (R71-S1)', () => {
  /** This device joined as an iPad (the channel, its closed flag and its message handler). */
  function alsIpad(api: StundeApi) {
    const zu = { geschlossen: false };
    let empfangen: (t: string) => void = () => undefined;
    api.beitreten({
      weg: 'Test',
      gegenueber: undefined,
      senden: () => true,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    return { zu, empfangen: (t: string) => empfangen(t) };
  }
  /** The last value the setter got that once received a value `erkennen` matches. */
  const zuletztWie = (erkennen: (wert: unknown) => boolean) => {
    const nr = gesetzt.find(([, wert]) => erkennen(wert))?.[0];
    expect(nr).toBeDefined();
    return gesetzt.filter(([n]) => n === nr).at(-1)?.[1];
  };
  const istHost = (wert: unknown) => (wert as { rolle?: string } | null)?.rolle === 'gastgeber';

  it.each([{ t: 'ende' } as const, { t: 'entfernt' } as const, { t: 'voll' } as const])(
    'after %j the new lesson lists no ended „Lehrergerät“',
    (nachricht) => {
      const api = anbieter();
      const ipad = alsIpad(api);
      ipad.empfangen(verbindungText(nachricht));
      api.eroeffnen();
      const verbundenZuletzt = zuletztWie((wert) => Array.isArray(wert) && (wert[0] as { id?: string } | undefined)?.id === 'gastgeber');
      expect(verbundenZuletzt).toEqual([]);
    },
  );

  it('a join still pending (no greeting yet) is closed and its late greeting does not turn the host into an iPad', () => {
    const api = anbieter();
    const ipad = alsIpad(api);
    api.eroeffnen();
    expect(ipad.zu.geschlossen).toBe(true);
    ipad.empfangen(verbindungText({ t: 'hallo', name: 'iPad 1', id: 'ipad-1', gastgeber: 'haupt' }));
    expect(istHost(zuletztWie(istHost))).toBe(true);
  });
});

describe('a full lesson (regression)', () => {
  it('the iPad too many gets no greeting but a „voll“ message, then its connection is closed', () => {
    const api = anbieter();
    api.eroeffnen();
    for (let i = 1; i < MAX_GERAETE; i += 1) {
      const drin = ipad(api);
      expect(drin.gesendet[1]).toContain('hallo');
      expect(drin.zu.geschlossen).toBe(false);
    }
    const zuViel = ipad(api);
    expect(zuViel.gesendet).toEqual([verbindungText({ t: 'voll', grund: 'platz' })]);
    expect(zuViel.zu.geschlossen).toBe(false); // closed a moment later, so the message arrives first
    vi.advanceTimersByTime(VOLL_SCHLIESSEN_MS);
    expect(zuViel.zu.geschlossen).toBe(true);
  });

  it('after 99 joins in total an iPad is refused with the reason „zaehler“ although few iPads are present', () => {
    const api = anbieter();
    api.eroeffnen();
    for (let i = 1; i <= MAX_IPADS; i += 1) {
      expect(ipad(api).gesendet[1]).toContain('hallo');
      api.geraetEntfernen(`ipad-${i}`);
    }
    const zuViel = ipad(api);
    expect(zuViel.gesendet).toEqual([verbindungText({ t: 'voll', grund: 'zaehler' })]);
  });

  it('a refused iPad shows the reason it was told: „platz“ and no reason say the lesson is full, „zaehler“ says to restart', () => {
    const zeigt = (grund?: 'platz' | 'zaehler') => {
      const api = anbieter();
      let empfangen: (text: string) => void = () => undefined;
      api.beitreten({
        weg: 'Test',
        gegenueber: undefined,
        senden: () => true,
        schliessen: () => undefined,
        beiNachricht: (f) => void (empfangen = f),
        beiEnde: () => undefined,
      });
      angezeigt.length = 0;
      empfangen(verbindungText(grund ? { t: 'voll', grund } : { t: 'voll' }));
      return [...angezeigt];
    };
    expect(zeigt('platz')).toEqual([VOLL_TEXT]);
    expect(zeigt(undefined)).toEqual([VOLL_TEXT]);
    expect(zeigt('zaehler')).toEqual([ZAEHLER_TEXT]);
  });

  it('a stray „voll“ does not end the session of an iPad that already has its place', () => {
    const api = anbieter();
    const zu = { geschlossen: false };
    let empfangen: (text: string) => void = () => undefined;
    api.beitreten({
      weg: 'Test',
      gegenueber: undefined,
      senden: () => true,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    empfangen(verbindungText({ t: 'hallo', name: 'iPad 1', id: 'ipad-1', gastgeber: 'haupt' }));
    angezeigt.length = 0;
    for (const grund of [undefined, 'platz', 'zaehler'] as const) empfangen(verbindungText(grund ? { t: 'voll', grund } : { t: 'voll' }));
    expect(zu.geschlossen).toBe(false);
    expect(angezeigt).toEqual([]);
  });

  it('an iPad told „voll“ with either reason closes its channel and does not rejoin', () => {
    for (const grund of ['platz', 'zaehler', undefined] as const) {
      const api = anbieter();
      const gesendet: string[] = [];
      let empfangen: (text: string) => void = () => undefined;
      let ende: () => void = () => undefined;
      const zu = { geschlossen: false };
      api.beitreten({
        weg: 'Test',
        gegenueber: undefined,
        senden: (t) => gesendet.push(t) > 0,
        schliessen: () => void (zu.geschlossen = true),
        beiNachricht: (f) => void (empfangen = f),
        beiEnde: (f) => void (ende = f),
      });
      empfangen(verbindungText(grund ? { t: 'voll', grund } : { t: 'voll' }));
      ende();
      expect(zu.geschlossen).toBe(true);
      expect(gesendet).toHaveLength(1);
    }
  });

  it('an iPad that is told „voll“ closes its channel itself and sends nothing more (no rejoin)', () => {
    const api = anbieter();
    const zu = { geschlossen: false };
    const gesendet: string[] = [];
    let empfangen: (text: string) => void = () => undefined;
    api.beitreten({
      weg: 'Test',
      gegenueber: undefined,
      senden: (text) => gesendet.push(text) > 0,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    expect(gesendet).toHaveLength(1); // „anmelden“
    empfangen(verbindungText({ t: 'voll' }));
    expect(zu.geschlossen).toBe(true);
    expect(gesendet).toHaveLength(1);
  });
});

describe('audit 5: the host under load and after a reload', () => {
  /** Like ipad(), but the messages the iPad sends stay under the test's control. */
  function offen(api: StundeApi, anmelden = true) {
    const gesendet: string[] = [];
    const zu = { geschlossen: false };
    let empfangen: (text: string) => void = () => undefined;
    api.aufnehmen({
      weg: 'Test',
      gegenueber: undefined,
      senden: (text) => gesendet.push(text) > 0,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: () => undefined,
    });
    if (anmelden) empfangen(verbindungText(anmeldung(undefined)));
    return { gesendet, zu, empfangen: (t: string) => empfangen(t) };
  }

  it('a channel that never says „anmelden“ is closed after ANMELDE_MS', () => {
    const api = anbieter();
    api.eroeffnen();
    const stumm = offen(api, false);
    vi.advanceTimersByTime(ANMELDE_MS - 1);
    expect(stumm.zu.geschlossen).toBe(false);
    vi.advanceTimersByTime(1);
    expect(stumm.zu.geschlossen).toBe(true);
    const drin = offen(api);
    vi.advanceTimersByTime(ANMELDE_MS * 2);
    expect(drin.zu.geschlossen).toBe(false);
  });

  it('an iPad flooding the host is cut off: the excess changes nothing and is not rebroadcast', () => {
    const api = anbieter();
    api.eroeffnen();
    const a = offen(api);
    const b = offen(api);
    const staende = (k: { gesendet: string[] }) => k.gesendet.filter((t) => t.startsWith('{"typ":"stand"')).length;
    const vorher = staende(b);
    // „namen“ is not capped by the lesson (a „kindNeu“ flood stops at MAX_TEILNEHMER on its own): each
    // distinct list changes the state, so only the rate limit keeps the excess out of the host.
    for (let i = 0; i < 200; i += 1) a.empfangen(anfrageText({ typ: 'namen', namen: [`K${i}`] }));
    const durch = staende(b) - vorher;
    expect(durch).toBeGreaterThan(0); // the first messages (the bucket) do get through
    expect(durch).toBeLessThan(25);
    expect(sicherungLaden(Date.now())?.stand.kinder.map((k) => k.name)).toEqual([`K${durch - 1}`]);
  });

  it('a repeated „hallo“ of a known iPad answers only that iPad', () => {
    const api = anbieter();
    api.eroeffnen();
    const a = offen(api);
    const b = offen(api);
    const vorher = b.gesendet.length;
    a.empfangen(JSON.stringify({ typ: 'hallo', name: 'iPad 1' }));
    expect(b.gesendet.length).toBe(vorher);
    expect(a.gesendet.at(-1)).toContain('"typ":"stand"');
  });

  it('after a reload the host version is above the stored one (a failed write must not let iPads ignore new states)', () => {
    const api = anbieter();
    api.eroeffnen();
    const gespeichert = sicherungLaden(Date.now())?.stand.version ?? 0;
    const neu = anbieter();
    expect(neu.sitzung?.stand?.version).toBeGreaterThanOrEqual(gespeichert + VERSION_SPRUNG);
  });
});

describe('a lesson stored before a publication (regression R88-T1)', () => {
  const ok = (r: Ergebnis): Stand => {
    if (!r.ok) throw new Error(r.fehler);
    return r.stand;
  };
  it('a task the data of this version do not fit ends at the restore; the lesson stays and an iPad gets it without the task', () => {
    let s = ok(stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, 's1abc'));
    s = ok(geraetDazu(s, { id: 'ipad-1', name: 'iPad 1' }));
    s = ok(kindNeu(s, 'Mia', 'ipad-1'));
    // „geschichten“ level 1 as an older version had it: 400 cards, now far fewer
    s = ok(uebungStarten(s, 'geschichten', 400, 7, { kinder: ['k1'] }));
    for (let i = 0; i < 300; i++) s = ok(weiter(s, 'haupt'));
    sicherungSpeichern({ stand: s, zaehler: 1, zeit: Date.now() });
    const api = anbieter();
    expect(api.sitzung?.stand?.aufgaben).toEqual([]);
    expect(api.sitzung?.stand?.kinder.map((k) => k.name)).toEqual(['Mia']);
    expect(api.meldung).toBe('Aufgabe 1 ist beendet: Die Übung hat sich mit einer neuen App-Version geändert.');
    // kept at once: the next reload neither brings the task back nor tells of it again
    expect(sicherungLaden(Date.now())?.stand.aufgaben).toEqual([]);
    expect(anbieter().meldung).toBeUndefined();
    const { gesendet } = ipad(api);
    const stand = gesendet.find((t) => t.startsWith('{"typ":"stand"'));
    expect(stand).toContain('"aufgaben":[]');
  });
});

describe('„Aufgabe beenden“ tapped twice (regression)', () => {
  it('the second tap does not end the next task; a moment later ending works again', () => {
    const api = anbieter();
    api.eroeffnen();
    ipad(api);
    ipad(api);
    api.anfragen({ typ: 'kindNeu', name: 'Mia', geraet: 'ipad-1' });
    api.anfragen({ typ: 'kindNeu', name: 'Tom', geraet: 'ipad-2' });
    const uebung = 'geschichten';
    expect(api.starten(uebung, 0, false, ['k1'])).toBe(true);
    expect(api.starten(uebung, 0, false, ['k2'])).toBe(true);
    const laufen = () => sicherungLaden(Date.now())?.stand.aufgaben.map((u) => u.aufgabe);
    expect(laufen()).toEqual(['a1', 'a2']);
    api.beenden('a1');
    api.beenden('a2'); // the same button, now showing the next task
    expect(laufen()).toEqual(['a2']);
    vi.advanceTimersByTime(BEENDEN_SPERRE_MS);
    api.beenden('a2');
    expect(laufen()).toEqual([]);
  });
});

describe('an iPad taken out while it was away is told when it comes back (regression)', () => {
  /** A channel whose end the test triggers (the real UI only offers „entfernen“ for a device that is gone). */
  function kanalMit(api: StundeApi) {
    const gesendet: string[] = [];
    const zu = { geschlossen: false };
    let empfangen: (text: string) => void = () => undefined;
    let ende: () => void = () => undefined;
    const kanal: Kanal = {
      weg: 'Test',
      gegenueber: undefined,
      senden: (text) => gesendet.push(text) > 0,
      schliessen: () => void (zu.geschlossen = true),
      beiNachricht: (f) => void (empfangen = f),
      beiEnde: (f) => void (ende = f),
    };
    return { kanal, gesendet, zu, empfangen: (t: string) => empfangen(t), ende: () => ende(), api };
  }
  const entfernt = verbindungText({ t: 'entfernt' });
  const kennung = () => sicherungLaden(Date.now())?.stand.kennung ?? '';
  const zaehler = () => sicherungLaden(Date.now())?.zaehler;

  /** iPad 1 signs in, its connection drops (getrennt, no channel), the teacher removes it. */
  function entferntes() {
    const api = anbieter();
    api.eroeffnen();
    const a = kanalMit(api);
    api.aufnehmen(a.kanal);
    a.empfangen(verbindungText(anmeldung(undefined)));
    const k = kennung();
    a.ende();
    api.geraetEntfernen('ipad-1');
    expect(a.gesendet.filter((t) => t === entfernt)).toEqual([]); // no channel: nothing could be sent then
    return { api, k };
  }

  it('a bare claim of its old place is answered „entfernt“, not counted as a new iPad', () => {
    const { api, k } = entferntes();
    const z = zaehler();
    const b = kanalMit(api);
    api.aufnehmen(b.kanal);
    b.empfangen(verbindungText({ t: 'anmelden', id: 'ipad-1', kennung: k }));
    expect(b.gesendet).toEqual([entfernt]);
    expect(b.zu.geschlossen).toBe(false);
    vi.advanceTimersByTime(VOLL_SCHLIESSEN_MS);
    expect(b.zu.geschlossen).toBe(true);
    expect(zaehler()).toBe(z);
    expect(sicherungLaden(Date.now())?.stand.geraete.map((g) => g.id)).toEqual(['haupt']);
  });

  it('a reconnect through its standing place is answered „entfernt“ instead of a silent close', () => {
    const { api } = entferntes();
    const b = kanalMit(api);
    api.aufnehmen(b.kanal, 'ipad-1');
    b.empfangen(verbindungText(anmeldung(undefined)));
    expect(b.gesendet).toEqual([entfernt]);
    vi.advanceTimersByTime(VOLL_SCHLIESSEN_MS);
    expect(b.zu.geschlossen).toBe(true);
  });

  it('a new iPad (no claim, or after it forgot its place) still joins, with the next number', () => {
    const { api } = entferntes();
    const neu = kanalMit(api);
    api.aufnehmen(neu.kanal);
    neu.empfangen(verbindungText(anmeldung(undefined)));
    expect(neu.gesendet[1]).toContain('"name":"iPad 2"');
    expect(neu.gesendet).not.toContain(entfernt);
  });

  it('a claim of another lesson is no claim of the removed id', () => {
    const { api } = entferntes();
    const b = kanalMit(api);
    api.aufnehmen(b.kanal);
    b.empfangen(verbindungText({ t: 'anmelden', id: 'ipad-1', kennung: 'AAAAAAAA' }));
    expect(b.gesendet).not.toContain(entfernt);
    expect(b.gesendet[1]).toContain('hallo');
  });

  it('after the lesson ended the claim is an ordinary one again', () => {
    const { api, k } = entferntes();
    api.stundeBeenden();
    api.eroeffnen();
    const b = kanalMit(api);
    api.aufnehmen(b.kanal);
    b.empfangen(verbindungText({ t: 'anmelden', id: 'ipad-1', kennung: k }));
    expect(b.gesendet).not.toContain(entfernt);
    expect(b.gesendet[1]).toContain('hallo');
  });
});


/** A device's two ends as the test drives them: what it was sent, closing, and the messages it sends. */
function strom() {
  const gesendet: string[] = [];
  const zu = { geschlossen: false };
  let empfangen: (text: string) => void = () => undefined;
  const enden: (() => void)[] = [];
  const kanal: Kanal = {
    weg: 'Test',
    gegenueber: undefined,
    senden: (text) => gesendet.push(text) > 0,
    schliessen: () => void (zu.geschlossen = true),
    beiNachricht: (f) => void (empfangen = f),
    beiEnde: (f) => void enden.push(f),
  };
  return { kanal, gesendet, zu, empfangen: (t: string) => empfangen(t), ende: () => enden.forEach((f) => f()) };
}
const standTexte = (k: { gesendet: string[] }) => k.gesendet.filter((t) => t.startsWith('{"typ":"stand"'));
const gespeichert = () => sicherungLaden(Date.now())?.stand;

describe('audit r38: the host dispatches what an iPad sends', () => {
  /** The host with iPad 1 (and, when asked, iPad 2) in the lesson. */
  function stunde(anzahl = 1) {
    const api = anbieter();
    api.eroeffnen();
    const ipads = Array.from({ length: anzahl }, () => {
      const s = strom();
      api.aufnehmen(s.kanal);
      s.empfangen(verbindungText(anmeldung(undefined)));
      return s;
    });
    return { api, ipads };
  }

  it('a second „eroeffnen“ does not replace the running lesson', () => {
    const { api } = stunde();
    const kennung = gespeichert()?.kennung;
    api.eroeffnen();
    expect(gespeichert()?.kennung).toBe(kennung);
    expect(gespeichert()?.geraete.map((g) => g.id)).toEqual(['haupt', 'ipad-1']);
  });

  it('an iPad coming back gets the state again, and only it', () => {
    const { api, ipads } = stunde(2);
    const [a, b] = ipads as [ReturnType<typeof strom>, ReturnType<typeof strom>];
    a.empfangen(anfrageText({ typ: 'namen', namen: ['Mia'] }));
    a.ende();
    const bVorher = standTexte(b).length;
    const neu = strom();
    api.aufnehmen(neu.kanal, 'ipad-1');
    neu.empfangen(verbindungText(anmeldung(undefined)));
    const stand = gespeichert();
    expect(stand?.kinder.map((k) => k.name)).toEqual(['Mia']);
    expect(neu.gesendet[1]).toContain('"hallo"');
    expect(neu.gesendet.at(-1)).toBe(standText(stand as Stand)); // nothing changed: only this device catches up
    expect(standTexte(b)).toHaveLength(bVorher);
  });

  it('a new iPad does not get the state twice: its arrival is broadcast once', () => {
    const { ipads } = stunde();
    expect(standTexte(ipads[0] as ReturnType<typeof strom>)).toHaveLength(1);
  });

  it('a connection that was replaced no longer acts as its iPad', () => {
    const { api, ipads } = stunde();
    const alt = ipads[0] as ReturnType<typeof strom>;
    const neu = strom();
    api.aufnehmen(neu.kanal, 'ipad-1');
    neu.empfangen(verbindungText(anmeldung(undefined)));
    expect(alt.zu.geschlossen).toBe(true);
    const vorher = gespeichert();
    alt.empfangen(anfrageText({ typ: 'namen', namen: ['Alt'] }));
    expect(gespeichert()).toEqual(vorher);
    alt.ende(); // the old channel's end must not take the new one's place away
    neu.empfangen(anfrageText({ typ: 'namen', namen: ['Neu'] }));
    expect(gespeichert()?.kinder.map((k) => k.name)).toEqual(['Neu']);
  });

  it('the answer to „uhr“ carries the host time and goes to the asker', () => {
    const { ipads } = stunde(2);
    const [a, b] = ipads as [ReturnType<typeof strom>, ReturnType<typeof strom>];
    const vorher = b.gesendet.length;
    a.empfangen(verbindungText({ t: 'uhr', a: 1234 }));
    expect(a.gesendet.at(-1)).toBe(verbindungText({ t: 'zeit', a: 1234, b: Date.now() }));
    expect(b.gesendet).toHaveLength(vorher);
  });

  it('a „ping“ is answered with the same number', () => {
    const { ipads } = stunde();
    const a = ipads[0] as ReturnType<typeof strom>;
    a.empfangen(verbindungText({ t: 'ping', n: 7 }));
    expect(a.gesendet.at(-1)).toBe(verbindungText({ t: 'pong', n: 7 }));
  });

  describe('„Klingt falsch?“ from an iPad', () => {
    const meldung = (text: string) => verbindungText({ t: 'meldung', text, datei: '', wo: 'Test' });

    it('is kept under the name the host gave the iPad, once per second at most', () => {
      const { ipads } = stunde();
      const a = ipads[0] as ReturnType<typeof strom>;
      a.empfangen(meldung('hot dog'));
      a.empfangen(meldung('hot dog')); // the same moment: dropped
      vi.advanceTimersByTime(500);
      a.empfangen(meldung('hot dog')); // still too close
      expect(meldungenLaden().map((m) => [m.text, m.von, m.anzahl])).toEqual([['hot dog', 'iPad 1', 1]]);
      vi.advanceTimersByTime(1000);
      a.empfangen(meldung('hot dog'));
      expect(meldungenLaden().map((m) => [m.von, m.anzahl])).toEqual([['iPad 1', 2]]);
    });

    it('is throttled per iPad: another iPad right behind the first one still counts', () => {
      const { ipads } = stunde(2);
      const [a, b] = ipads as [ReturnType<typeof strom>, ReturnType<typeof strom>];
      a.empfangen(meldung('hot dog'));
      b.empfangen(meldung('hot dog'));
      expect(meldungenLaden().map((m) => [m.von, m.anzahl]).sort()).toEqual([['iPad 1', 1], ['iPad 2', 1]]);
    });
  });

  it('a request that changes the state is kept on the host and goes to every iPad, once', () => {
    const { ipads } = stunde(2);
    const [a, b] = ipads as [ReturnType<typeof strom>, ReturnType<typeof strom>];
    const vorher = standTexte(b).length;
    a.empfangen(anfrageText({ typ: 'namen', namen: ['Mia'] }));
    expect(gespeichert()?.kinder.map((k) => k.name)).toEqual(['Mia']);
    expect(standTexte(b)).toHaveLength(vorher + 1);
    expect(standTexte(b).at(-1)).toBe(standText(gespeichert() as Stand));
    a.empfangen(anfrageText({ typ: 'namen', namen: ['Mia'] })); // nothing new
    expect(standTexte(b)).toHaveLength(vorher + 1);
    expect(standTexte(a).at(-1)).toBe(standText(gespeichert() as Stand));
  });

  it('a refused request is answered only to the asker and leaves the state', () => {
    const { ipads } = stunde(2);
    const [a, b] = ipads as [ReturnType<typeof strom>, ReturnType<typeof strom>];
    const vorher = gespeichert();
    const bVorher = b.gesendet.length;
    a.empfangen(anfrageText({ typ: 'kindNeu', name: 'Mia', geraet: 'ipad-1' })); // only the teacher's device may
    expect(a.gesendet.at(-1)).toContain('abgelehnt');
    expect(gespeichert()).toEqual(vorher);
    expect(b.gesendet).toHaveLength(bVorher);
  });

  it('a refusal on the teacher\'s device goes when the iPads turn the cards, and stays for a refused iPad request (R73-S1)', () => {
    const { api, ipads } = stunde();
    const a = ipads[0] as ReturnType<typeof strom>;
    a.empfangen(anfrageText({ typ: 'namen', namen: ['Mia', 'Tom'] }));
    expect(api.starten('geschichten', 0, false, ['k1', 'k2'])).toBe(true);
    const text = '„Mia“ ist schon dabei.';
    expect(api.anfragen({ typ: 'kindNeu', name: 'Mia', geraet: 'ipad-1' })).toBe(false);
    const [zeile] = gesetzt.find(([, wert]) => wert === text) ?? [-1];
    const zuletzt = () => gesetzt.filter(([n]) => n === zeile).at(-1)?.[1];
    expect(zuletzt()).toBe(text);
    // A request the host refuses changes nothing: the teacher's message stays.
    a.empfangen(anfrageText({ typ: 'kindNeu', name: 'Lea', geraet: 'ipad-1' }));
    expect(zuletzt()).toBe(text);
    // The children turn a card on their iPad: a new state, the old refusal is gone (as on the iPad side).
    const u = gespeichert()?.aufgaben[0];
    a.empfangen(anfrageText({ typ: 'weiter', aufgabe: u?.aufgabe ?? '', karte: u?.karte ?? 0 }));
    expect(gespeichert()?.aufgaben[0]?.karte).toBe(1);
    expect(zuletzt()).toBeUndefined();
  });
});

describe('audit r38: an iPad in a lesson', () => {
  const kennung = 'sTEST1234';
  /** The host's state with iPad 1 seated with `namen` (version counts up with each call). */
  let version = 1;
  function standMit(namen: readonly string[]): Stand {
    const neu = stundeNeu({ id: 'haupt', name: 'Lehrergerät' }, kennung);
    if (!neu.ok) throw new Error(neu.fehler);
    const mit = geraetDazu(neu.stand, { id: 'ipad-1', name: 'iPad 1' });
    if (!mit.ok) throw new Error(mit.fehler);
    const r = namen.length > 0 ? namenAmGeraet(mit.stand, 'ipad-1', namen) : mit;
    if (!r.ok) throw new Error(r.fehler);
    version += 1;
    return { ...r.stand, version };
  }
  /** Seats a Kind n for a name the host could not keep (what it does with a name it refuses). */
  function standMitKind(name: string): Stand {
    return standMit([name]);
  }
  beforeEach(() => {
    version = 1;
  });

  function verbinden(api: StundeApi) {
    const s = strom();
    api.beitreten(s.kanal);
    return {
      ...s,
      hallo: () => s.empfangen(verbindungText({ t: 'hallo', name: 'iPad 1', id: 'ipad-1', gastgeber: 'haupt' })),
      stand: (st: Stand) => s.empfangen(standText(st)),
      namenGesendet: () => s.gesendet.filter((t) => t.includes('"typ":"namen"')),
    };
  }

  it('anfragen goes to the host as a message', () => {
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    const anfrage = { typ: 'kindUmbenennen', kind: 'k1', name: 'Mia' } as const;
    expect(api.anfragen(anfrage)).toBe(true);
    expect(s.gesendet.at(-1)).toBe(anfrageText(anfrage));
  });

  it('joining a lesson it was not part of, it sends the names stored here and keeps them until the host seats them', () => {
    namenSpeichern(['Mia', 'Tom']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([])); // the host's (still empty) list
    expect(s.namenGesendet()).toEqual([anfrageText({ typ: 'namen', namen: ['Mia', 'Tom'] })]);
    // Not handed over yet: nothing is wiped, and the place is not kept for a reload.
    expect(namenLaden()).toEqual(['Mia', 'Tom']);
    expect(ausweisLaden(Date.now())).toBeUndefined();
    s.stand(standMit(['Mia', 'Tom']));
    expect(namenLaden()).toEqual(['Mia', 'Tom']);
    expect(ausweisLaden(Date.now())).toMatchObject({ kennung, ich: 'ipad-1', name: 'iPad 1', gastgeber: 'haupt' });
    expect(s.namenGesendet()).toHaveLength(1);
  });

  it('with no names stored, it sends the empty list too and has its place at once', () => {
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    expect(s.namenGesendet()).toEqual([anfrageText({ typ: 'namen', namen: [] })]);
    expect(ausweisLaden(Date.now())).toMatchObject({ ich: 'ipad-1' });
  });

  it('the device keeps what the host seats at it: a name it could not keep stays as typed', () => {
    namenSpeichern(['Maximilian']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMitKind('Kind 1')); // the host's stand-in for a name it refused
    expect(namenLaden()).toEqual(['Maximilian']);
    s.stand(standMitKind('Lena')); // a name the teacher chose by hand is taken over
    expect(namenLaden()).toEqual(['Lena']);
  });

  it('once the host has seated children here, an empty list is its word too: the device forgets them', () => {
    namenSpeichern(['Mia']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMit(['Mia']));
    s.stand(standMit([])); // the teacher took the children off
    expect(namenLaden()).toEqual([]);
  });

  it('the story of a child seated elsewhere waits: back again it is there, for other children it is gone (R103-U1)', () => {
    for (const [naechste, schreiber] of [['Mia', ['Mia']], ['Tom', []]] as const) {
      namenSpeichern(['Mia']);
      geschichteSpeichern({ figuren: ['Rex'], eintraege: [{ art: 'beschreibung', text: 'It is sunny.', von: 'Mia' }] });
      const s = verbinden(anbieter());
      s.hallo();
      s.stand(standMit([]));
      s.stand(standMit(['Mia']));
      s.stand(standMit([]));
      expect(geschichteSchreiber(), naechste).toEqual(['Mia']);
      s.stand(standMit([naechste]));
      expect(geschichteSchreiber(), naechste).toEqual(schreiber);
      s.empfangen(verbindungText({ t: 'ende' }));
    }
  });

  it('before the host seated anything here, an empty list wipes nothing', () => {
    namenSpeichern(['Mia']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([])); // sent, not yet answered
    s.stand(standMit([])); // another empty state before the answer
    expect(namenLaden()).toEqual(['Mia']);
  });

  it('coming back into the same lesson, the host\'s list counts and nothing is sent', () => {
    namenSpeichern(['Mia', 'Tom']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMit(['Mia', 'Tom']));
    const zurueck = verbinden(api); // the connection dropped; this iPad joins again with its Ausweis
    expect(JSON.parse(zurueck.gesendet[0] ?? '{}')).toMatchObject({ t: 'anmelden', id: 'ipad-1', kennung });
    zurueck.hallo();
    zurueck.stand(standMit(['Mia'])); // the teacher took Tom off meanwhile
    expect(zurueck.namenGesendet()).toEqual([]);
    expect(namenLaden()).toEqual(['Mia']);
  });

  it('a page opened before another tab joined comes as the same iPad, not as a second one with the same children (R100-S1)', () => {
    namenSpeichern(['Mia', 'Tom']);
    const alt = anbieter(); // the old tab
    const s = verbinden(anbieter()); // the camera app's new tab joins
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMit(['Mia', 'Tom']));
    const spaeter = verbinden(alt);
    expect(JSON.parse(spaeter.gesendet[0] ?? '{}')).toEqual({ t: 'anmelden', id: 'ipad-1', kennung });
    spaeter.hallo();
    spaeter.stand(standMit(['Mia'])); // the teacher took Tom off meanwhile
    expect(spaeter.namenGesendet()).toEqual([]);
    expect(namenLaden()).toEqual(['Mia']);
  });

  it('a place another tab lost („ende“, „entfernt“) is claimed no more by an older page (R100-S1)', () => {
    const erster = verbinden(anbieter());
    erster.hallo();
    erster.stand(standMit([]));
    const alt = anbieter(); // starts with the stored place
    const s = verbinden(anbieter());
    s.empfangen(verbindungText({ t: 'entfernt' }));
    expect(JSON.parse(verbinden(alt).gesendet[0] ?? '{}')).toEqual({ t: 'anmelden' });
  });

  it('with the storage off the page keeps its own place (R100-S1)', () => {
    vi.stubGlobal('localStorage', undefined);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    expect(JSON.parse(verbinden(api).gesendet[0] ?? '{}')).toMatchObject({ t: 'anmelden', id: 'ipad-1', kennung });
  });

  it('coming back to a list the teacher emptied, the device forgets the names', () => {
    namenSpeichern(['Mia']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMit(['Mia']));
    const zurueck = verbinden(api);
    zurueck.hallo();
    zurueck.stand(standMit([]));
    expect(zurueck.namenGesendet()).toEqual([]);
    expect(namenLaden()).toEqual([]);
  });

  it('names the host has not taken over are sent again when the iPad reconnects, and stay stored', () => {
    namenSpeichern(['Mia']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([])); // the host refused the list (or has not answered): still empty
    const zurueck = verbinden(api);
    zurueck.hallo();
    zurueck.stand(standMit([]));
    expect(zurueck.namenGesendet()).toEqual([anfrageText({ typ: 'namen', namen: ['Mia'] })]);
    expect(namenLaden()).toEqual(['Mia']);
  });

  it('a state arriving before the host seated a name typed here does not wipe it', () => {
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([])); // nothing stored, nothing to hand over
    namenSpeichern(['Zoe']); // typed on this device a moment later
    s.stand(standMit([])); // an unrelated state, before the host answered
    expect(namenLaden()).toEqual(['Zoe']);
  });

  it('once children were seated here, an empty list stays the host\'s word for the rest of the connection', () => {
    namenSpeichern(['Mia']);
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.stand(standMit(['Mia']));
    s.stand(standMit([]));
    expect(namenLaden()).toEqual([]);
    namenSpeichern(['Zoe']);
    s.stand(standMit([]));
    expect(namenLaden()).toEqual([]);
  });

  it('a refusal for this iPad is shown, one for another iPad is not', () => {
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    angezeigt.length = 0;
    s.empfangen(JSON.stringify({ typ: 'abgelehnt', an: 'ipad-2', fehler: 'Nicht für dich.' }));
    expect(angezeigt).toEqual([]);
    s.empfangen(JSON.stringify({ typ: 'abgelehnt', an: 'ipad-1', fehler: 'Zu viele Namen.' }));
    expect(angezeigt).toEqual(['Zu viele Namen.']);
  });

  it('after „entfernt“ the iPad no longer claims its old place when it joins again', () => {
    const api = anbieter();
    const s = verbinden(api);
    s.hallo();
    s.stand(standMit([]));
    s.empfangen(verbindungText({ t: 'entfernt' }));
    const neu = verbinden(api);
    expect(neu.gesendet[0]).toBe(verbindungText(anmeldung(undefined)));
  });

  describe('a replaced connection to the host', () => {
    it('is ignored: its „ende“ and its end do not take the new connection\'s lesson away', () => {
      const api = anbieter();
      const alt = verbinden(api);
      const neu = verbinden(api); // a second connection to the same host
      expect(alt.zu.geschlossen).toBe(true);
      angezeigt.length = 0;
      alt.empfangen(verbindungText({ t: 'ende' }));
      alt.empfangen(verbindungText({ t: 'voll' }));
      alt.ende();
      expect(angezeigt).toEqual([]);
      expect(neu.zu.geschlossen).toBe(false);
      neu.hallo();
      expect(api.anfragen({ typ: 'namen', namen: [] })).toBe(true);
      expect(neu.gesendet.at(-1)).toBe(anfrageText({ typ: 'namen', namen: [] }));
    });

    it('does not take a greeting or keep asking for the time after it was replaced', () => {
      const api = anbieter();
      const alt = verbinden(api);
      alt.hallo();
      vi.advanceTimersByTime(0);
      const schonGefragt = alt.gesendet.length;
      expect(schonGefragt).toBeGreaterThan(1); // „anmelden“ and the first time question
      verbinden(api);
      vi.advanceTimersByTime(60000);
      expect(alt.gesendet).toHaveLength(schonGefragt);
    });
  });
});

describe('devices on different app versions (R96-S1)', () => {
  const daten = verbindungText({ t: 'daten', werte: abdruecke(datenLesen(roh)) });
  const arten = (k: { gesendet: string[] }) => k.gesendet.map((t) => (JSON.parse(t) as { t?: string; typ?: string }).t ?? (JSON.parse(t) as { typ?: string }).typ);
  /** What the device cards got for `daten` (set through an updater on the list of connections). */
  const gemerkt = () =>
    gesetzt.flatMap(([, f]) => {
      if (typeof f !== 'function') return [];
      try {
        const r = (f as (x: unknown) => unknown)([{ id: 'ipad-1', log: [] }, { id: 'gastgeber', log: [] }]);
        return Array.isArray(r) ? (r as { daten?: unknown }[]).flatMap((v) => (v.daten === undefined ? [] : [v.daten])) : [];
      } catch {
        return [];
      }
    });

  function mitAufgabe() {
    const api = anbieter();
    api.eroeffnen();
    const s = strom();
    api.aufnehmen(s.kanal);
    s.empfangen(verbindungText(anmeldung(undefined)));
    api.anfragen({ typ: 'kindNeu', name: 'Mia', geraet: 'ipad-1' });
    return { api, s };
  }
  const warnung = JSON.stringify({ typ: 'abgelehnt', an: 'ipad-1', fehler: ALTES_IPAD_TEXT });

  it('the host says its data before the greeting: only there an older iPad passes over it without an error', () => {
    const { s } = mitAufgabe();
    expect(arten(s).slice(0, 3)).toEqual(['daten', 'hallo', 'stand']);
    expect(s.gesendet[0]).toBe(daten);
  });

  it('an iPad that asks the time without having answered is an older one: noted, and told once per task', () => {
    const { api, s } = mitAufgabe();
    s.empfangen(verbindungText({ t: 'uhr', a: 1 }));
    s.empfangen(verbindungText({ t: 'uhr', a: 2 }));
    expect(gemerkt()).toEqual(['alt']);
    expect(s.gesendet).not.toContain(warnung); // no task yet
    api.starten('plus', 1, false, ['k1']);
    expect(s.gesendet.at(-1)).toBe(warnung); // after the state, which takes an older message away
    api.anfragen({ typ: 'weiter', aufgabe: 'a1', karte: 0 });
    expect(s.gesendet.filter((t) => t === warnung)).toHaveLength(1);
    api.starten('plus', 1, false, ['k1'], { ersetzt: 'a1' });
    expect(s.gesendet.filter((t) => t === warnung)).toHaveLength(2);
  });

  it('an iPad that answered is compared, never told that', () => {
    const { api, s } = mitAufgabe();
    s.empfangen(daten);
    s.empfangen(verbindungText({ t: 'uhr', a: 1 }));
    api.starten('plus', 1, false, ['k1']);
    expect(gemerkt()).toEqual([abdruecke(datenLesen(roh))]);
    expect(s.gesendet).not.toContain(warnung);
    expect(arten(s)).not.toContain('abgelehnt');
  });

  it('an iPad answers the host’s data with its own; an older host gets nothing it does not know', () => {
    const neu = strom();
    anbieter().beitreten(neu.kanal);
    neu.empfangen(daten);
    neu.empfangen(verbindungText({ t: 'hallo', name: 'iPad 1', id: 'ipad-1', gastgeber: 'haupt' }));
    vi.advanceTimersByTime(0);
    expect(arten(neu)).toEqual(['anmelden', 'daten', 'uhr']);
    expect(gemerkt()).toEqual([abdruecke(datenLesen(roh))]);
    gesetzt.length = 0;
    const alt = strom();
    anbieter().beitreten(alt.kanal);
    alt.empfangen(verbindungText({ t: 'hallo', name: 'iPad 1', id: 'ipad-1', gastgeber: 'haupt' }));
    vi.advanceTimersByTime(0);
    expect(arten(alt)).toEqual(['anmelden', 'uhr']);
    expect(gemerkt()).toEqual(['alt']);
  });
});
