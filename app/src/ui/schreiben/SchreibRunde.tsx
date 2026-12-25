import { Ansage } from '../Ansage';
import { useEffect, useId, useRef, useState } from 'react';
import { beiFremderGeschichte, geschichteLaden, geschichteNurAufDerSeite, geschichteSpeichern } from '../../io/geschichte';
import { uebernehmen, eintragPruefen, WER_SAGT_DAS, gueltigeFigur, ohneLetzten, einfuegen, type Eintrag, type Gespeichert } from '../../logic/schreiben/geschichte';
import { WISCH_GESPERRT, wischGesperrt } from '../../logic/navigation/wischsperre';
import { zuPhase, type Phase, type SchreibSeite } from '../../logic/schreiben/seite';
import { sprecher } from '../../logic/uebungen/runde';
import type { SchreibLevel, Token } from '../../logic/uebungen/typen';
import { LevelWahl, type LevelName } from '../uebungen/LevelWahl';
import { useSchrittSperre } from '../uebungen/entprellen';
import { useFokusBei, useNachObenBei } from '../uebungen/fokus';
import { FARBE, LEVEL_GEWAEHLT, GLOSSE, NAME_UMBRUCH, NUR_VORLESEN, ZIEL, hauptknopf, klein, knopf, kopfknopf } from '../uebungen/stil';
import { hoerbar } from '../../logic/meldungen/wiederholung';

const englisch = (tokens: readonly Token[]) => tokens.map((t) => t.en).join(' ');

/** A tap inserts the English into the text; the German stands small under it. */
function Chip({ tokens, onTippen }: { tokens: readonly Token[]; onTippen: () => void }) {
  return (
    <button
      type="button"
      onClick={onTippen}
      style={{
        border: `2px solid ${FARBE.feld}`,
        borderRadius: 12,
        padding: '6px 12px',
        minHeight: ZIEL,
        minWidth: ZIEL,
        background: '#fff',
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        cursor: 'pointer',
        color: FARBE.text,
        touchAction: 'manipulation',
      }}
    >
      <span lang="en" style={{ fontSize: 20, fontWeight: 800 }}>
        {englisch(tokens)}
      </span>
      <span lang="de" style={{ fontSize: GLOSSE, color: FARBE.deutsch }}>
        {tokens.map((t) => t.de).join(' ')}
      </span>
    </button>
  );
}

/** The story so far; typed text has no break opportunity in a long unbroken word, so every line may break anywhere. */
export function Erzaehlung({ eintraege, figuren }: { eintraege: readonly Eintrag[]; figuren: SchreibLevel['figuren'] }) {
  const bild = (name: string) => figuren.find((f) => f.name === name)?.bild ?? '💬';
  return (
    <div lang="en" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 22, lineHeight: 1.35 }}>
      {eintraege.map((e, i) =>
        e.art === 'rede' ? (
          <p key={i} style={{ margin: 0, background: FARBE.gruenHell, borderRadius: 14, padding: '8px 14px', alignSelf: 'flex-start', ...NAME_UMBRUCH }}>
            <span aria-hidden="true">{bild(e.figur)} </span>
            <strong>{e.figur}:</strong> “{e.text}”
          </p>
        ) : (
          <p key={i} style={{ margin: 0, ...NAME_UMBRUCH }}>
            {e.text}
          </p>
        ),
      )}
    </div>
  );
}

/**
 * „Geschichten schreiben“: in turns, each child types a description or lets a
 * character say something; the level decides the help (sentence starters and words, words, none).
 * The story stays on this device; typed text is never read aloud.
 */
export function SchreibRunde({
  level,
  levelNr,
  levelNamen,
  onLevel,
  namen,
  onNamen,
}: {
  level: SchreibLevel;
  levelNr: number;
  levelNamen: readonly LevelName[];
  onLevel: (nr: number) => void;
  namen: readonly string[];
  onNamen: () => void;
}) {
  const alleFiguren = level.figuren.map((f) => f.name);
  const textId = useId();
  const [stand, setStand] = useState<Gespeichert>(() => geschichteLaden(alleFiguren));
  const [seite, setSeite] = useState<SchreibSeite>({ phase: 'start', loeschen: false });
  const { phase, fehler, loeschen } = seite;
  const [fehlerNr, setFehlerNr] = useState(0);
  const setFehler = (neu: string | undefined) => {
    setSeite((s) => ({ ...s, fehler: neu }));
    if (neu !== undefined) setFehlerNr((n) => n + 1);
  };
  // The question is answered (a character tapped) or gone (no speech any more); every other refusal still holds.
  const figurFrageWeg = () => setSeite((s) => (s.fehler === WER_SAGT_DAS ? { ...s, fehler: undefined } : s));
  const setLoeschen = (neu: boolean) => setSeite((s) => ({ ...s, loeschen: neu }));
  const [art, setArt] = useState<Eintrag['art']>('beschreibung');
  const [gewaehlt, setFigur] = useState<string>();
  const [text, setText] = useState('');
  const [alleZeigen, setAlleZeigen] = useState(false);
  // A story kept only in this page (storage off) says so again after a level tap or a return to the exercise.
  const [nichtGespeichert, setNichtGespeichert] = useState(geschichteNurAufDerSeite);
  const speichern = (neu: Gespeichert) => {
    setStand(neu);
    setNichtGespeichert(!geschichteSpeichern(neu));
  };
  // Another tab wrote on, took a part back or deleted the story: this page shows what is stored now; the line typed here
  // stays. The question „Ja, Geschichte löschen“ was asked about another story then: it goes.
  useEffect(
    () =>
      beiFremderGeschichte(() => {
        const neu = geschichteLaden(level.figuren.map((f) => f.name));
        if (JSON.stringify(neu) === JSON.stringify(stand)) return;
        setStand(neu);
        setSeite((s) => ({ ...s, loeschen: false }));
      }),
    [level, stand],
  );
  // Every change is made on the story stored now, not on the copy this page read: another tab's lines are not lost.
  const jetzt = () => geschichteLaden(alleFiguren);
  const figuren = stand.figuren.length > 0 ? stand.figuren : alleFiguren;
  const figur = gueltigeFigur(gewaehlt, figuren);
  const wer = sprecher(namen, stand.eintraege.length) ?? '';
  const danach = sprecher(namen, stand.eintraege.length + 1) ?? '';

  // The pressed button is gone with its page: focus goes to the end heading, and to the safe „Nein“ of the question.
  const endeUeberschrift = useFokusBei<HTMLHeadingElement>(phase === 'ende');
  const neinRef = useRef<HTMLButtonElement>(null);
  // After „Ja, Geschichte löschen“ the pressed button and „Nein“ are gone: focus goes to the main button („Los ▶“).
  const losKnopf = useFokusBei<HTMLButtonElement>(phase !== 'schreiben' && stand.eintraege.length === 0);
  // The exercise opens on its start page: the main button takes the focus as in every other exercise, with a story too
  // („Weiterschreiben ▶“). Without this the focus fell to „Zurück zu englisch“ or outside the page. Once per mount only.
  useEffect(() => losKnopf.current?.focus({ preventScroll: true }), [losKnopf]);
  // „Nein“ is gone after its press: focus goes back to „Neue Geschichte“, the button that opened the question (not a
  // „Level N“ / „Namen ändern“ control: those are data-fokus-nie). „Ja“ is not handled here: see „Los ▶“ above.
  const neuRef = useRef<HTMLButtonElement>(null);
  const nachNein = useRef(false);
  useEffect(() => {
    if (loeschen) neinRef.current?.focus({ preventScroll: true });
    else if (nachNein.current) {
      nachNein.current = false;
      neuRef.current?.focus({ preventScroll: true });
    }
  }, [loeschen]);
  // The turn passed on here („Fertig ✓“ taken in, a part taken back) begins at the top like a new card: who writes now and
  // the last lines of the story. The buttons sit at the bottom, so without this the next child saw neither. Not at a
  // refused line (its red hint stands at the buttons) and not at another tab's write (somebody may be typing here).
  const [wechsel, setWechsel] = useState(0);
  const wurzel = useNachObenBei<HTMLDivElement>(`${phase}:${wechsel}`);
  const dranWechseln = () => {
    setAlleZeigen(false); // the whole story (up to 80 parts) would push its last line and the field out of sight
    setWechsel((n) => n + 1);
  };
  const schrittFrei = useSchrittSperre();
  const gehe = (neu?: Phase) => setSeite((s) => zuPhase(s, neu));
  // A change of the phase asks the step guard (a double tap on „Los ▶“ landed on the writing page's buttons); the jump
  // back to the start page („Level N“) only stamps, it is wanted at any time.
  const schrittZu = (neu: Phase, pruefen = true) => {
    if (schrittFrei(pruefen)) gehe(neu);
  };
  const kopf = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <span>
        {phase !== 'start' && levelNamen.length > 1 && (
          <button type="button" onClick={() => schrittZu('start', false)} data-fokus-nie="" style={kopfknopf}>
            Level {levelNr + 1}
          </button>
        )}
      </span>
      <button
        type="button"
        onClick={() => {
          if (!schrittFrei(true)) return;
          gehe();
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
      {fehler ? hoerbar(fehler, fehlerNr) : nichtGespeichert ? 'Die Geschichte wird auf diesem Gerät nicht gespeichert.' : null}
    </Ansage>
  );
  const neuAnfangen = () => {
    // „Ja“ appears where „Neue Geschichte“ was: the second tap of a double tap on that one must not delete the story.
    if (!schrittFrei(true)) return;
    speichern({ figuren: jetzt().figuren, eintraege: [] });
    setLoeschen(false);
    setFehler(undefined);
    // The deleted story's half-typed line, mode and figure must not open the new story (regression: one „Fertig ✓“
    // saved them as its first part).
    setText('');
    setArt('beschreibung');
    setFigur(undefined);
    setAlleZeigen(false);
  };
  const neuKnopf = loeschen ? (
    <>
      <button type="button" style={{ ...knopf, background: FARBE.fehlerHell, color: FARBE.fehler }} onClick={neuAnfangen}>
        Ja, Geschichte löschen
      </button>
      <button
        ref={neinRef}
        type="button"
        style={knopf}
        onClick={() => {
          nachNein.current = true;
          setLoeschen(false);
        }}
      >
        Nein
      </button>
    </>
  ) : (
    <button
      ref={neuRef}
      type="button"
      style={knopf}
      onClick={() => {
        // Stamps only (asking is wanted at any time), so that „Ja“ refuses a second tap landing on it.
        schrittFrei(false);
        setLoeschen(true);
      }}
    >
      Neue Geschichte
    </button>
  );

  if (phase !== 'schreiben') {
    const ende = phase === 'ende';
    const zumSchreiben = stand.eintraege.length > 0 ? 'Weiterschreiben ▶' : 'Los ▶';
    return (
      <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
        {kopf}
        {ende ? <h2 ref={endeUeberschrift} tabIndex={-1} style={{ margin: 0, fontSize: 34, outline: 'none' }}>Unsere Geschichte 🎉</h2> : <LevelWahl namen={levelNamen} nr={levelNr} onLevel={onLevel} />}
        {/* A line typed but not taken in with „Fertig ✓“ is no part of the story: say so where it is missing. */}
        {ende && text.trim() !== '' && (
          <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
            Die angefangene Zeile fehlt hier noch. „{zumSchreiben}“ bringt dich zu ihr zurück.
          </p>
        )}
        {!ende && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 18, fontWeight: 700 }}>Wer kommt in der Geschichte vor?</span>
            <div role="group" aria-label="Figuren" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {level.figuren.map((f) => {
                const dabei = stand.figuren.includes(f.name);
                return (
                  <button
                    key={f.name}
                    type="button"
                    aria-pressed={dabei}
                    onClick={() => {
                      const alt = jetzt();
                      speichern({ ...alt, figuren: alleFiguren.filter((n) => (n === f.name ? !dabei : alt.figuren.includes(n))) });
                    }}
                    style={{ ...klein, ...(dabei ? LEVEL_GEWAEHLT : {}) }}
                  >
                    {f.bild} <span lang="en">{f.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {stand.eintraege.length > 0 && (ende || alleZeigen) && <Erzaehlung eintraege={stand.eintraege} figuren={level.figuren} />}
        {!ende && stand.eintraege.length > 0 && (
          <p style={{ margin: 0, fontSize: 20 }}>
            Eure Geschichte hat schon {stand.eintraege.length} {stand.eintraege.length === 1 ? 'Teil' : 'Teile'}.{' '}
            <button type="button" style={klein} onClick={() => setAlleZeigen(!alleZeigen)}>
              {alleZeigen ? 'Verbergen' : 'Lesen'}
            </button>
          </p>
        )}
        <p style={{ margin: 0, fontSize: 22 }}>
          Jetzt schreibt: <strong>{wer}</strong>
        </p>
        {hinweis}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button ref={losKnopf} type="button" style={hauptknopf} onClick={() => schrittZu('schreiben')}>
            {zumSchreiben}
          </button>
          {stand.eintraege.length > 0 && neuKnopf}
        </div>
      </div>
    );
  }

  const fertig = () => {
    // A double press: the first saves and clears the text, the second would find it empty and show the alert.
    if (!schrittFrei(true)) return;
    const r = eintragPruefen(art, text, wer, figur, figuren);
    if (!r.ok) {
      setFehler(r.fehler);
      return;
    }
    const alt = jetzt();
    const neu = uebernehmen(alt.eintraege, r.eintrag);
    if (!neu.ok) {
      setFehler(neu.fehler);
      return;
    }
    speichern({ ...alt, eintraege: neu.eintraege });
    setText('');
    setFigur(undefined);
    setArt('beschreibung');
    setFehler(undefined);
    dranWechseln();
  };
  const letzte = alleZeigen ? stand.eintraege : stand.eintraege.slice(-4);
  return (
    <div
      ref={wurzel}
      {...(wischGesperrt(text) ? { [WISCH_GESPERRT]: '' } : {})}
      style={{ display: 'flex', flexDirection: 'column', gap: 16, color: FARBE.text }}
    >
      {kopf}
      <h2 style={NUR_VORLESEN}>Geschichte schreiben</h2>
      <div role="status" style={{ alignSelf: 'flex-start', background: FARBE.gruenHell, color: FARBE.gruen, borderRadius: 999, padding: '8px 18px', fontSize: 24, ...NAME_UMBRUCH }}>
        Jetzt schreibt: <strong>{wer}</strong>
      </div>
      {stand.eintraege.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 12 }}>
          {stand.eintraege.length > 4 && (
            <button type="button" style={{ ...klein, alignSelf: 'flex-start' }} onClick={() => setAlleZeigen(!alleZeigen)}>
              {alleZeigen ? 'Nur das Ende zeigen' : `Ganze Geschichte (${stand.eintraege.length})`}
            </button>
          )}
          <Erzaehlung eintraege={letzte} figuren={level.figuren} />
        </div>
      )}
      <div role="group" aria-label="Was schreibst du?" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {(
          [
            ['beschreibung', '📝 Erzählen'],
            ['rede', '💬 Jemand sagt etwas'],
          ] as const
        ).map(([wert, beschriftung]) => (
          <button key={wert} type="button" aria-pressed={art === wert} onClick={() => {
              setArt(wert);
              if (wert !== 'rede') figurFrageWeg();
            }} style={art === wert ? { ...knopf, ...LEVEL_GEWAEHLT } : knopf}>
            {beschriftung}
          </button>
        ))}
      </div>
      {art === 'rede' && (
        <div role="group" aria-label="Wer sagt es?" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 17, color: FARBE.leise }}>Wer sagt es?</span>
          {level.figuren
            .filter((f) => figuren.includes(f.name))
            .map((f) => (
              <button
                key={f.name}
                type="button"
                aria-pressed={figur === f.name}
                onClick={() => {
                  setFigur(f.name);
                  figurFrageWeg();
                }}
                style={{ ...klein, ...(figur === f.name ? LEVEL_GEWAEHLT : {}) }}
              >
                {f.bild} <span lang="en">{f.name}</span>
              </button>
            ))}
        </div>
      )}
      {level.anfaenge && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {level.anfaenge[art].map((anfang, i) => (
            <Chip key={i} tokens={anfang} onTippen={() => setText(einfuegen(text, englisch(anfang)))} />
          ))}
        </div>
      )}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 18 }}>
        <span id={textId}>{art === 'rede' ? `${figur ?? 'Die Figur'} sagt (auf Englisch):` : 'Auf Englisch weitererzählen:'}</span>
        <textarea
          lang="en"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          autoCapitalize="sentences"
          aria-labelledby={textId}
          style={{ fontSize: 22, padding: 10, borderRadius: 10, border: `2px solid ${FARBE.feld}`, fontFamily: 'inherit' }}
        />
      </label>
      {hinweis}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" style={{ ...hauptknopf, ...NAME_UMBRUCH }} onClick={fertig}>
          Fertig ✓ – weiter: {danach} ▶
        </button>
        {stand.eintraege.length > 0 && (
          <button
            type="button"
            data-fokus-nie=""
            style={knopf}
            onClick={() => {
              // A double press would take back two parts: the second one is the previous child's, lost for good.
              if (!schrittFrei(true)) return;
              setFehler(undefined);
              const alt = jetzt();
              speichern({ ...alt, eintraege: ohneLetzten(alt.eintraege, stand.eintraege) });
              dranWechseln();
            }}
          >
            ↩ Letzten Teil zurücknehmen
          </button>
        )}
        <button type="button" data-fokus-nie="" style={knopf} onClick={() => schrittZu('ende')}>
          Geschichte beenden
        </button>
      </div>
      {level.woerter && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 18, color: FARBE.leise, lineHeight: '24px', padding: '10px 0' }}>Wörter zum Einfügen</summary>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {level.woerter.map((w, i) => (
              <Chip key={i} tokens={[w]} onTippen={() => setText(einfuegen(text, w.en))} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
