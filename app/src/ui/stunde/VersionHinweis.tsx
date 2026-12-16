import { FARBE, hauptknopf } from '../uebungen/stil';

/**
 * Stands instead of a card this iPad cannot draw because its bundled data differ from the host's (another app
 * version). Not read aloud. „Neu laden“ fetches the current app, as the error page does.
 */
export function VersionHinweis({ text = 'Diese Aufgabe passt nicht zur App-Version dieses iPads. Bitte die Seite neu laden.' }: { text?: string }) {
  return (
    <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
      <p style={{ margin: 0, color: FARBE.fehler, fontSize: 20 }}>{text}</p>
      <button type="button" style={hauptknopf} onClick={() => window.location.reload()}>
        Neu laden
      </button>
    </div>
  );
}
