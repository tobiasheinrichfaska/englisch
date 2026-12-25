import { Ansage } from '../Ansage';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { fragmentAbraeumen } from '../../logic/navigation/zurueckSeite';
import { ausBase64url,ausFragment, base64url, einladungsLink, gleicheId } from '../../logic/netz/einladung';
import { platzCodeLesen } from '../../logic/netz/identitaet';
import { KEINE_ANTWORT, einmalLesen, nachFehlschlag, nurAktuell } from '../../logic/netz/beitritt';
import { kameraHinweis } from '../../logic/netz/kamera-hinweis';
import { qrBild } from '../../logic/netz/qr';
import { eigeneIdentitaet } from '../../io/identitaet';
import { kameraFehler, kameraFreigabe, scannerStarten } from '../../io/kamera';
import { MIKROFON_WEG, einladungHoeren, einladungsSender, mikrofonFehler, type Sender, type Ton } from '../../io/ton';
import { MAX_BYTES } from '../../logic/ton/modem';
import { sendezustand } from '../../logic/ton/sendezustand';
import { anbieten, antworten, beschreibungLesen, beschreibungPacken, neueId, type Kanal } from '../../io/netz';
import type { AppDaten } from '../../logic/uebungen/typen';
import { ausgewaehlt } from '../../logic/stunde/stunde';
import { beitrittBesteht, hinweisZuruecknehmen, phaseNach } from '../../logic/stunde/anzeige';
import { AmGeraet, GeraeteUndKinder } from '../stunde/GeraeteUndKinder';
import { UebungFuerAlle } from '../stunde/UebungFuerAlle';
import { useStunde, type Verbunden } from '../stunde/stunde';
import { langeWeg } from '../../logic/stunde/wiederzeiten';
import { useWiederaufnahme } from '../stunde/wiederaufnahme';
import { unterRand } from '../../logic/stunde/passung';
import { FARBE, hauptknopf, klein, knopf, ZIEL } from '../uebungen/stil';
import { abstandErreicht } from '../../logic/meldungen/meldungen';
import { hoerbar } from '../../logic/meldungen/wiederholung';
import { ohneTastenwiederholung, useSchrittSperre } from '../uebungen/entprellen';

/** The line of a „details“ opener: a 44 px tap target (24 px line + 2 × 10 px). */
const summe = (extra: CSSProperties): CSSProperties => ({ cursor: 'pointer', lineHeight: '24px', padding: '10px 0', ...extra });

/** A code that just failed is not read again from the camera this soon (it would fail again every frame). */
const NICHT_NOCHMAL_MS = 5000;

const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A QR code big enough to be read from another device's camera. */
function QrAnzeige({ text, beschriftung, breite = 520 }: { text: string; beschriftung: string; breite?: number }) {
  const bild = qrBild(text, 'L');
  return (
    <svg
      viewBox={`0 0 ${bild.seite} ${bild.seite}`}
      width={breite}
      height={breite}
      role="img"
      aria-label={beschriftung}
      shapeRendering="crispEdges"
      style={{ maxWidth: '100%', height: 'auto', background: '#fff', borderRadius: 8 }}
    >
      <rect width={bild.seite} height={bild.seite} fill="#fff" />
      <path d={bild.pfad} fill="#000" />
    </svg>
  );
}

/**
 * A live region that is mounted before its text arrives (a region inserted together with its text is often not
 * announced by screen readers); empty it takes no room (`Ansage`).
 */
export function StatusZeile({ text, style }: { text: string; style?: CSSProperties }) {
  return <Ansage style={{ margin: 0, fontSize: 16, color: FARBE.leise, ...style }}>{text}</Ansage>;
}

export function Textfeld({ wert, testid, name }: { wert: string; testid: string; name: string }) {
  // Said of this very text: a renewed code (the host was away) stands in the same field, and nobody copied that one.
  const [kopie, setKopie] = useState({ wert, text: '' });
  const rueckmeldung = kopie.wert === wert ? kopie.text : '';
  const [rueckmeldungNr, setRueckmeldungNr] = useState(0);
  const setRueckmeldung = (text: string) => {
    setKopie({ wert, text });
    setRueckmeldungNr((n) => n + 1);
  };
  const kopieren = () => {
    const zwischenablage = navigator.clipboard;
    if (!zwischenablage) return setRueckmeldung('Kopieren geht hier nicht – den Text markieren und selbst kopieren.');
    zwischenablage.writeText(wert).then(
      () => setRueckmeldung('Kopiert.'),
      () => setRueckmeldung('Kopieren hat nicht geklappt – den Text markieren und selbst kopieren.'),
    );
  };
  return (
    <details>
      <summary style={summe({ color: FARBE.leise })}>Code als Text</summary>
      <textarea readOnly value={wert} data-testid={testid} aria-label={name} rows={3} style={{ width: '100%', fontSize: 16, boxSizing: 'border-box' }} />
      <button type="button" style={{ ...klein, fontSize: 15 }} onClick={kopieren}>
        Kopieren
      </button>
      <StatusZeile text={rueckmeldung === '' ? '' : hoerbar(rueckmeldung, rueckmeldungNr)} />
    </details>
  );
}

/** The camera picture; every code it sees goes to `onText` until the parent closes it. */
function KameraScan({
  onText,
  onBereit,
  onFehler,
  breite = 520,
}: {
  onText: (text: string) => void;
  onBereit?: () => void;
  onFehler: (text: string) => void;
  breite?: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const rueckrufe = useRef({ onText, onBereit, onFehler });
  useEffect(() => {
    rueckrufe.current = { onText, onBereit, onFehler };
  });
  useEffect(() => {
    const weg = new AbortController();
    const el = video.current;
    if (!el) return;
    scannerStarten(el, (text) => rueckrufe.current.onText(text), weg.signal).then(
      () => {
        if (!weg.signal.aborted) rueckrufe.current.onBereit?.();
      },
      // A refusal after the page was left must not act (it would still open a lesson).
      (e: unknown) => {
        if (!weg.signal.aborted) rueckrufe.current.onFehler(kameraFehler(e));
      },
    );
    return () => weg.abort();
  }, []);
  return <video ref={video} muted playsInline aria-label="Kamerabild" style={{ width: '100%', maxWidth: breite, borderRadius: 8, background: '#000' }} />;
}

/**
 * One connection: its state, „Ping senden“ and what came back (both sides of the test). On the host, a device
 * whose connection ended shows its rejoin code („iPad 2 wieder aufnehmen“, wiederaufnahme.ts) while its place
 * stands ready: the iPad scans it and is back without showing an answer.
 */
function Verbindung({ v, onEntfernen, wiederLink }: { v: Verbunden; onEntfernen?: (() => void) | undefined; wiederLink?: string | undefined }) {
  const { ping } = useStunde();
  return (
    // A labelled group: when the connection ends or comes back without a press, its controls change and a focus on
    // one that went stays in this card (fokusRettung.ts).
    <div role="group" aria-label={`Verbindung: ${v.name}`} onKeyDownCapture={ohneTastenwiederholung} style={{ display: 'flex', flexDirection: 'column', gap: 8, border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 12 }}>
      {/* The card arrives with its first text: Ansage shows it only once the region is in the page. */}
      <Ansage style={{ margin: 0, fontSize: 22, color: v.getrennt ? FARBE.fehler : FARBE.gruen, fontWeight: 700 }}>
        {v.getrennt ? `Verbindung zu ${v.name} beendet` : `Verbunden mit ${v.name} ✓ (${v.weg})`}
      </Ansage>
      {v.getrennt && onEntfernen && wiederLink && (
        <>
          <p style={{ margin: 0, fontSize: 17 }}>
            <strong>{v.name} wieder aufnehmen:</strong> diesen Code mit {v.name} scannen (Kamera-App, oder in der App „Code scannen“) – {v.name}{' '}
            muss keine Antwort zeigen, die Kinder sitzen weiter dort. Kommt es von selbst zurück, verschwindet der Code.
          </p>
          <QrAnzeige text={wiederLink} beschriftung={`${v.name} wieder aufnehmen`} breite={300} />
          <Textfeld wert={wiederLink} testid={`wieder-link-${v.id}`} name={`Link zum Wiederaufnehmen von ${v.name} als Text`} />
        </>
      )}
      {v.getrennt && onEntfernen && (
        <>
          {!wiederLink && (
            <p style={{ margin: 0, fontSize: 16, color: FARBE.leise }}>
              Die Kinder bleiben an {v.name}: tritt es wieder bei (dieselbe Einladung wie für ein neues iPad), hat es seinen alten Platz.
            </p>
          )}
          <button type="button" data-fokus-nie="" style={{ ...klein, alignSelf: 'flex-start' }} onClick={onEntfernen}>
            {v.name} entfernen
          </button>
        </>
      )}
      <button
        type="button"
        style={{ ...klein, background: FARBE.gruen, color: '#fff', alignSelf: 'flex-start' }}
        disabled={v.getrennt}
        onClick={() => ping(v.id)}
      >
        Ping senden
      </button>
      <ul data-testid="netz-log" style={{ margin: 0, paddingLeft: 20, fontSize: 16 }}>
        {v.log.map((z, i) => (
          <li key={i}>{z}</li>
        ))}
      </ul>
    </div>
  );
}

type Einladung = {
  readonly id: Uint8Array;
  readonly link: string;
  readonly verbinden: (sdp: string) => Promise<Kanal>;
  readonly abbrechen: () => void;
};

/**
 * The host invites iPad after iPad (with a small QR code): the camera starts FIRST —
 * its permission lets the browser name its real WLAN address instead of a *.local name the WLAN
 * may not resolve — then the invitation shows; the camera keeps looking for answers, and after each
 * iPad the next invitation is ready at once. The iPads are numbered in the order they join.
 */
function Gastgeber({ daten, onBeendet, onGestartet }: { daten: AppDaten; onBeendet: () => void; onGestartet?: (() => void) | undefined }) {
  const stunde = useStunde();
  const wieder = useWiederaufnahme();
  const [kamera, setKamera] = useState<'startet' | 'an' | 'aus'>('startet');
  const [einladung, setEinladung] = useState<Einladung>();
  const [hinweis, setHinweis] = useState<string>();
  /** Why this device's camera is off. Apart from `hinweis`, whose text changes: it holds as long as the page is open. */
  const [kameraGrund, setKameraGrund] = useState<string>();
  const [eingabe, setEingabe] = useState('');
  const [verbindet, setVerbindet] = useState(false);
  const [entfernt, setEntfernt] = useState('');
  // Double-tap guard (the app's stamp, ui/uebungen/entprellen.ts) of the removals and the end of the lesson on this page:
  // „… entfernen“ here, ✕ in „Geräte und Kinder“, „Ja, Stunde beenden“.
  const schrittFrei = useSchrittSperre();
  const aktuell = useRef<Einladung | undefined>(undefined);
  const gelesen = useRef(new Set<string>());
  const [beendenFragen, setBeendenFragen] = useState(false);
  // The question is new elements: focus goes to the safe „Nein“ when it opens, and back to the opener when „Nein“ closes it.
  const beendenNein = useRef<HTMLButtonElement>(null);
  const beendenKnopf = useRef<HTMLButtonElement>(null);
  const nachNein = useRef(false);
  useEffect(() => {
    if (beendenFragen) beendenNein.current?.focus({ preventScroll: true });
    else if (nachNein.current) {
      nachNein.current = false;
      beendenKnopf.current?.focus({ preventScroll: true });
    }
  }, [beendenFragen]);
  const [abgewaehlt, setAbgewaehlt] = useState<ReadonlySet<string>>(new Set());
  const stand = stunde.sitzung?.rolle === 'gastgeber' ? stunde.sitzung.stand : undefined;

  /** The page was left: an invitation still being made is closed again, none is started. */
  const weg = useRef(false);
  const [einladungFehlt, setEinladungFehlt] = useState(false);
  /** `hinweisBehalten`: after a failed answer the reason stays next to the fresh invitation. */
  const neueEinladung = async (hinweisBehalten = false) => {
    if (weg.current) return;
    setEinladung(undefined);
    setEinladungFehlt(false);
    if (!hinweisBehalten) setHinweis(undefined);
    try {
      const angebot = await anbieten();
      const id = neueId();
      const link = einladungsLink(window.location.href, await beschreibungPacken('angebot', id, angebot.sdp));
      if (weg.current) {
        angebot.abbrechen();
        return;
      }
      aktuell.current ={ id, link, verbinden: angebot.verbinden, abbrechen: angebot.abbrechen };
      setEinladung(aktuell.current);
    } catch (e) {
      setHinweis(meldung(e));
      setEinladungFehlt(true);
    }
  };
  const gestartet = useRef(false);
  const kameraEntschieden = (an: boolean, fehler?: string) => {
    setKamera(an ? 'an' : 'aus');
    setKameraGrund(kameraHinweis(fehler));
    if (!gestartet.current) {
      gestartet.current = true;
      stunde.eroeffnen();
      void neueEinladung();
      // The rejoin codes too: made now, with the camera on, they name this device's real address.
      wieder.bereitstellen(an);
    }
  };
  // The invitation also as sound, round and round, for an iPad that listens instead of scanning.
  const ton = useRef<Sender>(undefined);
  const [tonAn, setTonAn] = useState(false);
  const tonBytes = einladung && ausFragment(einladung.link);
  const tonZustand = sendezustand(tonAn, tonBytes, einladungFehlt);
  /** The last „Der Ton ließ sich nicht starten …“: the next tap on the sound button takes it back. */
  const tonHinweis = useRef<string>(undefined);
  const tonSchalten = () => {
    setHinweis(hinweisZuruecknehmen(tonHinweis.current));
    if (ton.current) {
      ton.current.stop();
      ton.current = undefined;
      setTonAn(false);
      return;
    }
    try {
      ton.current = einladungsSender();
      setTonAn(true);
    } catch (e) {
      tonHinweis.current = `Der Ton ließ sich nicht starten: ${meldung(e)}`;
      setHinweis(tonHinweis.current);
    }
  };
  const einladungsText = einladung?.link;
  useEffect(() => {
    // A new invitation (the one before is used up) is what plays from now on.
    const bytes = einladungsText ? ausFragment(einladungsText) : undefined;
    ton.current?.spielen(bytes && bytes.length <= MAX_BYTES ? bytes : undefined);
  }, [einladungsText, tonAn]);
  useEffect(
    () => () => {
      ton.current?.stop();
      ton.current = undefined;
    },
    [],
  );
  // Leaving the page drops only the open invitation — the connections stay in the lesson (StundeKontext).
  useEffect(() => {
    weg.current = false;
    return () => {
      weg.current = true;
      aktuell.current?.abbrechen();
    };
  }, []);

  // The open invitation holds the addresses of the moment it was made: after a long sleep or a WLAN switch
  // (like the rejoin places, wiederaufnahme.ts) it is made anew — unless an answer is being read just now.
  useEffect(() => {
    let verstecktSeit: number | undefined;
    const neu = () => {
      if (!aktuell.current || !gestartet.current) return;
      aktuell.current.abbrechen();
      aktuell.current = undefined;
      void neueEinladung();
    };
    const sichtbar = () => {
      if (document.visibilityState === 'hidden') {
        verstecktSeit ??= Date.now();
        return;
      }
      if (langeWeg(verstecktSeit, Date.now())) neu();
      verstecktSeit = undefined;
    };
    document.addEventListener('visibilitychange', sichtbar);
    window.addEventListener('online', neu);
    return () => {
      document.removeEventListener('visibilitychange', sichtbar);
      window.removeEventListener('online', neu);
    };
  }, []);

  /** False when the text could not be looked at (no open invitation): the camera may read it again. */
  const antwortEinlesen = async (text: string): Promise<boolean> => {
    const e = aktuell.current;
    if (!e || verbindet) return false;
    const bytes = ausBase64url(text.trim());
    const n = bytes ? await beschreibungLesen(bytes) : undefined;
    if (!n || n.art !== 'antwort' || !gleicheId(n.id, e.id)) {
      setHinweis(KEINE_ANTWORT);
      return true;
    }
    aktuell.current = undefined;
    setEinladung(undefined); // used up: neither shown nor played any more
    setVerbindet(true);
    setHinweis(undefined);
    let gescheitert = false;
    try {
      const kanal = await e.verbinden(n.sdp);
      stunde.aufnehmen(kanal);
      setEingabe('');
    } catch (err) {
      gescheitert = true;
      setHinweis(nachFehlschlag(meldung(err)));
    } finally {
      setVerbindet(false);
      void neueEinladung(gescheitert); // the next iPad gets a fresh invitation at once
    }
    return true;
  };

  return (
    <>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 18, lineHeight: 1.5 }}>
        <li>Auf dem iPad diesen Code mit der Kamera scannen und „Beitreten ▶“ tippen (oder in der App oben „Per QR aufnehmen“ › „Beitreten“).</li>
        <li>Das iPad zeigt seine Antwort – sie vor die Kamera dieses Geräts halten.</li>
        <li>Verbunden? Dann gleich das nächste iPad: hier steht schon der neue Code.</li>
        <li>
          Ein iPad, das getrennt wurde oder neu geladen hat, kommt meist von selbst zurück. Sonst steht unten sein Code „iPad 2 wieder
          aufnehmen“ – nur scannen, keine Antwort. Geht auch das nicht: mit der Einladung wieder beitreten, es bekommt seinen alten Platz.
        </li>
      </ol>
      <details>
        <summary style={summe({ fontSize: 18 })}>Damit die Verbindung hält</summary>
        <ul style={{ margin: '8px 0 0', paddingLeft: 22, fontSize: 16, lineHeight: 1.5 }}>
          <li>
            iPads: „Automatische Sperre“ für die Stunde auf „Nie“ (Einstellungen › Anzeige &amp; Helligkeit); die App nicht verlassen – am
            sichersten mit „Geführter Zugriff“. Ein gesperrtes iPad oder Safari im Hintergrund verliert die Verbindung.
          </li>
          <li>Dieses Gerät: am Strom, Bildschirm an, diese Seite im Vordergrund – im Ruhezustand verlieren alle iPads die Verbindung.</li>
          <li>Ist die App auf einem iPad installiert: dort in der App scannen („Per QR aufnehmen“ › „Beitreten“) – die Kamera-App öffnet Safari, und Safari kennt die Stunde der App nicht.</li>
          <li>Alle Geräte im selben WLAN lassen; ein Wechsel des WLANs trennt.</li>
        </ul>
      </details>
      <Ansage style={{ margin: 0, fontSize: 18 }}>{kamera === 'startet' ? 'Kamera wird gestartet – bitte erlauben …' : null}</Ansage>
      <Ansage style={{ margin: 0, fontSize: 18 }}>{verbindet ? 'Verbinde …' : null}</Ansage>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {/* A labelled group: a focus on the code text or „Kopieren“ goes here when the invitation is replaced without a
            press (fokusRettung.ts), and the sound button below stays, so its focus stays. */}
        <div role="group" aria-label="Einladung" style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {einladung ? (
            <>
              <QrAnzeige text={einladung.link} beschriftung="Einladung" breite={420} />
              <span style={{ color: FARBE.leise }}>Einladung für das {stunde.naechste}. iPad</span>
              <Textfeld wert={einladung.link} testid="einladung-link" name="Einladungslink als Text" />
            </>
          ) : (
            kamera !== 'startet' &&
            (einladungFehlt ? (
              <button type="button" style={knopf} onClick={() => void neueEinladung()}>
                Noch einmal
              </button>
            ) : (
              <p style={{ margin: 0 }}>Einladung wird vorbereitet …</p>
            ))
          )}
          {/* Outside the invitation: it stays while a used-up invitation is replaced (after each iPad, after a sleep), so
              its focus is kept; the sound plays the next invitation as soon as there is one. */}
          {kamera !== 'startet' && (
            <>
              <button type="button" style={{ ...knopf, alignSelf: 'flex-start' }} onClick={tonSchalten}>
                {tonAn ? '🔇 Ton aus' : '🔊 Einladung als Ton senden'}
              </button>
              <Ansage style={{ margin: 0, fontSize: 16, color: FARBE.leise }}>
                {tonZustand === 'laeuft'
                  ? 'Der Ton läuft in Schleife. Auf dem iPad „Beitreten“ › „Mit dem Mikrofon hören“. Laut genug stellen.'
                  : tonZustand === 'wartet'
                    ? 'Noch kein Ton: Er startet, sobald es eine Einladung gibt („Noch einmal“).'
                    : null}
              </Ansage>
              <Ansage rolle="alert" style={{ margin: 0, fontSize: 16, color: FARBE.fehler }}>
                {tonZustand === 'zuLang' ? 'Diese Einladung ist für den Ton zu lang – bitte den Code scannen.' : null}
              </Ansage>
            </>
          )}
        </div>
        {kamera !== 'aus' && (
          <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <KameraScan
              breite={360}
              onBereit={() => kameraEntschieden(true)}
              onFehler={(text) => kameraEntschieden(false, text)}
              onText={(text) => void einmalLesen(gelesen.current, text, antwortEinlesen)}
            />
            <span style={{ color: FARBE.leise }}>Hier die Antwort des iPads vor die Kamera halten.</span>
          </div>
        )}
      </div>
      <details open={kamera === 'aus'}>
        <summary style={summe({ fontSize: 18 })}>Antwort als Text einfügen</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          <textarea value={eingabe} onChange={(e) => setEingabe(e.target.value)} rows={2} data-testid="antwort-eingabe" aria-label="Antwort des iPads" style={{ fontSize: 16, minHeight: ZIEL }} />
          <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start' }} onClick={() => void antwortEinlesen(eingabe)}>
            Verbinden
          </button>
        </div>
      </details>
      {/* A region of its own: said once, not again at every new invitation, and not wiped by one (R105-T1). */}
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
        {kameraGrund}
      </Ansage>
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
        {hinweis}
      </Ansage>
      <StatusZeile text={entfernt} style={{ fontSize: 18 }} />
      {stunde.verbunden.map((v) => {
        const code = v.getrennt ? wieder.codes.get(v.id) : undefined;
        return (
          <Verbindung
            key={v.id}
            v={v}
            onEntfernen={() => {
              // The next card's „… entfernen“ moves under the finger: a double tap removed two iPads.
              if (!schrittFrei(true)) return;
              stunde.geraetEntfernen(v.id);
              setEntfernt(`${v.name} entfernt.`);
            }}
            wiederLink={code && einladungsLink(window.location.href, code)}
          />
        );
      })}
      <GeraeteUndKinder abgewaehlt={abgewaehlt} onAbgewaehlt={setAbgewaehlt} />
      <UebungFuerAlle daten={daten} kinder={stand ? ausgewaehlt(stand, abgewaehlt) : []} {...(onGestartet ? { onGestartet } : {})} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', borderTop: `2px solid ${FARBE.rand}`, paddingTop: 14 }}>
        {beendenFragen ? (
          <>
            <span role="alert" style={{ fontSize: 18 }}>Die Stunde auf allen Geräten beenden? Kinder und Plätze werden vergessen.</span>
            {/* Can sit where „Stunde beenden“ was: the second tap of a double tap on that one must not end the lesson. */}
            <button type="button" data-fokus-nie="" style={knopf} onClick={() => { if (!schrittFrei(true)) return; aktuell.current?.abbrechen(); aktuell.current = undefined; stunde.stundeBeenden(); onBeendet(); }}>
              Ja, Stunde beenden
            </button>
            <button ref={beendenNein} type="button" style={knopf} onClick={() => { nachNein.current = true; setBeendenFragen(false); }}>
              Nein
            </button>
          </>
        ) : (
          <button ref={beendenKnopf} type="button" data-fokus-nie="" style={knopf} onClick={() => { schrittFrei(false); setBeendenFragen(true); }}>
            Stunde beenden
          </button>
        )}
      </div>
    </>
  );
}

/**
 * An iPad joins (it scans the host's code and lands in the lesson): mostly the
 * camera app opens the invitation link, and one tap on „Beitreten ▶“ turns the camera on — that permission
 * lets Safari name the iPad's real WLAN address instead of a *.local name the WLAN may not resolve.
 * Or in the app it scans the code with its own camera. Either way it answers with a small code and waits
 * until the host has read it. A rejoin code („iPad 2 wieder aufnehmen“) needs neither the camera
 * nor an answer: the iPad takes the place the host keeps for it, at once.
 */
function Beitreten({ eingeladen, scannen }: { eingeladen?: Uint8Array | undefined; scannen?: boolean | undefined }) {
  const stunde = useStunde();
  const wieder = useWiederaufnahme();
  const schonDabei = stunde.verbunden.length > 0 && beitrittBesteht(stunde.verbunden, stunde.ausweis);
  // The page came with a rejoin code — used once: back on this page later (the lesson went on) it is spent.
  const wiederCode = !schonDabei && eingeladen && platzCodeLesen(eingeladen) ? eingeladen : undefined;
  // „Code scannen“ of „Wieder in die Stunde?“: the camera at once, also when the connection ended without a reload
  // (its entries are kept as `getrennt`, which else shows „Wieder beitreten“ — a second tap for the same thing).
  const sofortScannen = !!scannen && !stunde.sitzung && !eingeladen;
  const [phase, setPhase] = useState<'bereit' | 'scannen' | 'hoeren' | 'warten' | 'wieder' | 'antwort' | 'verbunden' | 'fehler'>(
    sofortScannen ? 'scannen' : schonDabei ? 'verbunden' : wiederCode ? 'wieder' : eingeladen ? 'bereit' : 'scannen',
  );
  const [code, setCode] = useState('');
  const [fehler, setFehler] = useState<string>();
  const [ohneKamera, setOhneKamera] = useState(false);
  const laeuft = useRef(schonDabei && !sofortScannen);
  const fehlgeschlagen = useRef<{ text: string; von: number }>(undefined);
  /** The running attempt's number and how to give its connection up („Noch einmal scannen“). */
  const versuch = useRef(0);
  /** The camera hold of an answer still being made, so leaving the page can release it. */
  const freigabeHalten = useRef<{ stop(): void }>(undefined);
  const aufgeben = useRef<() => void>(undefined);

  /** A rejoin code, scanned or from the link: back into the old place — true when it worked. */
  const wiederAnnehmen = async (bytes: Uint8Array, inDerApp: boolean): Promise<boolean> => {
    try {
      await wieder.mitCode(bytes);
      fragmentAbraeumen(window);
      setFehler(undefined);
      setPhase('verbunden');
      return true;
    } catch (e) {
      laeuft.current = false;
      setFehler(meldung(e));
      setPhase(inDerApp ? 'scannen' : 'fehler');
      return false;
    }
  };
  // The camera app opened a rejoin code: no tap needed (no camera, no answer to show).
  const wiederGestartet = useRef(false);
  useEffect(() => {
    if (!wiederCode || wiederGestartet.current) return;
    wiederGestartet.current = true;
    laeuft.current = true;
    void wiederAnnehmen(wiederCode, false);
  });

  /**
   * The invitation read (scanned or from the link): answer it with the camera on, then wait for the host.
   * False when the code was no invitation at all.
   */
  const annehmen = async (bytes: Uint8Array, freigeben: () => Promise<{ stop(): void }> = kameraFreigabe): Promise<boolean> => {
    let freigabe: { stop(): void } | undefined;
    const nr = (versuch.current += 1);
    try {
      freigabe = await freigeben();
      freigabeHalten.current = freigabe;
      if (nr !== versuch.current) {
        // The page was left while the camera was being asked for.
        freigabe.stop();
        return true;
      }
      setOhneKamera(false);
    } catch {
      setOhneKamera(true); // the answer still goes out — it works where the WLAN resolves *.local names
    }
    const n = await beschreibungLesen(bytes);
    if (!n || n.art !== 'angebot') {
      freigabe?.stop();
      laeuft.current = false;
      setFehler('Das ist keine Einladung von „QR aufnehmen“.');
      setPhase(eingeladen ? 'fehler' : 'scannen');
      return false;
    }
    try {
      // With this iPad's identity in the answer the host can let it back in later without any code from it.
      const a = await antworten(n.sdp, await eigeneIdentitaet());
      freigabe?.stop(); // the address is in the answer now
      if (nr !== versuch.current) {
        a.abbrechen(); // the page was left meanwhile
        return true;
      }
      setCode(base64url(await beschreibungPacken('antwort', n.id, a.sdp)));
      setFehler(undefined);
      aufgeben.current = a.abbrechen;
      setPhase('antwort');
      const kanal = await nurAktuell(() => nr === versuch.current, a.verbunden());
      if (!kanal) return true;
      stunde.beitreten(kanal);
      aufgeben.current = undefined; // joined: leaving the page must not close the live connection
      // The invitation is used up: a reload must ask „Wieder in die Stunde?“, not answer it again.
      fragmentAbraeumen(window);
      setPhase('verbunden');
    } catch (e) {
      freigabe?.stop();
      setFehler(meldung(e));
      setPhase('fehler');
    }
    return true;
  };
  /** „Beitreten ▶“ for the invitation the page came with (the camera app's link). */
  const einladungAnnehmen = () => {
    if (!eingeladen || laeuft.current) return;
    laeuft.current = true;
    setPhase('warten');
    void annehmen(eingeladen);
  };
  // Listening for the invitation instead of scanning it. The microphone stays on until the answer is made:
  // like the camera, it lets the browser name the iPad's real WLAN address.
  const horchen = useRef<Ton>(undefined);
  const hoerNr = useRef(0);
  const [gehoert, setGehoert] = useState({ teile: 0, gesamt: 0, laut: 0 });
  const mikrofonAus = () => {
    hoerNr.current += 1;
    horchen.current?.stop();
    horchen.current = undefined;
  };
  useEffect(
    () => () => {
      hoerNr.current += 1;
      horchen.current?.stop();
      // A pending answer must not join this iPad later, unseen, nor keep a connection or the camera alive.
      versuch.current += 1;
      aufgeben.current?.();
      freigabeHalten.current?.stop();
    },
    [],
  );
  useEffect(() => {
    if (phase !== 'verbunden') return;
    hoerNr.current += 1;
    horchen.current?.stop();
    horchen.current = undefined;
  }, [phase]);
  const hoeren = () => {
    laeuft.current = true;
    const nr = (hoerNr.current += 1);
    let fertig = false;
    setFehler(undefined);
    setGehoert({ teile: 0, gesamt: 0, laut: 0 });
    setPhase('hoeren');
    const mikrofonWeg = () => {
      // Once the invitation is heard, a microphone that goes no longer matters.
      if (nr !== hoerNr.current || fertig) return;
      mikrofonAus();
      laeuft.current = false;
      setFehler(MIKROFON_WEG);
      setPhase('fehler');
    };
    einladungHoeren((stand, laut) => {
      if (nr !== hoerNr.current || fertig) return;
      setGehoert({ teile: stand.teile, gesamt: stand.gesamt, laut });
      if (!stand.nachricht) return;
      fertig = true;
      setPhase('warten');
      void annehmen(stand.nachricht, async () => {
        setOhneKamera(false);
        return { stop: mikrofonAus };
      });
    }, mikrofonWeg).then(
      (t) => {
        if (nr !== hoerNr.current) t.stop();
        else horchen.current = t;
      },
      (e: unknown) => {
        if (nr !== hoerNr.current) return;
        laeuft.current = false;
        setFehler(mikrofonFehler(e));
        setPhase('fehler');
      },
    );
  };
  // A still pending answer is dropped once the iPad is in the lesson (rejoin worked): it must not join a second time.
  const inStunde = stunde.sitzung?.rolle === 'geraet';
  useEffect(() => {
    if (!inStunde) return;
    versuch.current += 1;
    aufgeben.current?.();
    aufgeben.current = undefined;
  }, [inStunde]);
  // Back by itself (a retry, a way back) while the camera was on: the camera view goes (adjusted while rendering).
  if (phaseNach(phase, inStunde) !== phase) {
    setPhase('verbunden');
    setFehler(undefined);
  }
  // The lesson ended (or this iPad was sent away) and no place is kept: nothing to rejoin, so a fresh join page.
  if (phase === 'verbunden' && !stunde.sitzung && stunde.verbunden.length > 0 && !schonDabei) setPhase('scannen');
  // The camera is on: no code is being worked on, whichever way led here. Tied to the phase that is shown — a value of
  // the render pass that calls `setPhase` above never reaches an effect (React drops that pass), so the iPad stayed
  // „busy“ since its earlier join and read no code (R98-S1).
  useLayoutEffect(() => {
    if (phase === 'scannen') laeuft.current = false;
  }, [phase]);
  const name = stunde.sitzung?.rolle === 'geraet' ? stunde.sitzung.name : undefined;
  // Joined before, now out of the lesson (connection ended): scan again — the host gives the old place back.
  const getrennt = phase === 'verbunden' && !stunde.sitzung;
  const nochmal = () => {
    laeuft.current = false;
    setFehler(undefined);
    setPhase('scannen');
  };
  // The host never read the answer, or could not use it: give this one up and scan the new invitation.
  const nochmalScannen = () => {
    versuch.current += 1;
    aufgeben.current?.();
    nochmal();
  };

  return (
    <>
      {stunde.ausweis && !stunde.sitzung && (
        <p role="status" style={{ margin: 0, fontSize: 20 }}>
          Dieses iPad war „{stunde.ausweis.name}“ in der Stunde: Nach dem Beitreten hat es wieder diesen Namen, und seine Kinder sitzen
          wieder hier.
        </p>
      )}
      <Ansage style={{ margin: 0, fontSize: 20 }}>
        {/* Why the last lesson let this iPad go („… beendet“, „entfernt“, „voll“): news only (`meldungFrisch`), as at
            the wheel — beside a later invitation it is no word of that one (R71-T1). */}
        {['bereit', 'scannen', 'fehler'].includes(phase) && !schonDabei && stunde.meldungFrisch && stunde.meldung ? stunde.meldung : null}
      </Ansage>
      {phase === 'bereit' && (
        <>
          <p style={{ margin: 0, fontSize: 20 }}>Das Lehrergerät lädt dieses iPad in die Stunde ein.</p>
          <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start' }} onClick={einladungAnnehmen}>
            Beitreten ▶
          </button>
          <p style={{ margin: 0, color: FARBE.leise }}>
            Fragt das iPad nach der Kamera: bitte erlauben – damit findet es das Lehrergerät im WLAN.
          </p>
        </>
      )}
      {phase === 'scannen' && (
        <>
          <p style={{ margin: 0, fontSize: 20 }}>Die Kamera auf den Code des Lehrergeräts halten.</p>
          <KameraScan
            onText={(text) => {
              const bytes = ausFragment(text);
              const zuletzt = fehlgeschlagen.current;
              if (!bytes || laeuft.current || (zuletzt?.text === text && !abstandErreicht(zuletzt.von, Date.now(), NICHT_NOCHMAL_MS))) return;
              laeuft.current = true;
              setFehler(undefined); // why the code before did not work is no word of this one
              if (platzCodeLesen(bytes)) {
                setPhase('wieder');
                void wiederAnnehmen(bytes, true).then((ok) => {
                  if (!ok) fehlgeschlagen.current = { text, von: Date.now() };
                });
                return;
              }
              setPhase('warten');
              // A code that is no invitation would else be read again at once, round and round.
              void annehmen(bytes).then((ok) => {
                if (!ok) fehlgeschlagen.current = { text, von: Date.now() };
              });
            }}
            onFehler={(text) => {
              setFehler(`${text} Alternativ den Code mit der Kamera-App des iPads scannen.`);
              setPhase('fehler');
            }}
          />
          <button type="button" style={{ ...knopf, alignSelf: 'flex-start' }} onClick={hoeren}>
            🎤 Mit dem Mikrofon hören
          </button>
        </>
      )}
      {phase === 'hoeren' && (
        <>
          <p style={{ margin: 0, fontSize: 20 }}>
            Das Mikrofon hört zu. Auf dem Lehrergerät „🔊 Einladung als Ton senden“ antippen und das iPad in die Nähe halten.
          </p>
          <p role="status" style={{ margin: 0, fontSize: 20 }}>
            {gehoert.gesamt > 0
              ? `Gehört: ${gehoert.teile} von ${gehoert.gesamt} Teilen`
              : gehoert.laut > 0.01
                ? 'Ton kommt an – noch keine Einladung erkannt.'
                : 'Noch nichts gehört.'}
          </p>
          <button
            type="button"
            style={{ ...knopf, alignSelf: 'flex-start' }}
            onClick={() => {
              mikrofonAus();
              nochmal();
            }}
          >
            Abbrechen – lieber mit der Kamera
          </button>
        </>
      )}
      {/* `margin` stays the paragraph's own (1em) while there is text, as before. */}
      <Ansage style={{ fontSize: 20 }}>
        {phase === 'warten' ? 'Antwort wird vorbereitet …' : phase === 'wieder' ? 'Verbinde wieder mit dem Lehrergerät …' : null}
      </Ansage>
      {phase === 'antwort' && (
        <>
          <p style={{ margin: 0, fontSize: 20 }}>Diesen Code vor die Kamera des Lehrergeräts halten:</p>
          <QrAnzeige text={code} beschriftung="Antwort" />
          <Textfeld wert={code} testid="antwort-text" name="Antwortcode als Text" />
          {ohneKamera && (
            <p data-testid="ohne-kamera" style={{ margin: 0, color: FARBE.fehler, fontSize: 17 }}>
              Ohne Kamera findet das iPad das Lehrergerät im WLAN vielleicht nicht. Klappt es nicht: die Kamera für diese Seite
              erlauben und den Code des Lehrergeräts noch einmal scannen.
            </p>
          )}
          <p role="status" style={{ margin: 0, color: FARBE.leise }}>
            Warte, bis das Lehrergerät die Antwort gelesen hat …
          </p>
          <button type="button" style={{ ...knopf, alignSelf: 'flex-start' }} onClick={nochmalScannen}>
            Noch einmal scannen
          </button>
        </>
      )}
      <Ansage style={{ margin: 0, fontSize: 20 }}>{getrennt && wieder.verbindet ? 'Verbinde wieder mit dem Lehrergerät …' : null}</Ansage>
      {getrennt && !wieder.verbindet && (
        <>
          <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 20 }}>
            {stunde.meldung ? `${stunde.meldung} ${wieder.hinweis ?? ''}` : null}
          </Ansage>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" style={hauptknopf} onClick={nochmal}>
              Wieder beitreten
            </button>
            {wieder.kannVersuchen && (
              <button type="button" style={knopf} onClick={wieder.versuchen}>
                Noch einmal versuchen
              </button>
            )}
          </div>
          <p style={{ margin: 0, color: FARBE.leise }}>
            „Wieder beitreten“ öffnet die Kamera: den Code „{stunde.ausweis?.name ?? 'iPad'} wieder aufnehmen“ auf dem Lehrergerät scannen – oder
            die Einladung.
          </p>
        </>
      )}
      {phase === 'verbunden' && !getrennt && (
        <>
          {name && <p style={{ margin: 0, fontSize: 20 }}>Dieses Gerät heißt jetzt „{name}“.</p>}
          {stunde.verbunden.map((v) => (
            <Verbindung key={v.id} v={v} />
          ))}
          {name && <AmGeraet />}
        </>
      )}
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 20 }}>
        {fehler}
      </Ansage>
      {phase === 'fehler' && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" style={knopf} onClick={nochmal}>
            Noch einmal von vorn
          </button>
          <button type="button" style={knopf} onClick={hoeren}>
            🎤 Mit dem Mikrofon hören
          </button>
        </div>
      )}
    </>
  );
}

/**
 * „Per QR aufnehmen“ — the lesson across several devices: the host invites iPad after
 * iPad, each iPad joins with its camera and answers with a small code the host's camera reads; then every
 * device seats its children, and the host starts an exercise for all.
 */
export function NetzSeite({
  daten,
  eingeladen,
  scannen,
  onZurueck,
  onMeldungen,
  onGestartet,
}: {
  daten: AppDaten;
  eingeladen?: Uint8Array | undefined;
  /** Opened by „Code scannen“ of „Wieder in die Stunde?“: an iPad out of its lesson starts with the camera. */
  scannen?: boolean | undefined;
  onZurueck: () => void;
  /** The host started a task from here: its view takes over, also when this page was opened from another task. */
  onGestartet?: () => void;
  /** „Gemeldete Aussprachen“ (Klingt falsch?) of this device — on the teacher's device also the iPads'. */
  onMeldungen?: () => void;
}) {
  const { sitzung, ausweis, meldung, meldungFrisch, stundeBeenden } = useStunde();
  // The page's own page changes ask the step guard: „← Zurück zum Rad“ sits where „← Zurück“ of the reports does, so a
  // double tap there went back two pages. (The wheel's „Per QR aufnehmen“ and „iPad aufnehmen“ do not stamp: the
  // buttons under them here only choose a role or open a list; the removals lie far below and ask the guard.)
  const schrittFrei = useSchrittSperre();
  const zuRolle = (neu: 'gastgeber' | 'beitreten') => {
    if (schrittFrei(true)) setRolle(neu);
  };
  // Back on the page during a lesson: straight to its view, never a second lesson; an iPad with an old
  // place in a lesson straight to joining.
  const [rolle, setRolle] = useState<'wahl' | 'gastgeber' | 'beitreten'>(
    sitzung?.rolle === 'gastgeber' ? 'gastgeber' : sitzung?.rolle === 'geraet' || eingeladen || ausweis ? 'beitreten' : 'wahl',
  );
  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        // A scroll container has its own touch behaviour: the root's 'manipulation' does not reach inside it.
        touchAction: 'manipulation',
        background: '#fff',
        color: FARBE.text,
        fontFamily: 'system-ui, sans-serif',
        padding: `16px 16px ${unterRand(40)}`,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <button type="button" style={{ ...klein, fontSize: 16 }} onClick={() => { if (schrittFrei(true)) onZurueck(); }}>
            ← Zurück zum Rad
          </button>
          {onMeldungen && (
            <button type="button" style={{ ...klein, fontSize: 16 }} onClick={() => { if (schrittFrei(true)) onMeldungen(); }}>
              ⚑ Gemeldete Aussprachen
            </button>
          )}
        </div>
        <h1 style={{ margin: 0, fontSize: 30 }}>{rolle === 'gastgeber' ? 'Einladen' : rolle === 'beitreten' ? 'Beitreten' : 'Gerät aufnehmen'}</h1>
        <p style={{ margin: 0, color: FARBE.leise }}>Eine Stunde auf mehreren Geräten, ohne Server – alle im selben WLAN.</p>
        {/* Back on the page after the lesson ended under a task (its invitation used up): what the lesson said
            („Das Lehrergerät hat die Stunde beendet.“) stands here too, as on the join page and at the wheel — and,
            as at the wheel, only while it is news (`meldungFrisch`): opened an hour later, the page says nothing old. */}
        {rolle === 'wahl' && <Ansage style={{ margin: 0, fontSize: 20 }}>{sitzung || !meldungFrisch ? null : meldung}</Ansage>}
        {rolle === 'wahl' && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" style={hauptknopf} onClick={() => zuRolle('gastgeber')}>
              Einladen (Lehrergerät)
            </button>
            <button type="button" style={hauptknopf} onClick={() => zuRolle('beitreten')}>
              Beitreten (iPad)
            </button>
          </div>
        )}
        {/* Never by itself: it may be the real lesson, and the link opened on the wrong device. */}
        {rolle === 'gastgeber' && eingeladen && sitzung?.rolle === 'gastgeber' && (
          <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 8, border: `2px solid ${FARBE.fehler}`, borderRadius: 14, padding: 12 }}>
            <p style={{ margin: 0, fontSize: 20 }}>
              Dieses Gerät leitet selbst eine Stunde und tritt deshalb der Einladung nicht bei. Beim Beenden werden ihre Kinder und Plätze
              vergessen.
            </p>
            <button
              type="button"
              data-fokus-nie=""
              style={{ ...knopf, alignSelf: 'flex-start' }}
              onClick={() => {
                if (!schrittFrei(true)) return;
                stundeBeenden();
                setRolle('beitreten');
              }}
            >
              Eigene Stunde beenden und beitreten
            </button>
          </div>
        )}
        {rolle === 'gastgeber' && <Gastgeber daten={daten} onBeendet={() => setRolle('wahl')} onGestartet={onGestartet} />}
        {/* A labelled group: when a step of joining follows by itself (the invitation heard, the answer taken), a focus on
            a control that went stays here, not at the top of the page (fokusRettung.ts). */}
        {rolle === 'beitreten' && (
          <div role="group" aria-label="Beitreten" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Beitreten eingeladen={eingeladen} scannen={scannen} />
          </div>
        )}
      </div>
    </main>
  );
}
