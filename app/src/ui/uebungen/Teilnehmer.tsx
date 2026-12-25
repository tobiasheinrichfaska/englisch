import { Ansage } from '../Ansage';
import { useEffect, useId, useRef, useState } from 'react';
import { geschichteSchreiber, geschichteVergessen } from '../../io/geschichte';
import { nameEntfernen, nameHinzufuegen } from '../../logic/uebungen/runde';
import { FARBE, ZIEL, hauptknopf, knopf } from './stil';
import { useFokusBei } from './fokus';
import { ohneTastenwiederholung, useSchrittSperre } from './entprellen';
import { hoerbar } from '../../logic/meldungen/wiederholung';

/**
 * „Wer macht mit?“ — shown while no names are stored on the device and from „Namen ändern“ (the names stay, not typed again for every exercise); several people at one iPad each
 * get their own turns.
 */
export function Teilnehmer({
  uebung,
  namen,
  onNamen,
  onLos,
  hinweis,
}: {
  uebung: string;
  namen: readonly string[];
  onNamen: (namen: readonly string[]) => void;
  onLos: () => void;
  hinweis?: string | undefined;
}) {
  // The page replaces the button just pressed („Namen ändern“): focus goes to its heading, not to the page.
  const ueberschrift = useFokusBei<HTMLHeadingElement>(true);
  const [eingabe, setEingabe] = useState('');
  // After a removal the next chip's ✕ moves under the finger: the second tap of a double tap would remove that name
  // too (and with the last name the stored story, io/namen.ts). Shared stamp with the round's steps (the app's, ui/uebungen/entprellen.ts).
  const schrittFrei = useSchrittSperre();
  const [fehler, setFehlerText] = useState<string>();
  const [fehlerNr, setFehlerNr] = useState(0);
  const setFehler = (neu: string | undefined) => {
    setFehlerText(neu);
    if (neu !== undefined) setFehlerNr((n) => n + 1);
  };
  // The last name takes the story written here along (io/namen.ts): asked first, as at „Neue Geschichte“.
  const [frage, setFrage] = useState(false);
  const frageId = useId();
  const neinRef = useRef<HTMLButtonElement>(null);
  const eingabeRef = useRef<HTMLInputElement>(null);
  const letztesX = useRef<HTMLButtonElement>(null);
  // „Nein“ and „Ja“ are gone after their press: focus goes back to the ✕, or to the field for the next name.
  const nachFrage = useRef<'nein' | 'ja' | undefined>(undefined);
  useEffect(() => {
    if (frage) neinRef.current?.focus({ preventScroll: true });
    else if (nachFrage.current) (nachFrage.current === 'ja' ? eingabeRef : letztesX).current?.focus({ preventScroll: true });
    nachFrage.current = undefined;
  }, [frage]);
  // The list changed, also from the teacher's device: „„mia“ ist schon dabei.“ or „Mehr als 30 …“ may no longer be
  // true (adjusted while rendering).
  const liste = namen.join('\n');
  const [gesehen, setGesehen] = useState(liste);
  if (gesehen !== liste) {
    setGesehen(liste);
    setFehler(undefined);
    setFrage(false);
  }
  const dazu = () => {
    const r = nameHinzufuegen(namen, eingabe);
    if (r.ok) {
      onNamen(r.namen);
      setEingabe('');
      setFehler(undefined);
    } else {
      setFehler(r.fehler);
    }
  };
  // A name typed but not yet added with „Dazu“ takes part too: „Los geht's“ takes it in through the same check.
  const offen = eingabe.trim() !== '' ? nameHinzufuegen(namen, eingabe) : undefined;
  const anzahl = offen?.ok ? offen.namen.length : namen.length;
  const los = () => {
    if (offen !== undefined && !offen.ok) return setFehler(offen.fehler);
    // A page change: asks the guard (the second tap of a double tap on „Namen ändern“ must not close the page again).
    // After the check of the typed name: a refused name changes nothing, so it stamps nothing.
    if (!schrittFrei(true)) return;
    if (offen !== undefined) {
      onNamen(offen.namen);
      setEingabe('');
      setFehler(undefined);
    }
    onLos();
  };
  return (
    <div
      tabIndex={-1}
      data-fokus-bereich=""
      role="group"
      aria-label="Wer macht mit?"
      // A held Enter or Space on a ✕ would remove one name per auto-repeat.
      onKeyDownCapture={ohneTastenwiederholung}
      style={{ display: 'flex', flexDirection: 'column', gap: 16, color: FARBE.text, outline: 'none' }}
    >
      <div>
        <p style={{ margin: 0, color: FARBE.leise, fontSize: 16 }}>{uebung}</p>
        <h2 ref={ueberschrift} tabIndex={-1} style={{ margin: '4px 0 0', fontSize: 30, outline: 'none' }}>Wer macht mit?</h2>
        <p style={{ margin: '6px 0 0', fontSize: 16, color: FARBE.leise }}>
          Jeden Namen eintippen und „Dazu“ antippen. Sitzen mehrere Kinder an einem iPad, alle
          eintragen – jedes Kind bekommt eigene Einsätze. Ein Vorname reicht.
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          dazu();
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <input
          ref={eingabeRef}
          value={eingabe}
          onChange={(e) => setEingabe(e.target.value)}
          aria-label="Name"
          placeholder="Name"
          autoComplete="off"
          autoCapitalize="words"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 22,
            padding: '12px 14px',
            borderRadius: 12,
            border: `2px solid ${FARBE.feld}`,
          }}
        />
        <button type="submit" style={knopf}>
          Dazu
        </button>
      </form>
      <Ansage nr={fehlerNr} rolle="alert" style={{ scrollMarginTop: 90, margin: 0, color: FARBE.fehler, fontSize: 17 }}>
        {fehler !== undefined ? hoerbar(fehler, fehlerNr) : hinweis}
      </Ansage>
      {namen.length > 0 && (
        <ol data-fokus-weiter='input[aria-label="Name"]' style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {namen.map((name, i) => (
            <li
              key={name}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: FARBE.gruenHell,
                borderRadius: 999,
                padding: '4px 4px 4px 14px',
                fontSize: 20,
                fontWeight: 600,
                overflowWrap: 'anywhere',
                maxWidth: '100%',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ color: FARBE.leise, fontSize: 15 }}>{i + 1}.</span> {name}
              <button
                ref={namen.length === 1 ? letztesX : undefined}
                type="button"
                aria-label={`${name} entfernen`}
                onClick={() => {
                  if (!schrittFrei(true)) return;
                  if (namen.length === 1 && geschichteSchreiber().length > 0) return setFrage(true);
                  onNamen(nameEntfernen(namen, i));
                }}
                style={{ ...knopf, minWidth: ZIEL, minHeight: ZIEL, padding: '0 8px', fontSize: 18, background: 'transparent', borderRadius: 999 }}
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
      {frage && (
        <div role="group" aria-labelledby={frageId} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p id={frageId} style={{ margin: 0, fontSize: 20 }}>
            Ohne Namen wird eure Geschichte gelöscht. Ist nur der Name falsch? Dann tippe auf „Nein“, trage erst den
            richtigen Namen ein und entferne danach den falschen.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-fokus-nie=""
              style={{ ...knopf, background: FARBE.fehlerHell, color: FARBE.fehler }}
              onClick={() => {
                // The second tap of a double tap on the ✕ must not delete the story.
                if (!schrittFrei(true)) return;
                nachFrage.current = 'ja';
                setFrage(false);
                geschichteVergessen();
                onNamen([]);
              }}
            >
              Ja, Geschichte löschen
            </button>
            <button
              ref={neinRef}
              type="button"
              style={knopf}
              onClick={() => {
                nachFrage.current = 'nein';
                setFrage(false);
              }}
            >
              Nein
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        disabled={anzahl === 0 && offen === undefined}
        onClick={los}
        style={{ ...hauptknopf, opacity: anzahl === 0 && offen === undefined ? 0.4 : 1, alignSelf: 'flex-start' }}
      >
        {anzahl === 0
          ? 'Erst Namen eintragen'
          : `Los geht's mit ${anzahl === 1 ? '1 Person' : `${anzahl} Personen`} ▶`}
      </button>
    </div>
  );
}
