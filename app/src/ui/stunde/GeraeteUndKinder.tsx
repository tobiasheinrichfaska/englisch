import { Ansage } from '../Ansage';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { abgewaehltBereinigt, aufgabeName, aufgabeVon, kinderAn, ohneGeraet, type Kind, type Stand } from '../../logic/stunde/stunde';
import { AUSWAHL, FARBE, ZIEL, hauptknopf, klein } from '../uebungen/stil';
import { NamenListe } from './NamenListe';
import { useStunde } from './stunde';
import { hoerbar } from '../../logic/meldungen/wiederholung';
import { ohneTastenwiederholung, useSchrittSperre } from '../uebungen/entprellen';

const feld = { fontSize: 18, padding: 6, minHeight: ZIEL, boxSizing: 'border-box' as const, borderRadius: 8, border: `2px solid ${FARBE.feld}`, minWidth: 0 };
/** The label around a checkbox is the tap area: at least ZIEL high and wide. */
const kastenFlaeche = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: ZIEL, minWidth: ZIEL };
const kasten = { width: 24, height: 24 };

/** One child at an iPad on the teacher's device: chosen for the task, its name, where it sits, out. */
function KindZeile({
  stand,
  kind,
  gewaehlt,
  onWahl,
  gesperrt = false,
  onGesetzt,
  schrittFrei,
}: {
  stand: Stand;
  kind: Kind;
  gewaehlt?: boolean | undefined;
  onWahl?: ((ja: boolean) => void) | undefined;
  /** Its iPad does a task already: not free for another. */
  gesperrt?: boolean;
  /** Called with the Gerät select just used, before the request (its row may move to another container). */
  onGesetzt: (kind: string, element: Element) => void;
  /** The double-tap guard of the whole list (see GeraeteUndKinder): a row's own stamp would not survive its removal. */
  schrittFrei: (pruefen: boolean) => boolean;
}) {
  const { anfragen } = useStunde();
  const [name, setName] = useState(kind.name);
  // The row stays mounted (focus survives a rename), so the field follows the name it is given: a new child that
  // reuses an id or a rename from elsewhere shows at once and no stale value is sent back on blur.
  const [gesehen, setGesehen] = useState(kind.name);
  if (gesehen !== kind.name) {
    setGesehen(kind.name);
    setName(kind.name);
  }
  const platz = stand.sitzt[kind.id] ?? '';
  const umbenennen = () => {
    const gewollt = name.trim() !== '' && name !== kind.name;
    // After a request the field also follows the stored name (the host normalizes: "Kurt " stays "Kurt").
    if (gewollt) anfragen({ typ: 'kindUmbenennen', kind: kind.id, name });
    setName(kind.name);
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 18 }}>
      {onWahl && (
        <label style={kastenFlaeche}>
          <input
            type="checkbox"
            checked={gewaehlt && !gesperrt}
            disabled={gesperrt}
            onChange={(e) => onWahl(e.target.checked)}
            style={kasten}
            aria-label={`${kind.name} macht mit`}
          />
        </label>
      )}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={umbenennen}
        onKeyDown={(e) => {
          if (e.key === 'Enter') umbenennen();
        }}
        aria-label={`Name von ${kind.name}`}
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        style={{ ...feld, width: 180 }}
      />
      <select
        value={platz}
        aria-label={`Gerät von ${kind.name}`}
        data-kind={kind.id}
        style={{ ...feld, ...AUSWAHL }}
        onChange={(e) => {
          onGesetzt(kind.id, e.target);
          anfragen(e.target.value === '' ? { typ: 'kindVerlaesst', kind: kind.id } : { typ: 'kindSetzen', kind: kind.id, geraet: e.target.value });
        }}
      >
        <option value="">kein Gerät</option>
        {stand.geraete.slice(1).map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
      <button type="button" data-fokus-nie="" style={klein} aria-label={`${kind.name} aus der Stunde nehmen`} onClick={() => {
          if (schrittFrei(true)) anfragen({ typ: 'kindWeg', kind: kind.id });
        }}>
        ✕
      </button>
    </div>
  );
}

/**
 * „Geräte und Kinder“ on the teacher's device: the one record of who sits where. Every iPad
 * brings the names stored on it; here they are taken over, renamed, moved or taken out — the iPad then keeps
 * exactly these names. The ticks choose who gets the next task: a whole iPad or single children — of the iPads
 * that do no task yet (several tasks side by side, an iPad in one at most).
 */
/**
 * `ansagen: false` where the same lesson message already has its live region on the page (the running round's
 * bar or end page, under „Weitere Aufgabe“): it is shown here, but said once.
 */
export function GeraeteUndKinder({
  abgewaehlt,
  onAbgewaehlt,
  ansagen = true,
}: {
  abgewaehlt: ReadonlySet<string>;
  onAbgewaehlt: (neu: ReadonlySet<string>) => void;
  ansagen?: boolean;
}) {
  const { sitzung, verbunden, anfragen, meldung, meldungNr } = useStunde();
  // The host applies a removal at once and the next child's ✕ moves under the finger: a double tap removed two
  // children (and their iPad then keeps only the rest). The app's one stamp (ui/uebungen/entprellen.ts), shared by all
  // rows and with „… entfernen“ of the connection list (NetzSeite).
  const schrittFrei = useSchrittSperre();
  const [neu, setNeu] = useState<Readonly<Record<string, string>>>({});
  const fokusRef = useRef<{ kind: string; element: Element; bis: number } | undefined>(undefined);
  const wurzel = useRef<HTMLElement>(null);
  const gesetzt = (kind: string, element: Element) => {
    fokusRef.current = { kind, element, bis: Date.now() + 2000 };
  };
  // A moved row is remounted in its new container and focus falls to the page: give it back to its Gerät select.
  useLayoutEffect(() => {
    const f = fokusRef.current;
    if (!f || f.element.isConnected) return;
    fokusRef.current = undefined;
    if (Date.now() > f.bis) return;
    wurzel.current?.querySelector<HTMLElement>(`select[data-kind="${CSS.escape(f.kind)}"]`)?.focus();
  });
  const stand = sitzung?.rolle === 'gastgeber' ? sitzung.stand : undefined;
  // A child taken out leaves no mark behind: its id may be given to the next child.
  useEffect(() => {
    if (!stand) return;
    const rest = abgewaehltBereinigt(stand, abgewaehlt);
    if (rest !== abgewaehlt) onAbgewaehlt(rest);
  }, [stand, abgewaehlt, onAbgewaehlt]);
  if (!stand) return null;
  const ipads = stand.geraete.slice(1);
  const ohne = ohneGeraet(stand);
  const waehlen = (ids: readonly string[], ja: boolean) => {
    const s = new Set(abgewaehlt);
    for (const id of ids) {
      if (ja) s.delete(id);
      else s.add(id);
    }
    onAbgewaehlt(s);
  };

  return (
    // role=group: the focus rescue stops here. A child without a device has no „Dazu“ beside it, and the rescue went on to
    // „Für … starten ▶“ below, where the next Enter started a task.
    <section ref={wurzel} role="group" aria-label="Geräte und Kinder" onKeyDownCapture={ohneTastenwiederholung} style={{ display: 'flex', flexDirection: 'column', gap: 14, border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 14 }}>
      <h2 style={{ margin: 0, fontSize: 24 }}>Geräte und Kinder</h2>
      {ipads.length === 0 && <p style={{ margin: 0, color: FARBE.leise }}>Noch kein iPad verbunden.</p>}
      {ipads.map((g) => {
        const kinder = kinderAn(stand, g.id);
        const besetzt = aufgabeVon(stand, g.id);
        const alle = !besetzt && kinder.length > 0 && kinder.every((k) => !abgewaehlt.has(k.id));
        const getrennt = verbunden.find((v) => v.id === g.id)?.getrennt === true;
        const eingabe = neu[g.id] ?? '';
        return (
          // Removing a child sends at once: the focus never moves on to the next child's ✕ (FOKUS_NIE); the rescue lands on this block's „Dazu“ (harmless with an empty field).
          // No data-fokus-weiter here: „Dazu“ is always a free neighbour in the block, and marking it FOKUS_NIE would send the focus on to the next block's controls.
          // A named group: „Dazu“ is there once per iPad, and the focus lands on it after a removal.
          <div key={g.id} role="group" aria-label={g.name} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${FARBE.rand}`, paddingTop: 10 }}>
            <label style={{ ...kastenFlaeche, justifyContent: 'flex-start', flexWrap: 'wrap', fontSize: 20 }}>
              <input
                type="checkbox"
                checked={alle}
                disabled={kinder.length === 0 || besetzt !== undefined}
                onChange={(e) => waehlen(kinder.map((k) => k.id), e.target.checked)}
                style={kasten}
                aria-label={`${g.name} macht mit`}
              />
              <strong>{g.name}</strong>
              {getrennt && <span style={{ color: FARBE.fehler, fontSize: 16 }}>getrennt</span>}
              {besetzt && <span style={{ color: FARBE.leise, fontSize: 16 }}>macht {aufgabeName(besetzt.aufgabe)}</span>}
            </label>
            {kinder.length === 0 && <p style={{ margin: 0, color: FARBE.leise }}>Niemand an diesem iPad.</p>}
            {kinder.map((k) => (
              <KindZeile
                key={k.id}
                stand={stand}
                kind={k}
                gewaehlt={!abgewaehlt.has(k.id)}
                onWahl={(ja) => waehlen([k.id], ja)}
                gesperrt={besetzt !== undefined}
                onGesetzt={gesetzt}
                schrittFrei={schrittFrei}
              />
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (eingabe.trim() === '') return;
                if (anfragen({ typ: 'kindNeu', name: eingabe, geraet: g.id })) setNeu({ ...neu, [g.id]: '' });
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                value={eingabe}
                onChange={(e) => setNeu({ ...neu, [g.id]: e.target.value })}
                aria-label={`Neues Kind an ${g.name}`}
                placeholder={`＋ Kind an ${g.name}`}
                autoComplete="off"
                autoCapitalize="words"
                autoCorrect="off"
                spellCheck={false}
                style={{ ...feld, flex: 1 }}
              />
              <button type="submit" style={hauptknopf}>
                Dazu
              </button>
            </form>
          </div>
        );
      })}
      {ohne.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${FARBE.rand}`, paddingTop: 10 }}>
          <h3 style={{ margin: 0, fontSize: 18, color: FARBE.leise }}>Ohne Gerät</h3>
          {ohne.map((k) => (
            <KindZeile key={k.id} stand={stand} kind={k} onGesetzt={gesetzt} schrittFrei={schrittFrei} />
          ))}
        </div>
      )}
      {ansagen ? (
        <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
          {meldung ? hoerbar(meldung, meldungNr) : null}
        </Ansage>
      ) : (
        meldung && <p style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>{hoerbar(meldung, meldungNr)}</p>
      )}
    </section>
  );
}

/** On an iPad: who sits here — the teacher's device decides; „Namen ändern“ in an exercise sends changes there. */
export function AmGeraet() {
  const { sitzung, meldung, meldungNr } = useStunde();
  const stand = sitzung?.stand;
  if (!sitzung || !stand) return <p role="status">Warte auf das Lehrergerät …</p>;
  const hier = kinderAn(stand, sitzung.ich);
  return (
    <section aria-label="Kinder an diesem Gerät" style={{ display: 'flex', flexDirection: 'column', gap: 8, border: `2px solid ${FARBE.rand}`, borderRadius: 14, padding: 14 }}>
      <h2 style={{ margin: 0, fontSize: 24 }}>Kinder an diesem Gerät</h2>
      <p style={{ margin: 0, fontSize: 22 }}>{hier.length > 0 ? <NamenListe namen={hier.map((k) => k.name)} /> : 'Noch niemand.'}</p>
      <p style={{ margin: 0, color: FARBE.leise }}>Wer hier sitzt, legt das Lehrergerät fest. „Namen ändern“ in einer Übung schickt Änderungen dorthin.</p>
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
        {meldung ? hoerbar(meldung, meldungNr) : null}
      </Ansage>
    </section>
  );
}
