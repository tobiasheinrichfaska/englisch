import { useEffect, useState } from 'react';
import { levelLaden, levelSpeichern } from '../../io/level';
import { ortSetzen } from '../../io/vorlesen';
import type { Uebung } from '../../logic/uebungen/typen';
import { SchreibRunde } from '../schreiben/SchreibRunde';
import { Runde } from './Runde';
import { Teilnehmer } from './Teilnehmer';

const neuerSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * An exercise: „Wer macht mit?“ only while no names are stored, then the round of the chosen level.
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
  const [phase, setPhase] = useState<'namen' | 'runde'>(namen.length > 0 ? 'runde' : 'namen');
  const [seed, setSeed] = useState(neuerSeed);
  const [nr, setNr] = useState(() => levelLaden(uebung.id, uebung.level.length));
  const level = uebung.level[nr] ?? uebung.level[0];
  // Where a clip is heard, for „Klingt falsch?“.
  useEffect(() => {
    ortSetzen(`${uebung.name} · Level ${nr + 1}`);
    return () => ortSetzen('');
  }, [uebung.name, nr]);
  // The list emptied from outside (the teacher took the children off this iPad): back to „Wer macht mit?“ for
  // good, so the first name typed does not jump straight into the round.
  if (namen.length === 0 && phase === 'runde') setPhase('namen');
  if (phase === 'namen' || namen.length === 0) {
    return <Teilnehmer uebung={uebung.name} namen={namen} onNamen={onNamen} onLos={() => setPhase('runde')} hinweis={hinweis} />;
  }
  if (!level) return null;
  const levelNamen = uebung.level.map((l) => l.name);
  const waehleLevel = (neu: number) => {
    setNr(neu);
    levelSpeichern(uebung.id, neu);
    setSeed(neuerSeed());
  };
  if (level.art === 'schreiben') {
    return (
      <SchreibRunde
        key={nr}
        level={level}
        levelNr={nr}
        levelNamen={levelNamen}
        onLevel={waehleLevel}
        namen={namen}
        onNamen={() => setPhase('namen')}
      />
    );
  }
  return (
    <Runde
      key={`${nr}:${seed}`}
      level={level}
      levelNr={nr}
      levelNamen={levelNamen}
      onLevel={waehleLevel}
      namen={namen}
      seed={seed}
      onNamen={() => setPhase('namen')}
      onNeu={() => setSeed(neuerSeed())}
    />
  );
}
