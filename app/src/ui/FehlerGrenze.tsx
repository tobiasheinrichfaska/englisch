import { Component, type ErrorInfo, type ReactNode } from 'react';
import { unterRand } from '../logic/stunde/passung';
import { FARBE, hauptknopf } from './uebungen/stil';

/** What stands instead of a page that failed to render. Nothing is deleted: names and places stay stored. */
export function FehlerSeite({ onNeuLaden }: { onNeuLaden: () => void }) {
  return (
    <main style={{ padding: `24px 24px ${unterRand(24)}`, fontFamily: 'system-ui, sans-serif', color: FARBE.text, maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ fontSize: 28 }}>Hier ist etwas schiefgegangen</h1>
      <p role="alert" style={{ fontSize: 20 }}>
        Das ist nicht deine Schuld. Lade die Seite neu – deine Namen bleiben erhalten.
      </p>
      <button type="button" style={hauptknopf} onClick={onNeuLaden}>
        Neu laden
      </button>
    </main>
  );
}

/** Catches a render exception of the whole app: a calm message with „Neu laden“ instead of a blank page. */
export class FehlerGrenze extends Component<{ children: ReactNode }, { fehler: boolean }> {
  override state = { fehler: false };

  static getDerivedStateFromError(): { fehler: boolean } {
    return { fehler: true };
  }

  override componentDidCatch(fehler: Error, info: ErrorInfo): void {
    console.error('Darstellungsfehler', fehler, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.fehler ? <FehlerSeite onNeuLaden={() => window.location.reload()} /> : this.props.children;
  }
}
