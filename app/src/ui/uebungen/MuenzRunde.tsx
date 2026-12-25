import { Ansage } from '../Ansage';
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { anhalten, vorlesen, vorlesenFehler } from '../../io/vorlesen';
import { aufgabenFuerRunde, betragAnzeige, muenzeAnzeige, muenzeName, summe, urteil, zahlOptionen } from '../../logic/muenzen/muenzen';
import { hinweisZuruecknehmen, meldungZu } from '../../logic/stunde/anzeige';
import { drangekommenText, schritt as weiter, sprecher } from '../../logic/uebungen/runde';
import type { MuenzLevel, PreisAufgabe } from '../../logic/uebungen/typen';
import { KlingtFalsch } from '../meldungen/KlingtFalsch';
import { LevelWahl, type LevelName } from './LevelWahl';
import { NeuAnfangen } from './NeuAnfangen';
import { useFokusBei, useNachObenBei } from './fokus';
import { useGleichNachSchritt, useSchrittSperre } from './entprellen';
import { FARBE, LEVEL_GEWAEHLT, NAME_UMBRUCH, NUR_VORLESEN, hauptknopf, knopf, kopfknopf } from './stil';
import { hoerbar } from '../../logic/meldungen/wiederholung';

/** How far a finger may move and still count as a tap (px). */
/** Where the focus goes when the tray has nothing left to take off: the first usable coin of the coin group. */
const MUENZEN_ZIEL = '[role="group"][aria-label="Münzen"] button';
const TIPP = 10;
const GROESSE: Readonly<Record<number, number>> = { 5: 56, 10: 64, 20: 62, 50: 72, 100: 78, 200: 86 };

/** A coin: silver for pence, gold for pounds, its face in the middle. */
function MuenzeBild({ wert, stil }: { wert: number; stil?: CSSProperties }) {
  const g = GROESSE[wert] ?? 64;
  const pfund = wert >= 100;
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: g,
        height: g,
        borderRadius: '50%',
        fontWeight: 800,
        fontSize: g > 70 ? 24 : 20,
        color: '#1d232a',
        background: pfund ? 'radial-gradient(circle at 35% 30%, #f4d36b, #d1a22b)' : 'radial-gradient(circle at 35% 30%, #eef1f4, #b7bec6)',
        border: `4px solid ${pfund ? '#a47d17' : '#8d96a0'}`,
        boxShadow: '0 2px 4px rgba(0,0,0,0.25)',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        ...stil,
      }}
    >
      {muenzeAnzeige(wert)}
    </span>
  );
}

/**
 * One amount. Heard, never shown first: the child lays it with coins — dragged onto the tray (a short tap also
 * lays one, for a child who cannot drag) or only tapped — or chooses its number, or sees the price tag and says it.
 * After „Prüfen“ the written amount appears beside what was said.
 */
function Aufgabe({
  level,
  aufgabe,
  seed,
  onErledigt,
  onBeruehrt,
  abspielen,
}: {
  level: MuenzLevel;
  aufgabe: PreisAufgabe;
  seed: number;
  onErledigt: () => void;
  /** The child did something here (laid, took off or cleared coins, checked, chose a number): a reset would lose it. */
  onBeruehrt: () => void;
  abspielen: (text: string) => void;
}) {
  const [gelegt, setGelegt] = useState<readonly number[]>([]);
  const [richtig, setRichtig] = useState(false);
  const [hinweis, setHinweisText] = useState<string>();
  const [hinweisNr, setHinweisNr] = useState(0);
  const setHinweis = (neu: string | undefined) => {
    setHinweisText(neu);
    if (neu !== undefined) setHinweisNr((n) => n + 1);
  };
  const [falsch, setFalsch] = useState<readonly number[]>([]);
  const [zug, setZug] = useState<{ id: number; wert: number; x: number; y: number; ueber: boolean }>();
  const start = useRef({ x: 0, y: 0 });
  const tablett = useRef<HTMLDivElement>(null);
  const optionen = useMemo(() => zahlOptionen(aufgabe.betrag, seed), [aufgabe.betrag, seed]);
  const ziehen = level.modus === 'ziehen';
  // A coin under the finger of the second tap of a double tap on „Los ▶“ or „Weiter“ must not be laid (in drag mode
  // a tap is pointer events, not a click, so the app's click filter does not catch it).
  const gleichNachSchritt = useGleichNachSchritt();

  const ablegen = (wert: number) => {
    onBeruehrt();
    setGelegt((g) => [...g, wert]);
    setHinweis(undefined);
  };
  const imTablett = (x: number, y: number) => {
    const r = tablett.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  const geschafft = () => {
    setRichtig(true);
    setHinweis(undefined);
    onErledigt();
  };
  const pruefen = () => {
    onBeruehrt();
    const u = urteil(summe(gelegt), aufgabe.betrag);
    if (u === 'richtig') geschafft();
    else setHinweis(u === 'zuwenig' ? 'Noch nicht genug. Lege noch mehr.' : 'Das ist zu viel. Nimm eine Münze weg.');
  };
  const waehle = (zahl: number) => {
    onBeruehrt();
    if (zahl === aufgabe.betrag) geschafft();
    else {
      setFalsch((f) => [...f, zahl]);
      setHinweis('Nicht ganz. Hör den Betrag noch einmal.');
    }
  };
  const ueber = zug?.ueber ?? false;

  const coin = (wert: number) => {
    const handler = ziehen
      ? {
          onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
            // One finger at a time, and only the main button of a mouse: a second finger or a right click must not
            // take over the coin of the first.
            if (richtig || zug || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || gleichNachSchritt()) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = { x: e.clientX, y: e.clientY };
            setZug({ id: e.pointerId, wert, x: e.clientX, y: e.clientY, ueber: false });
          },
          onPointerMove: (e: PointerEvent<HTMLButtonElement>) =>
            setZug((z) => (z && z.id === e.pointerId ? { ...z, x: e.clientX, y: e.clientY, ueber: imTablett(e.clientX, e.clientY) } : z)),
          onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
            if (zug?.id !== e.pointerId) return;
            const weit = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > TIPP;
            if (imTablett(e.clientX, e.clientY) || !weit) ablegen(wert);
            setZug(undefined);
          },
          onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => {
            if (zug?.id === e.pointerId) setZug(undefined);
          },
          onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => {
            if (zug?.id === e.pointerId) setZug(undefined);
          },
        }
      : {};
    return (
      <button
        key={wert}
        type="button"
        aria-label={muenzeName(wert)}
        disabled={richtig}
        // A dragged coin is not the page swipe to the neighbouring exercise (see Wischflaeche).
        data-ohne-wisch={ziehen ? '' : undefined}
        {...handler}
        // A mouse or touch is handled by the pointer events when dragging; Enter and Space (detail 0) lay one.
        onClick={(e) => {
          if (!ziehen || e.detail === 0) ablegen(wert);
        }}
        style={{ border: 'none', background: 'none', padding: 4, touchAction: ziehen ? 'none' : 'manipulation', cursor: ziehen ? 'grab' : 'pointer', opacity: richtig ? 0.4 : 1 }}
      >
        <MuenzeBild wert={wert} />
      </button>
    );
  };

  const anhoeren = (
    <button type="button" style={{ ...hauptknopf, alignSelf: 'flex-start', fontSize: 24, padding: '14px 22px' }} onClick={() => abspielen(aufgabe.sprechen)}>
      🔊 {level.modus === 'sagen' ? 'Zum Vergleich anhören' : 'Betrag anhören'}
    </button>
  );
  // One always-mounted region for both: the result and the hint replace each other in it.
  const rueckmeldung = (
    <Ansage
      style={{ margin: 0, fontWeight: 700, ...(richtig ? { fontSize: 26, color: FARBE.gruen } : { fontSize: 22, color: FARBE.fehler }) }}
    >
      {richtig ? (
        <>
          Richtig! 🎉 {betragAnzeige(aufgabe.betrag)} – <span lang="en">{aufgabe.sprechen}</span>
        </>
      ) : hinweis ? (
        hoerbar(hinweis, hinweisNr)
      ) : null}
    </Ansage>
  );

  if (level.modus === 'sagen') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 22 }}>Sag den Preis laut auf Englisch.</p>
        <div
          role="img"
          aria-label={`Preisschild: ${betragAnzeige(aufgabe.betrag)}`}
          style={{ alignSelf: 'flex-start', border: `4px solid ${FARBE.text}`, borderRadius: 16, padding: '12px 36px', fontSize: 72, fontWeight: 800, background: '#fff8c5' }}
        >
          {betragAnzeige(aufgabe.betrag)}
        </div>
        {anhoeren}
      </div>
    );
  }
  if (level.modus === 'zahl') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 22 }}>Hör den Betrag. Welche Zahl ist es?</p>
        {anhoeren}
        <div role="group" aria-label="Zahlen zur Wahl" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {optionen.map((z) => {
            const gewaehlt = richtig && z === aufgabe.betrag;
            return (
              <button
                key={z}
                type="button"
                // The strike-through is only seen: a screen reader hears the ruled-out amount by its name (as WortRunde).
                aria-label={falsch.includes(z) ? `${betragAnzeige(z)}, falsch` : undefined}
                disabled={richtig || falsch.includes(z)}
                style={{
                  ...knopf,
                  fontSize: 44,
                  padding: '16px 28px',
                  ...(gewaehlt ? LEVEL_GEWAEHLT : {}),
                  ...(falsch.includes(z) ? { textDecoration: 'line-through', opacity: 0.4 } : {}),
                }}
                onClick={() => waehle(z)}
              >
                {betragAnzeige(z)}
              </button>
            );
          })}
        </div>
        {rueckmeldung}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p style={{ margin: 0, fontSize: 22 }}>
        Hör den Betrag. {ziehen ? 'Zieh Münzen auf das Tablett.' : 'Tippe die Münzen an, die du brauchst.'}
      </p>
      {anhoeren}
      <div role="group" aria-label="Münzen" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {level.muenzen.map(coin)}
      </div>
      <div
        ref={tablett}
        role="group"
        aria-label="Tablett"
        data-fokus-weiter={MUENZEN_ZIEL}
        style={{
          minHeight: 120,
          border: `4px dashed ${ueber ? FARBE.gruen : FARBE.feld}`,
          background: ueber ? FARBE.gruenHell : FARBE.flaeche,
          borderRadius: 18,
          padding: 12,
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
          alignContent: 'flex-start',
        }}
      >
        {gelegt.length === 0 && <span style={{ color: FARBE.leise, fontSize: 18 }}>Tablett</span>}
        {gelegt.map((wert, i) => (
          <button
            key={i}
            type="button"
            aria-label={muenzeName(wert, 'wieder wegnehmen')}
            disabled={richtig}
            onClick={() => {
              onBeruehrt();
              setGelegt((g) => g.filter((_, k) => k !== i));
              setHinweis(undefined);
            }}
            style={{ border: 'none', background: 'none', padding: 2, touchAction: 'manipulation' }}
          >
            <MuenzeBild wert={wert} />
          </button>
        ))}
      </div>
      <p role="status" style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>Auf dem Tablett: {betragAnzeige(summe(gelegt))}</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" style={{ ...hauptknopf, ...NAME_UMBRUCH, opacity: gelegt.length === 0 || richtig ? 0.4 : 1 }} disabled={gelegt.length === 0 || richtig} onClick={pruefen}>
          Prüfen
        </button>
        <button type="button" data-fokus-weiter={MUENZEN_ZIEL} style={{ ...knopf, opacity: gelegt.length === 0 || richtig ? 0.4 : 1 }} disabled={gelegt.length === 0 || richtig} onClick={() => {
            onBeruehrt();
            setGelegt([]);
            setHinweis(undefined);
          }}>
          Leeren
        </button>
      </div>
      {rueckmeldung}
      {zug && (
        <div
          aria-hidden="true"
          style={{ position: 'fixed', left: zug.x, top: zug.y, transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 10 }}
        >
          <MuenzeBild wert={zug.wert} stil={{ opacity: 0.9, transform: 'scale(1.15)' }} />
        </div>
      )}
    </div>
  );
}

/**
 * Zahlen und Preise: one amount after the other, each for the next child (never all together). The start page
 * offers the levels; „Weiter“ comes once the amount is laid or chosen right (saying it needs no check).
 */
export function MuenzRunde({
  level,
  levelNr,
  levelNamen,
  onLevel,
  namen,
  seed,
  onNamen,
  onNeu,
}: {
  level: MuenzLevel;
  levelNr: number;
  levelNamen: readonly LevelName[];
  onLevel: (nr: number) => void;
  namen: readonly string[];
  seed: number;
  onNamen: () => void;
  onNeu: () => void;
}) {
  // -1 = the start (levels, who begins); aufgaben.length = the end.
  const [index, setIndex] = useState(-1);
  const [erledigt, setErledigt] = useState(false);
  // Something was done on the current step: on the first one the „Level“ button then asks before it resets.
  const [beruehrt, setBeruehrt] = useState(false);
  const [meldung, setMeldungText] = useState<string | undefined>(vorlesenFehler());
  const [meldungNr, setMeldungNr] = useState(0);
  const setMeldung = (neu: string | undefined) => {
    setMeldungText(neu);
    if (neu !== undefined) setMeldungNr((n) => n + 1);
  };
  const aufgaben = useMemo(() => aufgabenFuerRunde(level, seed), [level, seed]);
  const aufgabe = aufgaben[index];
  const wurzel = useNachObenBei<HTMLDivElement>(index);
  const endeUeberschrift = useFokusBei<HTMLHeadingElement>(!aufgabe && index >= 0);
  // The pressed button of the end page (or of the names page) is gone: focus goes to „Los ▶“ of the start page.
  const losKnopf = useFokusBei<HTMLButtonElement>(!aufgabe && index < 0);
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
    setBeruehrt(false);
    setIndex(ziel);
  };
  const mehrLevel = levelNamen.length > 1;
  const kopf = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <span style={{ display: 'flex', gap: 10, alignItems: 'center', color: FARBE.leise, fontSize: 16 }}>
        {mehrLevel && index >= 0 && (
          <NeuAnfangen levelNr={levelNr} index={index} beruehrt={beruehrt} onNeu={() => gehe(-1)} />
        )}
        {aufgabe ? `${index + 1} von ${aufgaben.length}` : ''}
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

  if (!aufgabe) {
    const ende = index >= 0;
    return (
      <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
        {kopf}
        {ende ? <h2 ref={endeUeberschrift} tabIndex={-1} style={{ margin: 0, fontSize: 34, outline: 'none' }}>Geschafft! 🎉</h2> : <LevelWahl namen={levelNamen} nr={levelNr} onLevel={onLevel} />}
        <p style={{ margin: 0, fontSize: 22, overflowWrap: 'anywhere' }}>{ende ? drangekommenText(namen.length, aufgaben.length) : <>Es fängt an: <strong>{namen[0]}</strong></>}</p>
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
                Neue Beträge ▶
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

  const bereit = erledigt || level.modus === 'sagen';
  const fertig = index === aufgaben.length - 1;
  return (
    <div ref={wurzel} style={{ display: 'flex', flexDirection: 'column', gap: 18, color: FARBE.text }}>
      {kopf}
      <h2 style={NUR_VORLESEN}>{`Aufgabe ${index + 1} von ${aufgaben.length}`}</h2>
      <Aufgabe key={index} level={level} aufgabe={aufgabe} seed={seed + index} onErledigt={() => setErledigt(true)} onBeruehrt={() => setBeruehrt(true)} abspielen={abspielen} />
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
          onClick={() => gehe(fertig ? aufgaben.length : weiter(index, aufgaben.length, 1))}
        >
          {!bereit ? 'Erst lösen' : fertig ? 'Fertig ✓' : `Weiter: ${sprecher(namen, index + 1) ?? ''} ▶`}
        </button>
      </div>
    </div>
  );
}
