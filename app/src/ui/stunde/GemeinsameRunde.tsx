import { Ansage } from '../Ansage';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { anhalten, beimAbspielen, ortSetzen, vorlesen, vorlesenFehler } from '../../io/vorlesen';
import { dranZeile, hinweisZuruecknehmen, ichTue, kartenVerborgen, meldungZu, offenFuer } from '../../logic/stunde/anzeige';
import { rundenLevel, zuhoerenMoeglich } from '../../logic/stunde/ablauf';
import { aufgabeName, aufgabeVon, dranBei, geraeteDerAufgabe, istGastgeber, leserBei, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { uebungMitId } from '../../logic/uebungen/menue';
import { gespraechAnweisung, kartenStand, rundenSchritte, verbBei, zufall, type KartenStand } from '../../logic/uebungen/runde';
import type { AppDaten, RundenLevel, Token } from '../../logic/uebungen/typen';
import { KlingtFalsch } from '../meldungen/KlingtFalsch';
import { KartenAnsicht } from '../uebungen/Runde';
import { GespraechVerlauf } from '../uebungen/GespraechVerlauf';
import { WahlKarte } from '../uebungen/WahlKarte';
import { FARBE, LEVEL_GEWAEHLT, NAME_UMBRUCH, NUR_VORLESEN, ZIEL, hauptknopf, knopf, kopfknopf } from '../uebungen/stil';
import { Fuss } from './Fuss';
import { ohneTastenwiederholung, useSchrittSperre } from '../uebungen/entprellen';
import { VersionHinweis } from './VersionHinweis';
import { abdruecke, andereKarten, schrittFehlt, unterRand } from '../../logic/stunde/passung';
import { endeDurchMeinenTipp } from './fussTipp';
import { RundenRollen } from './RundenRollen';
import { Steuerung } from './Steuerung';
import { useStunde } from './stunde';
import { WeitereAufgabe } from './WeitereAufgabe';
import { hoerbar } from '../../logic/meldungen/wiederholung';


/**
 * One step of the shared round as this device shows it. The child whose turn it is sees the card and can
 * hear it (MP3, with headphones); with „Erst zuhören“ the other devices show only the
 * picture and „Hör zu – Mia ist dran“ until „Vorgelesen ✓“ — then every device shows the text at once
 * (no separate uncovering). The teacher's device sees what the reader sees. With „Schnappen“ every device of the
 * task sees a card nobody has yet (the children see what comes). Hidden words stay on this
 * device; the step itself, the turns and the choices come from the host.
 */
/**
 * The end of the round. The bottom bar is gone, so the focus would be on the page: after this device's own
 * „Fertig ✓“ the heading takes it (as at the end of a single-device task); never after another device's finish.
 */
function Geschafft({ letzteKarte }: { letzteKarte: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (endeDurchMeinenTipp(letzteKarte)) ref.current?.focus({ preventScroll: true });
  }, [letzteKarte]);
  return <h2 ref={ref} tabIndex={-1} style={{ margin: 0, fontSize: 34, outline: 'none' }}>Geschafft! 🎉</h2>;
}

/**
 * Tells a screen reader that the round is over. It lives in the always-mounted page (a region inserted together
 * with its text is often not announced) and speaks on every device, because a finish made by another device
 * takes no focus. The device that tapped „Fertig ✓“ also gets the heading focus; hearing it twice is harmless.
 */
export function EndeAnsage({ fertig }: { fertig: boolean }) {
  return (
    <p role="status" style={NUR_VORLESEN}>
      {fertig ? 'Geschafft!' : ''}
    </p>
  );
}

/** „🔊 Für alle“ stays as the teacher left it, from card to card (this page only). */
let fuerAlleGemerkt = false;

function Schritt({
  stand,
  u,
  level,
  ich,
  hoeren,
  onHoeren,
  zugRef,
}: {
  stand: Stand;
  u: LaufendeUebung;
  level: RundenLevel;
  ich: string;
  /** Listening mode of this device; lives in the parent because every card and choice makes a new Schritt. */
  hoeren: boolean;
  onHoeren: (hoeren: boolean) => void;
  /** The step without the conversation so far (RundenRollen brings it into view). */
  zugRef?: RefObject<HTMLDivElement | null>;
}) {
  const { anfragen, fuerAlle } = useStunde();
  const schritte = useMemo(() => rundenSchritte(level, u.seed, u.wahlen), [level, u.seed, u.wahlen]);
  const schritt = schritte[u.karte];
  const platz = dranBei(stand, u.karte, u.aufgabe);
  const offen = u.modus === 'schnappen' && !leserBei(stand, u.karte, u.aufgabe);
  const meinZug = platz?.geraet.id === ich;
  const gastgeber = istGastgeber(stand, ich);
  const [karte, setKarte] = useState<KartenStand | undefined>(() =>
    schritt?.art === 'karte' ? kartenStand(schritt.karte, zufall(u.seed + u.karte)) : undefined,
  );
  const [meldung, setMeldungText] = useState<string | undefined>(vorlesenFehler());
  const [meldungNr, setMeldungNr] = useState(0);
  const setMeldung = (neu: string | undefined) => {
    setMeldungText(neu);
    if (neu !== undefined) setMeldungNr((n) => n + 1);
  };
  // A clip that sounds takes an older hint back, also a clip „🔊 Für alle“ from the teacher's device.
  useEffect(() => beimAbspielen(() => setMeldungText(undefined)), []);
  // Synchronous playback on all devices: on the teacher's device
  // every 🔊 can sound on all iPads of the task at once.
  // A secret card (Tabu) is never played on all iPads at once: it would say the word to guess aloud.
  const geheim = level.art === 'karten' && level.geheim === true;
  const [alle, setAlle] = useState(fuerAlleGemerkt);
  const abspielen = (text: string | undefined) => {
    if (!text) return;
    let hinweis: string | undefined;
    // A clip that sounds after its hint was shown takes the hint back.
    const spaet = () => setMeldungText(hinweisZuruecknehmen(hinweis));
    void (gastgeber && alle && !geheim ? fuerAlle(u.aufgabe, text, spaet) : vorlesen(text, undefined, spaet)).then((r) => {
      hinweis = meldungZu(r, text);
      setMeldung(hinweis);
    });
  };
  const wort = (t: Token) => abspielen(t.wort);
  // Another app version on this iPad: no card to draw, so say so instead of leaving the page blank.
  if (!schritt || schrittFehlt(schritte, u.karte)) return <VersionHinweis />;
  // Tabu: the guessers' iPads show nothing of the card — no word, no forbidden words, no picture.
  const verborgen = kartenVerborgen(level, meinZug, gastgeber);
  const zuhoeren = u.zuhoeren && zuhoerenMoeglich(level) && !meinZug && !gastgeber && !u.vorgelesen && !offen && !verborgen;
  const name = leserBei(stand, u.karte, u.aufgabe)?.name ?? '…';
  const bild = schritt.art === 'karte' ? schritt.karte.bild : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {gastgeber && !geheim && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 18, minHeight: ZIEL, alignSelf: 'flex-start' }}>
          <input
            type="checkbox"
            checked={alle}
            style={{ width: 24, height: 24 }}
            onChange={(e) => {
              fuerAlleGemerkt = e.target.checked;
              setAlle(e.target.checked);
            }}
          />
          🔊 Für alle – jedes 🔊 klingt gleichzeitig auf allen iPads dieser Aufgabe
        </label>
      )}
      {level.art === 'geschichte' && level.rollen && (
        <GespraechVerlauf schritte={schritte} bis={u.karte} rollen={level.rollen} onWort={wort} />
      )}
      <div ref={zugRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!zuhoeren && schritt.art === 'wahl' && schritt.rolle && level.art === 'geschichte' && level.rollen && meinZug && (
          <span style={{ fontSize: 22, fontWeight: 700 }}>
            {level.rollen[schritt.rolle]} {gespraechAnweisung(hoeren)}
          </span>
        )}
        {verborgen && offen ? (
          // Nobody has grabbed the card yet: there is no explainer to name (regression: „Rate mit – … erklärt“ above „Ich erkläre!“).
          <p role="status" style={{ margin: 0, fontSize: 28, fontWeight: 700, ...NAME_UMBRUCH }}>
            🤫 Wer „{ichTue(verbBei(level, schritt))}“ tippt, sieht die Karte – die anderen raten.
          </p>
        ) : verborgen ? (
          <p role="status" style={{ margin: 0, fontSize: 28, fontWeight: 700, ...NAME_UMBRUCH }}>
            🤫 Rate mit – {name} erklärt. Du siehst die Karte nicht.
          </p>
        ) : zuhoeren ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
            {bild && (
              <div aria-hidden="true" style={{ fontSize: 96, lineHeight: 1 }}>
                {bild}
              </div>
            )}
            <p role="status" style={{ margin: 0, fontSize: 28, fontWeight: 700, ...NAME_UMBRUCH }}>
              Hör zu – {name} ist dran
            </p>
          </div>
        ) : schritt.art === 'karte' && karte ? (
          <KartenAnsicht karte={schritt.karte} stand={karte} onStand={setKarte} onWort={wort} onAnhoeren={abspielen} />
        ) : schritt.art === 'wahl' ? (
          <WahlKarte
            key={`${u.aufgabe}-${u.karte}`}
            nurHoeren={level.art === 'geschichte' && !!level.rollen}
            hoerenStart={hoeren}
            onHoeren={onHoeren}
            wahl={schritt.wahl}
            gewaehlt={schritt.gewaehlt}
            waehlbar={meinZug || gastgeber}
            onWaehlen={(option) => anfragen({ typ: 'waehlen', aufgabe: u.aufgabe, karte: u.karte, option, leser: leserBei(stand, u.karte, u.aufgabe)?.id ?? null })}
            onWort={wort}
            onAnhoeren={abspielen}
          />
        ) : null}
      </div>
      <Ansage nr={meldungNr} rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 17 }}>
        {meldung ? hoerbar(meldung, meldungNr) : null}
      </Ansage>
      <KlingtFalsch />
    </div>
  );
}

/**
 * What the devices of a task show while it runs — the iPads of the chosen children show
 * their own task; the teacher's device steers every task that runs (several groups in parallel), one tab each.
 * `onFertig`: an iPad leaves the done task and works on as normal.
 */
export function GemeinsameRunde({ daten, onAufnehmen, onFertig }: { daten: AppDaten; onAufnehmen: () => void; onFertig: () => void }) {
  const { sitzung, beenden, beendenGesperrt, starten, meldung, meldungNr, verbunden, ansicht, ansehen } = useStunde();
  const [weitere, setWeitere] = useState(false);
  const [hoeren, setHoeren] = useState(true);
  // Held here, not in Fuss: the bar's contents are remounted with every card (see Fuss). The app's stamp: „Für … starten ▶“ stamps it
  // too, so its second tap does not land on the bar's „Weiter ▶“.
  const schrittFrei = useSchrittSperre();
  const stand = sitzung?.stand;
  const gastgeber = !!sitzung && !!stand && istGastgeber(stand, sitzung.ich);
  const u = !sitzung || !stand ? undefined : gastgeber ? (stand.aufgaben.find((a) => a.aufgabe === ansicht) ?? stand.aufgaben[0]) : aufgabeVon(stand, sitzung.ich);
  // Where a clip is heard, for „Klingt falsch?“ (regression: the shared round never said it).
  const ort = u ? `${uebungMitId(daten, u.id)?.name ?? u.id} · Level ${u.level + 1}` : '';
  useEffect(() => ortSetzen(ort), [ort]);
  // A new card, another task or its end stops a clip still sounding here — also one „🔊 Für alle“ started or set for
  // a moment just ahead (regression: the iPads read the old card on). A layout effect: done before the new card can be
  // seen and tapped, so it never stops a clip of the new card.
  useLayoutEffect(() => () => anhalten(), [u?.aufgabe, u?.karte]);
  const kopf = useRef<HTMLDivElement>(null);
  const zug = useRef<HTMLDivElement>(null);
  if (!sitzung || !stand || !u) return null;
  const ich = sitzung.ich;
  const level = rundenLevel(daten, u.id, u.level);
  const uebung = uebungMitId(daten, u.id);
  const platz = dranBei(stand, u.karte, u.aufgabe);
  const leser = leserBei(stand, u.karte, u.aufgabe);
  const meinZug = platz?.geraet.id === ich;
  const fertig = u.karte >= u.karten;
  const gespraech = level?.art === 'geschichte' && level.rollen !== undefined && !fertig;
  // On an iPad the answers of a conversation also come, or gain buttons, without a new card.
  const hoertZu = u.zuhoeren && !u.vorgelesen && !meinZug && !(u.modus === 'schnappen' && !leser);
  const naechstes = uebung && rundenLevel(daten, u.id, u.level + 1) ? u.level + 1 : undefined;
  // Another app version may build other cards from the same seed and number (passung.ts).
  const fremd = (id: string) => andereKarten(abdruecke(daten), verbunden.find((v) => v.id === id && !v.getrennt)?.daten, u.id, u.level);
  const andereIpads = gastgeber ? geraeteDerAufgabe(stand, u.aufgabe).filter((g) => fremd(g.id)).map((g) => g.name) : [];
  const andererHost = gastgeber || !level || fertig || schrittFehlt(rundenSchritte(level, u.seed, u.wahlen), u.karte) ? undefined : fremd('gastgeber');
  const getrennte = verbunden.filter((v) => v.getrennt).map((v) => v.name);
  // A new round (or the end of the task) changes what lies under the finger: ask the guard, like the bar's steps.
  const nochmal = (level: number) => {
    if (schrittFrei(true)) starten(u.id, level, u.zuhoeren, u.reihe, { modus: u.modus, ersetzt: u.aufgabe });
  };
  const aufgabeBeenden = () => {
    if (!schrittFrei(true)) return;
    anhalten();
    beenden(u.aufgabe);
  };
  // The sticky bottom bar (Fuss) carries the safe-area padding itself; without it the page does.
  const mitFuss = !!level && !fertig;

  return (
    <main
      onKeyDownCapture={ohneTastenwiederholung}
      style={{ position: 'fixed', inset: 0, overflowY: 'auto', touchAction: 'manipulation', background: '#fff', color: FARBE.text, fontFamily: 'system-ui, sans-serif', padding: `16px 16px ${mitFuss ? 0 : unterRand(16)}`, boxSizing: 'border-box' }}
    >
      <div style={{ maxWidth: 820, margin: '0 auto', minHeight: '100%', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Heading structure for the heading rotor, as on the single-device pages: h1 = the exercise, h2 = the card. */}
        <h1 style={NUR_VORLESEN}>{uebung?.name ?? u.id}</h1>
        {gastgeber && (
          <div role="group" aria-label="Aufgaben" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {stand.aufgaben.map((a) => {
              const ipads = geraeteDerAufgabe(stand, a.aufgabe).map((g) => g.name).join(', ');
              const gewaehlt = a.aufgabe === u.aufgabe;
              return (
                <button
                  key={a.aufgabe}
                  type="button"
                  aria-pressed={gewaehlt}
                  style={{ ...kopfknopf, ...(gewaehlt ? LEVEL_GEWAEHLT : {}) }}
                  onClick={() => { anhalten(); ansehen(a.aufgabe); }}
                >
                  {aufgabeName(a.aufgabe)}: {uebungMitId(daten, a.id)?.name ?? a.id} · {ipads || 'kein iPad'}
                </button>
              );
            })}
            <button type="button" style={kopfknopf} aria-expanded={weitere} onClick={() => setWeitere(!weitere)}>
              ＋ Weitere Aufgabe
            </button>
          </div>
        )}
        {gastgeber && weitere && <WeitereAufgabe daten={daten} onFertig={() => setWeitere(false)} />}
        <div ref={kopf} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', color: FARBE.leise, fontSize: 16 }}>
          <span style={NAME_UMBRUCH}>
            {uebung?.name ?? u.id} · Level {u.level + 1}
            {level?.art === 'karten' && !fertig ? ` · ${u.karte + 1} von ${u.karten}` : ''}
            {u.modus === 'schnappen' ? ' · Schnappen' : ''}
            {sitzung.rolle === 'geraet' ? ` · ${sitzung.name}` : ''}
          </span>
          {gastgeber && (
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" style={kopfknopf} onClick={onAufnehmen}>
                iPad aufnehmen
              </button>
              <button type="button" data-fokus-nie="" disabled={beendenGesperrt} style={{ ...kopfknopf, opacity: beendenGesperrt ? 0.5 : 1 }} onClick={aufgabeBeenden}>
                Aufgabe beenden
              </button>
            </span>
          )}
        </div>
        <EndeAnsage fertig={fertig && !!level} />
        <Ansage style={{ margin: 0, fontSize: 17, color: FARBE.fehler }}>
          {gastgeber && getrennte.length > 0
            ? `Getrennt: ${getrennte.join(', ')} – über „iPad aufnehmen“ wieder beitreten lassen (alter Platz); bis dahin „Weiter ▶“ hier.`
            : null}
        </Ansage>
        <Ansage style={{ margin: 0, fontSize: 17, color: FARBE.fehler }}>
          {andereIpads.length > 0
            ? `Andere App-Version: ${andereIpads.join(', ')}. Die Karten können dort anders sein. Bitte dort die Seite neu laden; hilft das nicht, dieses Lehrergerät neu laden.`
            : null}
        </Ansage>
        {/* Out here, not in Schritt: it stays from card to card, so it is announced once. */}
        {andererHost && (
          <VersionHinweis
            key={andererHost}
            knopf={andererHost === 'anders'}
            text={
              andererHost === 'alt'
                ? 'Das Lehrergerät hat eine ältere App-Version. Die Karten können anders sein. Bitte das Lehrergerät neu laden.'
                : 'Dieses iPad hat eine andere App-Version als das Lehrergerät. Die Karten können anders sein. Bitte die Seite neu laden; hilft das nicht, das Lehrergerät neu laden.'
            }
          />
        )}
        {!level ? (
          <VersionHinweis text="Diese Übung gibt es auf diesem Gerät nicht – bitte die Seite neu laden." />
        ) : fertig ? (
          <>
            <Geschafft letzteKarte={u.karten - 1} />
            {gastgeber ? (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {/* Never an automatic focus target: „Aufgabe beenden“ of one finished task shows the next finished one with the same buttons. */}
                {naechstes !== undefined && (
                  <button type="button" data-fokus-nie="" style={hauptknopf} onClick={() => nochmal(naechstes)}>
                    Nächstes Level ▶
                  </button>
                )}
                <button type="button" data-fokus-nie="" style={knopf} onClick={() => nochmal(u.level)}>
                  Noch einmal ▶
                </button>
                <button type="button" data-fokus-nie="" disabled={beendenGesperrt} style={{ ...knopf, opacity: beendenGesperrt ? 0.5 : 1 }} onClick={aufgabeBeenden}>
                  Aufgabe beenden
                </button>
              </div>
            ) : (
              <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start' }} onClick={onFertig}>
                Zurück zu den Übungen
              </button>
            )}
            <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
              {meldung ? hoerbar(meldung, meldungNr) : null}
            </Ansage>
          </>
        ) : (
          <>
            {/* A story grows with each choice: u.karten is the step count so far, not a total, so no „von M“ there. */}
            <h2 style={NUR_VORLESEN}>{level?.art === 'geschichte' ? `Zeile ${u.karte + 1}` : `Karte ${u.karte + 1} von ${u.karten}`}</h2>
            <div
              role="status"
              style={{
                alignSelf: 'flex-start',
                background: meinZug ? FARBE.gruen : FARBE.gruenHell,
                color: meinZug ? '#fff' : FARBE.gruen,
                borderRadius: 999,
                padding: '10px 20px',
                fontSize: meinZug ? 30 : 24,
                ...NAME_UMBRUCH,
              }}
            >
              {dranZeile(leser, !!platz, meinZug, verbBei(level, rundenSchritte(level, u.seed, u.wahlen)[u.karte]), offenFuer(stand, ich, u))}
            </div>
            {/* No `wahlen` in the keys: a choice must not remount the step and the bar's contents (the pressed button would lose the focus). */}
            <Schritt key={`${u.aufgabe}:${u.id}:${u.level}:${u.seed}:${u.karte}:${leser?.id ?? ''}`} stand={stand} u={u} level={level} ich={ich} hoeren={hoeren} onHoeren={setHoeren} zugRef={zug} />
            {gastgeber && <Steuerung stand={stand} u={u} />}
            <div style={{ flex: 1 }} />
            <Fuss stand={stand} u={u} level={level} ich={ich} schrittFrei={schrittFrei} />
          </>
        )}
      </div>
      <RundenRollen
        kopf={kopf}
        zug={zug}
        aufgabe={u.aufgabe}
        karte={u.karte}
        fertig={fertig}
        gastgeber={gastgeber}
        gespraech={gespraech}
        inhalt={gespraech && !gastgeber ? `${meinZug}:${hoertZu}` : ''}
      />
    </main>
  );
}
