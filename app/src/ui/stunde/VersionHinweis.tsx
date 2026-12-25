import { Ansage } from '../Ansage';
import { FARBE, hauptknopf } from '../uebungen/stil';

/**
 * Stands instead of a card this iPad cannot draw because its bundled data differ from the host's (another app
 * version), or above one that may differ from the host's. Not read aloud. „Neu laden“ fetches the current app, as the
 * error page does; `knopf` false: this iPad is not the one to reload.
 */
export function VersionHinweis({ text = 'Diese Aufgabe passt nicht zur App-Version dieses iPads. Bitte die Seite neu laden.', knopf = true }: { text?: string; knopf?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 20 }}>{text}</Ansage>
      {knopf && (
        <button type="button" style={hauptknopf} onClick={() => window.location.reload()}>
          Neu laden
        </button>
      )}
    </div>
  );
}
