import { useId, useState } from 'react';
import { rundenLevel, zuhoerenMoeglich, zuhoerenVoreingestellt } from '../../logic/stunde/ablauf';
import { ichTue } from '../../logic/stunde/anzeige';
import { ausgewaehlt, reiheFuer, type Modus } from '../../logic/stunde/stunde';
import type { AppDaten } from '../../logic/uebungen/typen';
import { AUSWAHL, FARBE, hauptknopf, ZIEL } from '../uebungen/stil';
import { NamenListe } from './NamenListe';
import { useStunde } from './stunde';
import { useSchrittSperre } from '../uebungen/entprellen';

const feld = { fontSize: 18, minHeight: ZIEL, padding: 8, borderRadius: 10, border: `2px solid ${FARBE.feld}`, ...AUSWAHL };
/** A tick box or radio with its text: the whole label is the tap area, 44 px high. */
const wahl = { display: 'flex', gap: 10, alignItems: 'center', fontSize: 18, minHeight: ZIEL } as const;

/**
 * The host gives a task to the children ticked in „Geräte und Kinder“: exercise, level and „Erst zuhören“
 * (the others see the text only after the reader confirmed „Vorgelesen ✓“) — preset for
 * levels that are read, not offered for a secret level (Tabu) — and how the readers are found: „Reihum“ or „Schnappen“. Only their
 * iPads show it, until it is done; iPads that already do a task are not free for another.
 */
export function UebungFuerAlle({ daten, kinder, onGestartet }: { daten: AppDaten; kinder: readonly string[]; onGestartet?: () => void }) {
  const { sitzung, starten } = useStunde();
  // Starting shows the task's view in place of this page: a page change, so it asks the step guard.
  const schrittFrei = useSchrittSperre();
  const name = useId();
  const uebungen = daten.bereiche.flatMap((b) =>
    b.uebungen
      .filter((u) => u.level.some((_, i) => rundenLevel(daten, u.id, i)))
      .map((u) => ({ id: u.id, name: `${b.name} › ${u.name}`, level: u.level })),
  );
  const [uebungId, setUebungId] = useState(uebungen[0]?.id ?? '');
  const [levelNr, setLevelNr] = useState(0);
  const [zuhoeren, setZuhoeren] = useState<boolean | undefined>(undefined);
  const [modus, setModus] = useState<Modus>('reihum');
  const stand = sitzung?.rolle === 'gastgeber' ? sitzung.stand : undefined;
  if (!stand) return null;
  const uebung = uebungen.find((u) => u.id === uebungId);
  const level = rundenLevel(daten, uebungId, levelNr);
  // A secret level (Tabu) has no „Erst zuhören“: the guessers never see the card, the explainer reads nothing out.
  const zuhoerenFrei = level !== undefined && zuhoerenMoeglich(level);
  const mitZuhoeren = zuhoerenFrei && (zuhoeren ?? zuhoerenVoreingestellt(level));
  const reihe = reiheFuer(stand, kinder);
  const niemand = reihe.length === 0;
  const namen = reihe.map((id) => stand.kinder.find((k) => k.id === id)?.name ?? id);
  const alleBesetzt = niemand && stand.aufgaben.length > 0 && ausgewaehlt(stand, new Set()).length === 0;

  return (
    <section aria-label="Übung für alle" style={{ display: 'flex', flexDirection: 'column', gap: 10, border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 14, background: '#fff' }}>
      <h2 style={{ margin: 0, fontSize: 24 }}>Aufgabe zuteilen</h2>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 17 }}>
        Übung
        <select
          aria-label="Übung"
          value={uebungId}
          style={feld}
          onChange={(e) => {
            setUebungId(e.target.value);
            setLevelNr(0);
            setZuhoeren(undefined);
          }}
        >
          {uebungen.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 17 }}>
        Level
        <select
          aria-label="Level"
          value={levelNr}
          style={feld}
          onChange={(e) => {
            setLevelNr(Number(e.target.value));
            setZuhoeren(undefined);
          }}
        >
          {(uebung?.level ?? []).map((l, i) =>
            rundenLevel(daten, uebungId, i) ? (
              <option key={i} value={i}>
                Level {i + 1}: {l.name}
              </option>
            ) : null,
          )}
        </select>
      </label>
      {zuhoerenFrei && (
        <label style={wahl}>
          <input type="checkbox" checked={mitZuhoeren} onChange={(e) => setZuhoeren(e.target.checked)} style={{ width: 24, height: 24 }} />
          Erst zuhören – die anderen sehen den Text erst nach „Vorgelesen ✓“
        </label>
      )}
      <fieldset style={{ display: 'flex', flexDirection: 'column', gap: 6, border: 'none', margin: 0, padding: 0 }}>
        <legend style={{ fontSize: 17, padding: 0, marginBottom: 4 }}>Wer ist dran?</legend>
        <label style={wahl}>
          <input type="radio" name={name} checked={modus === 'reihum'} onChange={() => setModus('reihum')} style={{ width: 22, height: 22 }} />
          Reihum – abwechselnd je iPad
        </label>
        <label style={wahl}>
          <input type="radio" name={name} checked={modus === 'schnappen'} onChange={() => setModus('schnappen')} style={{ width: 22, height: 22 }} />
          {level?.art === 'karten' && level.geheim === true
            ? // A secret card (Tabu) is shown only to the child who grabbed it, not to all.
              `Schnappen – wer zuerst „${ichTue(level.verb)}“ tippt, ist dran und sieht die Karte`
            : `Schnappen – alle sehen den Text, wer zuerst „${level ? ichTue(level.verb) : 'Ich bin dran!'}“ tippt, ist dran`}
        </label>
      </fieldset>
      {niemand ? (
        <p style={{ margin: 0, color: FARBE.leise }}>
          {alleBesetzt ? 'Alle iPads mit Kindern machen schon eine Aufgabe.' : 'Erst oben ein Kind an einem iPad ankreuzen.'}
        </p>
      ) : modus === 'reihum' ? (
        <p data-testid="reihe" style={{ margin: 0, fontSize: 17 }}>
          Reihenfolge: <NamenListe namen={namen} trenner=" → " />
        </p>
      ) : (
        <p data-testid="reihe" style={{ margin: 0, fontSize: 17 }}>
          Kinder: <NamenListe namen={namen} /> – wer in einer Runde schon dran war, wartet, bis alle einmal dran waren.
        </p>
      )}
      <button
        type="button"
        style={{ ...hauptknopf, alignSelf: 'flex-start', opacity: niemand || !level ? 0.4 : 1 }}
        disabled={niemand || !level}
        onClick={() => {
          if (!schrittFrei(true)) return;
          if (starten(uebungId, levelNr, mitZuhoeren, reihe, { modus })) onGestartet?.();
        }}
      >
        Für {reihe.length === 1 ? '1 Kind' : `${reihe.length} Kinder`} starten ▶
      </button>
    </section>
  );
}
