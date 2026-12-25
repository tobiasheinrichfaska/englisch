import { Ansage } from '../Ansage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFokusBei, useNachObenBei } from './fokus';
import { useSchrittSperre } from './entprellen';
import { anhalten, vorlesen, vorlesenFehler } from '../../io/vorlesen';
import { hinweisZuruecknehmen, meldungZu } from '../../logic/stunde/anzeige';
import { drangekommenText, schritt as weiter, sprecher } from '../../logic/uebungen/runde';
import type { Begriff, BegriffeLevel } from '../../logic/uebungen/typen';
import { STUFEN_NAMEN, wortRunde, type Stufe, type WortSchritt } from '../../logic/woerter/dreistufen';
import { KlingtFalsch } from '../meldungen/KlingtFalsch';
import { LevelWahl, type LevelName } from './LevelWahl';
import { NeuAnfangen } from './NeuAnfangen';
import { FARBE, NAME_UMBRUCH, hauptknopf, klein, knopf, kopfknopf } from './stil';
import { hoerbar } from '../../logic/meldungen/wiederholung';

const stufenAnweisung: Readonly<Record<Stufe, string>> = {
  1: 'Hör zu und schau das Bild an.',
  2: 'Hör zu. Welches Bild ist es?',
  3: 'Was ist das? Sag das Wort laut.',
};

/** One step. Nothing has to be read: the word is heard, the picture does the work; the word shows only on request. */
function Schritt({
  stufe,
  wort,
  optionen,
  abspielen,
  onErledigt,
}: {
  stufe: Stufe;
  wort: Begriff;
  optionen: readonly Begriff[];
  abspielen: (text: string) => void;
  onErledigt: () => void;
}) {
  const [text, setText] = useState(false);
  const [falsch, setFalsch] = useState<readonly string[]>([]);
  const [richtig, setRichtig] = useState(false);
  const hoeren = (
    <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start', fontSize: 24, padding: '14px 22px' }} onClick={() => abspielen(wort.sprechen)}>
      🔊 {stufe === 3 ? 'Zum Vergleich anhören' : 'Anhören'}
    </button>
  );
  const wortZeigen = (
    <>
      <button type="button" style={{ ...klein, alignSelf: 'flex-start' }} onClick={() => setText((t) => !t)}>
        {text ? 'Wort verbergen' : 'Wort zeigen'}
      </button>
      {text && (
        <p style={{ margin: 0, fontSize: 34, fontWeight: 700 }}>
          <span lang="en">{wort.en}</span> <span style={{ color: FARBE.deutsch, fontSize: 26 }}>{wort.de}</span>
        </p>
      )}
    </>
  );
  if (stufe === 2) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 22 }}>{stufenAnweisung[2]}</p>
        {hoeren}
        <div role="group" aria-label="Bilder zur Wahl" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {optionen.map((o, nr) => {
            const getroffen = richtig && o.en === wort.en;
            return (
              <button
                key={o.en}
                type="button"
                // Numbered by position only: a label must not name the word.
                aria-label={falsch.includes(o.en) ? `Bild ${nr + 1}, falsch` : `Bild ${nr + 1}`}
                disabled={richtig || falsch.includes(o.en)}
                style={{
                  ...knopf,
                  fontSize: 96,
                  lineHeight: 1,
                  padding: '12px 20px',
                  ...(getroffen ? { background: FARBE.gruenHell, outline: `4px solid ${FARBE.gruen}` } : {}),
                  ...(falsch.includes(o.en) ? { opacity: 0.25 } : {}),
                }}
                onClick={() => {
                  if (o.en === wort.en) {
                    setRichtig(true);
                    onErledigt();
                  } else setFalsch((f) => [...f, o.en]);
                }}
              >
                <span aria-hidden="true">{o.bild}</span>
              </button>
            );
          })}
        </div>
        <Ansage
          style={{ margin: 0, fontWeight: 700, ...(richtig ? { fontSize: 26, color: FARBE.gruen } : { fontSize: 22, color: FARBE.fehler }) }}
        >
          {richtig ? (
            <>
              Richtig! 🎉 <span lang="en">{wort.en}</span> – {wort.de}
            </>
          ) : falsch.length > 0 ? (
            hoerbar('Nicht ganz. Hör noch einmal.', falsch.length)
          ) : null}
        </Ansage>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p style={{ margin: 0, fontSize: 22 }}>{stufenAnweisung[stufe]}</p>
      <div aria-hidden="true" style={{ fontSize: 140, lineHeight: 1 }}>
        {wort.bild}
      </div>
      {hoeren}
      {wortZeigen}
    </div>
  );
}

/**
 * Wörter in drei Schritten: three words at a time, each seen and heard („Das ist …“), found by its picture
 * („Zeig mir …“), then said by the child („Was ist das?“). One step after the other, each for the next child.
 */
export function WortRunde({
  level,
  levelNr,
  levelNamen,
  onLevel,
  namen,
  seed,
  onNamen,
  onNeu,
}: {
  level: BegriffeLevel;
  levelNr: number;
  levelNamen: readonly LevelName[];
  onLevel: (nr: number) => void;
  namen: readonly string[];
  seed: number;
  onNamen: () => void;
  onNeu: () => void;
}) {
  // -1 = the start (levels, who begins); schritte.length = the end.
  const [index, setIndex] = useState(-1);
  const [erledigt, setErledigt] = useState(false);
  const [meldung, setMeldungText] = useState<string | undefined>(vorlesenFehler());
  const [meldungNr, setMeldungNr] = useState(0);
  const setMeldung = (neu: string | undefined) => {
    setMeldungText(neu);
    if (neu !== undefined) setMeldungNr((n) => n + 1);
  };
  const runde = useMemo(() => wortRunde(level, seed), [level, seed]);
  const aktuell: WortSchritt | undefined = runde.schritte[index];
  // The pressed „Weiter“ button is gone with its step: focus goes to the new step's heading, not to the page.
  const ueberschrift = useRef<HTMLHeadingElement>(null);
  const wurzel = useNachObenBei<HTMLDivElement>(index);
  const losKnopf = useFokusBei<HTMLButtonElement>(!aktuell && index < 0); // the start page's „Los ▶“ after the end page or the names page
  useEffect(() => {
    if (index >= 0) ueberschrift.current?.focus({ preventScroll: true });
  }, [index]);
  const abspielen = (text: string) => {
    let hinweis: string | undefined;
    // A clip that sounds after its hint was shown takes the hint back.
    void vorlesen(text, undefined, () => setMeldungText(hinweisZuruecknehmen(hinweis))).then((r) => {
      hinweis = meldungZu(r, text);
      setMeldung(hinweis);
    });
  };
  const schrittFrei = useSchrittSperre(); // a double tap must not move two steps
  const gehe = (ziel: number) => {
    if (!schrittFrei(ziel >= 0)) return;
    anhalten();
    setMeldung(undefined);
    setErledigt(false);
    setIndex(ziel);
  };
  const mehrLevel = levelNamen.length > 1;
  const kopf = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <span style={{ display: 'flex', gap: 10, alignItems: 'center', color: FARBE.leise, fontSize: 16 }}>
        {mehrLevel && index >= 0 && (
          <NeuAnfangen levelNr={levelNr} index={index} onNeu={() => gehe(-1)} />
        )}
        {aktuell ? `${index + 1} von ${runde.schritte.length}` : ''}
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
    <Ansage nr={meldungNr} rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 17 }}>
      {meldung ? hoerbar(meldung, meldungNr) : null}
    </Ansage>
  );

  if (!aktuell) {
    const ende = index >= 0;
    return (
      <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
        {kopf}
        {ende ? <h2 ref={ueberschrift} tabIndex={-1} style={{ margin: 0, fontSize: 34, outline: 'none' }}>Geschafft! 🎉</h2> : <LevelWahl namen={levelNamen} nr={levelNr} onLevel={onLevel} />}
        <p style={{ margin: 0, fontSize: 22, overflowWrap: 'anywhere' }}>{ende ? drangekommenText(namen.length, runde.schritte.length) : <>Es fängt an: <strong>{namen[0]}</strong></>}</p>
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
                  onNeu();
                  gehe(-1);
                }}
              >
                Neue Wörter ▶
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

  const wort = runde.woerter[aktuell.wort] as Begriff;
  const optionen = aktuell.optionen.map((i) => runde.woerter[i] as Begriff);
  const bereit = erledigt || aktuell.stufe !== 2;
  const fertig = index === runde.schritte.length - 1;
  return (
    <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
      {kopf}
      <h2 ref={ueberschrift} tabIndex={-1} style={{ margin: 0, fontSize: 30, outline: 'none' }}>
        {aktuell.stufe} · {STUFEN_NAMEN[aktuell.stufe]}
      </h2>
      <Schritt key={index} stufe={aktuell.stufe} wort={wort} optionen={optionen} abspielen={abspielen} onErledigt={() => setErledigt(true)} />
      {hinweis}
      <KlingtFalsch />
      <div
        role="status"
        style={{ alignSelf: 'flex-start', background: FARBE.gruenHell, color: FARBE.gruen, borderRadius: 999, padding: '8px 18px', fontSize: 24, ...NAME_UMBRUCH }}
      >
        Jetzt {level.verb}: <strong>{sprecher(namen, index)}</strong>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          style={{ ...hauptknopf, ...NAME_UMBRUCH, opacity: bereit ? 1 : 0.4 }}
          disabled={!bereit}
          onClick={() => gehe(fertig ? runde.schritte.length : weiter(index, runde.schritte.length, 1))}
        >
          {!bereit ? 'Erst das Bild wählen' : fertig ? 'Fertig ✓' : `Weiter: ${sprecher(namen, index + 1) ?? ''} ▶`}
        </button>
      </div>
    </div>
  );
}
