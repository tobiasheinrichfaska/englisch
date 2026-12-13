import { Ansage } from '../Ansage';
import { KlingtFalsch } from '../meldungen/KlingtFalsch';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  allesAufdecken,
  aufdecken,
  etwasVerdeckt,
  fertigNach,
  kartenStand,
  rundenSchritte,
  schritt,
  sprecher,
  nachWahl,
  wortZustand,
  zeilenName,
  zeilenText,
  zufall,
  type KartenStand,
  drangekommenText,
  gespraechAnweisung,
} from '../../logic/uebungen/runde';
import type { Karte, RundenLevel, Token } from '../../logic/uebungen/typen';
import { anhalten, vorlesen, vorlesenFehler } from '../../io/vorlesen';
import { hinweisZuruecknehmen, meldungZu } from '../../logic/stunde/anzeige';
import { scrollVerhalten } from '../../logic/uebungen/bewegung';
import { useWenigBewegung } from '../navigation/farben';
import { GespraechVerlauf } from './GespraechVerlauf';
import { NamenText } from './NamenText';
import { LevelWahl, type LevelName } from './LevelWahl';
import { NeuAnfangen } from './NeuAnfangen';
import { Satz } from './Satz';
import { WahlKarte } from './WahlKarte';
import { useFokusBei, useNachObenBei } from './fokus';
import { useSchrittSperre } from './entprellen';
import { FARBE, NAME_UMBRUCH, NUR_VORLESEN, hauptknopf, klein, knopf, kopfknopf } from './stil';
import { hoerbar } from '../../logic/meldungen/wiederholung';

/** A card: picture, rows word by word with „🔊“, „Aufdecken“ while something is hidden. */
export function KartenAnsicht({
  karte,
  stand,
  onStand,
  onWort,
  onAnhoeren,
}: {
  karte: Karte;
  stand: KartenStand;
  onStand: (neu: KartenStand) => void;
  onWort: (token: Token) => void;
  onAnhoeren: (text: string | undefined) => void;
}) {
  const mehrereZeilen = karte.zeilen.length > 1;
  return (
    <>
      {karte.bild && (
        <div aria-hidden="true" style={{ fontSize: 72, lineHeight: 1 }}>
          {karte.bild}
        </div>
      )}
      {karte.zeilen.map((zeile, z) => {
        const text = zeilenText(karte, stand, z);
        return (
          // Rows of one card each get a named group: five „Anhören“ buttons are one choice per row, not five of the same.
          <div
            key={z}
            {...(mehrereZeilen ? { role: 'group', 'aria-label': zeilenName(karte, z) } : {})}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            {zeile.label && (
              <span style={{ fontSize: 16, color: zeile.verboten ? FARBE.fehler : FARBE.leise, fontWeight: 700 }}><NamenText teile={zeile.labelTeile} text={zeile.label} /></span>
            )}
            <Satz
              tokens={zeile.tokens}
              zustand={(t) => wortZustand(karte, stand, z, t)}
              groesse={zeile.gross ? 52 : zeile.liste ? 24 : mehrereZeilen ? 30 : 34}
              liste={!!zeile.liste}
              verboten={!!zeile.verboten}
              onWort={onWort}
              onAufdecken={(t) => onStand(aufdecken(stand, z, t))}
            />
            {text && (
              <button
                type="button"
                style={{ ...knopf, alignSelf: 'flex-start', ...(mehrereZeilen ? klein : {}) }}
                onClick={() => onAnhoeren(text)}
              >
                🔊 {zeile.knopf ?? 'Anhören'}
              </button>
            )}
          </div>
        );
      })}
      {etwasVerdeckt(karte, stand) && (
        <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start' }} onClick={() => onStand(allesAufdecken(karte, stand))}>
          Aufdecken
        </button>
      )}
    </>
  );
}

/**
 * One step after the other, each for the next person (never all together): a card, or in a story a
 * choice of reactions that steers it. The start page offers the levels; „Weiter“ shows the next step
 * with who has it; every word and every row can be heard (MP3); hidden words are uncovered one by one
 * or all at once.
 */
export function Runde({
  level,
  levelNr,
  levelNamen,
  onLevel,
  namen,
  seed,
  onNamen,
  onNeu,
}: {
  level: RundenLevel;
  levelNr: number;
  levelNamen: readonly LevelName[];
  onLevel: (nr: number) => void;
  namen: readonly string[];
  seed: number;
  onNamen: () => void;
  /** New cards (shuffled levels) for the end of the round. */
  onNeu: () => void;
}) {
  // -1 = the start (levels, title, who begins); schritte.length = the end.
  const [index, setIndex] = useState(-1);
  const [hoeren, setHoeren] = useState(true); // listening mode of the conversation, kept from step to step
  const [wahlen, setWahlen] = useState<readonly number[]>([]);
  const [staende, setStaende] = useState<ReadonlyMap<number, KartenStand>>(new Map());
  const [meldung, setMeldungText] = useState<string | undefined>(vorlesenFehler());
  const [meldungNr, setMeldungNr] = useState(0);
  const setMeldung = (neu: string | undefined) => {
    setMeldungText(neu);
    if (neu !== undefined) setMeldungNr((n) => n + 1);
  };
  const schritte = useMemo(() => rundenSchritte(level, seed, wahlen), [level, seed, wahlen]);
  // A conversation grows downwards: every step brings the line with who is on turn and the buttons below it into sight
  // (other cards are scrolled back to the top at every step: the position of the previous card must not carry over).
  const dranZeile = useRef<HTMLDivElement>(null);
  const gespraech = level.art === 'geschichte' && level.rollen !== undefined;
  const wurzel = useNachObenBei<HTMLDivElement>(index, gespraech);
  const wenigBewegung = useWenigBewegung();
  useEffect(() => {
    if (gespraech) dranZeile.current?.scrollIntoView?.({ block: 'nearest', behavior: scrollVerhalten(wenigBewegung) });
  }, [gespraech, index, wahlen, wenigBewegung]);
  const abspielen = (text: string | undefined) => {
    if (!text) return;
    let hinweis: string | undefined;
    // A clip that sounds after its hint was shown takes the hint back.
    void vorlesen(text, undefined, () => setMeldungText(hinweisZuruecknehmen(hinweis))).then((r) => {
      hinweis = meldungZu(r, text);
      setMeldung(hinweis);
    });
  };
  const wort = (token: Token) => abspielen(token.wort);
  const aktuell = schritte[index];
  const endeUeberschrift = useFokusBei<HTMLHeadingElement>(!aktuell && index >= 0);
  // The pressed button of the end page (or of the names page) is gone: focus goes to „Los ▶“ of the start page.
  const losKnopf = useFokusBei<HTMLButtonElement>(!aktuell && index < 0);
  const schrittFrei = useSchrittSperre(); // a double tap must not move two steps
  const gehe = (ziel: number) => {
    if (!schrittFrei(ziel >= 0)) return;
    anhalten();
    setMeldung(undefined);
    setIndex(ziel);
  };
  const vonVorn = () => {
    setStaende(new Map());
    setWahlen([]);
    gehe(-1);
  };
  const mehrLevel = levelNamen.length > 1;
  const geschichte = level.art === 'geschichte';

  const kopf = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <span style={{ display: 'flex', gap: 10, alignItems: 'center', color: FARBE.leise, fontSize: 16 }}>
        {mehrLevel && index >= 0 && (
          <NeuAnfangen levelNr={levelNr} index={index} beruehrt={wahlen.length > 0 || staende.size > 0} onNeu={vonVorn} />
        )}
        {aktuell && !geschichte ? `${index + 1} von ${schritte.length}` : ''}
      </span>
      <button
        type="button"
        onClick={() => {
          if (!schrittFrei(true)) return;
          anhalten();
          onNamen();
        }}
        data-fokus-nie=""
        style={kopfknopf}
      >
        Namen ändern
      </button>
    </div>
  );
  const hinweis = (
    <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 17 }}>
      {meldung ? hoerbar(meldung, meldungNr) : null}
    </Ansage>
  );

  if (!aktuell) {
    const ende = index >= 0;
    return (
      <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
        {kopf}
        {ende ? (
          <h2 ref={endeUeberschrift} tabIndex={-1} style={{ margin: 0, fontSize: 34, outline: 'none' }}>Geschafft! 🎉</h2>
        ) : (
          <>
            <LevelWahl namen={levelNamen} nr={levelNr} onLevel={onLevel} />
            {level.titel && (
              <Satz
                tokens={level.titel}
                zustand={() => ({ enVerdeckt: false, deVerdeckt: false })}
                groesse={36}
                onWort={wort}
                onAufdecken={() => undefined}
              />
            )}
          </>
        )}
        <p style={{ margin: 0, fontSize: 22, overflowWrap: 'anywhere' }}>
          {ende ? drangekommenText(namen.length, schritte.length) : <>Es fängt an: <strong>{namen[0]}</strong></>}
        </p>
        {hinweis}
        <KlingtFalsch />
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {ende ? (
            <>
              {levelNr < levelNamen.length - 1 && (
                <button type="button" style={hauptknopf} onClick={() => onLevel(levelNr + 1)}>
                  Nächstes Level ▶
                </button>
              )}
              <button
                type="button"
                style={levelNr < levelNamen.length - 1 ? knopf : hauptknopf}
                onClick={() => {
                  // Under the finger after „Fertig ✓“: asks the guard like every step change.
                  if (!schrittFrei(true)) return;
                  if (level.art === 'karten' && level.mischen) onNeu();
                  vonVorn();
                }}
              >
                {level.art === 'karten' && level.mischen ? 'Neue Karten ▶' : 'Noch einmal ▶'}
              </button>
            </>
          ) : (
            <button ref={losKnopf} type="button" style={hauptknopf} onClick={() => gehe(0)}>
              Los ▶
            </button>
          )}
        </div>
      </div>
    );
  }

  const offeneWahl = aktuell.art === 'wahl' && aktuell.gewaehlt === undefined;
  const fertig = fertigNach(schritte, index);
  const stand = aktuell.art === 'karte' ? (staende.get(index) ?? kartenStand(aktuell.karte, zufall(seed + index))) : undefined;
  return (
    <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
      {kopf}
      {/* A story grows with each choice: its step count so far is not a total, so no „von M“ there. */}
      <h2 style={NUR_VORLESEN}>{geschichte ? `Zeile ${index + 1}` : `Karte ${index + 1} von ${schritte.length}`}</h2>
      {level.art === 'geschichte' && level.rollen && (
        <GespraechVerlauf schritte={schritte} bis={index} rollen={level.rollen} onWort={wort} />
      )}
      {aktuell.art === 'wahl' && aktuell.rolle && level.art === 'geschichte' && level.rollen && (
        <span style={{ fontSize: 22, fontWeight: 700 }}>
          {level.rollen[aktuell.rolle]} {gespraechAnweisung(hoeren)}
        </span>
      )}
      {aktuell.art === 'karte' && stand ? (
        <KartenAnsicht
          karte={aktuell.karte}
          stand={stand}
          onStand={(neu) => setStaende(new Map(staende).set(index, neu))}
          onWort={wort}
          onAnhoeren={abspielen}
        />
      ) : aktuell.art === 'wahl' ? (
        <WahlKarte
          key={index}
          nurHoeren={level.art === 'geschichte' && !!level.rollen}
          hoerenStart={hoeren}
          onHoeren={setHoeren}
          wahl={aktuell.wahl}
          gewaehlt={aktuell.gewaehlt}
          onWaehlen={(option) => {
            const neu = nachWahl(schritte, wahlen, staende, index, option);
            setStaende(neu.staende);
            setWahlen(neu.wahlen);
          }}
          onWort={wort}
          onAnhoeren={abspielen}
        />
      ) : null}
      {hinweis}
      <KlingtFalsch />
      {/* Who is on turn stands at the bottom, next to the buttons (in a conversation a name at
          the top would go out of sight as the bubbles grow). */}
      <div ref={dranZeile} style={{ display: 'flex', flexDirection: 'column', gap: 18, scrollMarginBottom: 16 }}>
        <div
          role="status"
          style={{
            alignSelf: 'flex-start',
            background: FARBE.gruenHell,
            color: FARBE.gruen,
            borderRadius: 999,
            padding: '8px 18px',
            fontSize: 24,
            ...NAME_UMBRUCH,
          }}
        >
          Jetzt {aktuell.art === 'wahl' && !aktuell.rolle ? 'wählt' : level.verb}: <strong>{sprecher(namen, index)}</strong>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>
          <button
            type="button"
            data-fokus-nie=""
            style={{ ...knopf, opacity: index === 0 ? 0.4 : 1 }}
            disabled={index === 0}
            onClick={() => gehe(schritt(index, schritte.length, -1))}
          >
            ◀ Zurück
          </button>
          <button
            type="button"
            style={{ ...hauptknopf, ...NAME_UMBRUCH, opacity: offeneWahl ? 0.4 : 1 }}
            disabled={offeneWahl}
            onClick={() => gehe(fertig ? schritte.length : schritt(index, schritte.length, 1))}
          >
            {offeneWahl ? 'Erst wählen' : fertig ? 'Fertig ✓' : `Weiter: ${sprecher(namen, index + 1) ?? ''} ▶`}
          </button>
        </div>
      </div>
    </div>
  );
}
