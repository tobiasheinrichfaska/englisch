import { useEffect, useRef, useState } from 'react';
import { levelLaden, levelSpeichern } from '../../io/level';
import { anhalten, ortSetzen } from '../../io/vorlesen';
import { losGehts, namenAendern, namenGeaendert, seiteStart, seitenAnsicht } from '../../logic/uebungen/seite';
import type { Uebung } from '../../logic/uebungen/typen';
import { SchreibRunde } from '../schreiben/SchreibRunde';
import { MuenzRunde } from './MuenzRunde';
import { ohneTastenwiederholung, useKlickSperre, useSchrittSperre } from './entprellen';
import { Runde } from './Runde';
import { WortRunde } from './WortRunde';
import { Teilnehmer } from './Teilnehmer';
import { useNachObenBei } from './fokus';
import { NUR_VORLESEN } from './stil';

const neuerSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * An exercise: „Wer macht mit?“ while no names are stored or they are being changed, and the round of the
 * chosen level (logic/uebungen/seite.ts).
 * The device remembers the level last used per exercise (io/level.ts).
 */
export function UebungSeite({
  uebung,
  namen,
  onNamen,
  hinweis,
}: {
  uebung: Uebung;
  namen: readonly string[];
  onNamen: (namen: readonly string[]) => void;
  /** What the teacher's device answered to a change of the names (an iPad in a lesson). */
  hinweis?: string | undefined;
}) {
  // Names stored from before: straight into the round (not typed again for every exercise).
  const [seite, setSeite] = useState(() => seiteStart(namen.length));
  const [seed, setSeed] = useState(neuerSeed);
  const [nr, setNr] = useState(() => levelLaden(uebung.id, uebung.level.length));
  const level = uebung.level[nr] ?? uebung.level[0];
  // Where a clip is heard, for „Klingt falsch?“.
  useEffect(() => {
    ortSetzen(`${uebung.name} · Level ${nr + 1}`);
    return () => ortSetzen('');
  }, [uebung.name, nr]);
  // Leaving the page (wheel, breadcrumb, swipe) ends a clip that is still sounding.
  useEffect(() => anhalten, []);
  // With the last name gone the stored story is gone too, at the latest when other children come (io/namen.ts): every
  // round starts afresh, then and when names are back, so no in-memory state of the removed children survives to be
  // written back or shown to the next ones.
  const [gruppe, setGruppe] = useState({ nr: 0, leer: namen.length === 0 });
  if (gruppe.leer !== (namen.length === 0)) setGruppe({ nr: gruppe.nr + 1, leer: namen.length === 0 });
  const nachgefuehrt = namenGeaendert(seite, namen.length);
  if (nachgefuehrt !== seite) setSeite(nachgefuehrt);
  const ansicht = seitenAnsicht(nachgefuehrt, namen.length);
  const levelNamen = uebung.level;
  // The names page and the round take each other's place in one scroll container: both begin at the top. The top is also
  // where the round was left („Namen ändern“ sits there), so no position is kept.
  const wurzel = useNachObenBei<HTMLDivElement>(ansicht.namen);
  // „Los geht's“ closes the names page, which holds the focus: it goes to the round (unless the round took it already).
  const rundeRef = useRef<HTMLDivElement>(null);
  const warNamen = useRef(ansicht.namen);
  useEffect(() => {
    if (warNamen.current && !ansicht.namen && (!document.activeElement || document.activeElement === document.body)) {
      rundeRef.current?.focus({ preventScroll: true });
    }
    warNamen.current = ansicht.namen;
  }, [ansicht.namen]);
  // The stamp of the last step change outlives the round (a level or seed jump mounts a new one, key below): it is
  // the app's (ui/uebungen/entprellen.ts), which the wheel's opening tap stamped too.
  const schrittFrei = useSchrittSperre();
  // The second tap of a double tap on a step button must not press what the new view shows under the finger.
  const klickSperre = useKlickSperre();
  const neueRunde = () => {
    schrittFrei(false); // after the round's own check („Neue Wörter ▶“ and the like)
    setSeed(neuerSeed());
  };
  // A level button (LevelWahl) and „Nächstes Level ▶“ ask the guard: after „Nächstes Level ▶“ the new start page's level
  // buttons sit where it was, and the second tap of a double tap chose and saved another level (regression).
  const waehleLevel = (neu: number) => {
    if (!schrittFrei(true)) return;
    setNr(neu);
    levelSpeichern(uebung.id, neu);
    setSeed(neuerSeed());
  };
  // Both page changes stamp (the round and „Wer macht mit?“ asked the guard before calling them): the second tap of
  // a double tap on „Namen ändern“ must not remove a name (✕ asks the guard), and the one on „Los geht's“ must not
  // land on „Weiter“ of the round shown in its place.
  const zuDenNamen = () => {
    schrittFrei(false);
    setSeite(namenAendern);
  };
  // Any change of the names on „Wer macht mit?“ keeps that page open: after a refused „Los geht's“ (an iPad in a
  // lesson, the list stays empty) the next name accepted must not jump into the round (regression). „Los geht's“
  // passes its typed name first, so its own page change below still wins.
  const namenBearbeiten = (neu: readonly string[]) => {
    setSeite(namenAendern);
    onNamen(neu);
  };
  const losGehtsMit = () => {
    schrittFrei(false);
    setSeite(losGehts);
  };
  // The round stays mounted behind „Wer macht mit?“: unmounting it would lose where it stands.
  return (
    // `display: contents`: only the click filter, no box of its own.
    <div ref={wurzel} onClickCapture={klickSperre} style={{ display: 'contents' }}>
      <h1 style={NUR_VORLESEN}>{uebung.name}</h1>
      {ansicht.namen && (
        <Teilnehmer uebung={uebung.name} namen={namen} onNamen={namenBearbeiten} onLos={losGehtsMit} hinweis={hinweis} />
      )}
      {ansicht.runde && level && (
        <div ref={rundeRef} onKeyDownCapture={ohneTastenwiederholung} tabIndex={-1} data-fokus-bereich="" role="group" aria-label={uebung.name} hidden={ansicht.namen} style={{ outline: 'none' }}>
          {level.art === 'schreiben' ? (
            <SchreibRunde
              key={`${nr}:${gruppe.nr}`}
              level={level}
              levelNr={nr}
              levelNamen={levelNamen}
              onLevel={waehleLevel}
              namen={namen}
              onNamen={zuDenNamen}
            />
          ) : level.art === 'muenzen' ? (
            <MuenzRunde
              key={`${nr}:${seed}:${gruppe.nr}`}
              level={level}
              levelNr={nr}
              levelNamen={levelNamen}
              onLevel={waehleLevel}
              namen={namen}
              seed={seed}
              onNamen={zuDenNamen}
              onNeu={neueRunde}
            />
          ) : level.art === 'begriffe' ? (
            <WortRunde
              key={`${nr}:${seed}:${gruppe.nr}`}
              level={level}
              levelNr={nr}
              levelNamen={levelNamen}
              onLevel={waehleLevel}
              namen={namen}
              seed={seed}
              onNamen={zuDenNamen}
              onNeu={neueRunde}
            />
          ) : (
            <Runde
              key={`${nr}:${seed}:${gruppe.nr}`}
              level={level}
              levelNr={nr}
              levelNamen={levelNamen}
              onLevel={waehleLevel}
              namen={namen}
              seed={seed}
              onNamen={zuDenNamen}
              onNeu={neueRunde}
            />
          )}
        </div>
      )}
    </div>
  );
}
