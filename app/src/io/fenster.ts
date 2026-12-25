// Two windows of the app side by side on one iPad (Split View) are both in sight: each took the lesson back from the
// other, without end. So a page asks the others before it takes the lesson by itself. No answer within FRAGE_MS (no
// other window, a hidden, suspended, closed or crashed one, an older app, no BroadcastChannel): nobody has it.

/** Long enough for a page in sight to answer; every return by itself waits this long. */
export const FRAGE_MS = 300;
const NAME = 'englisch-stunde';

export interface Frage {
  /** The asking page (random), decides between two that ask at the same moment. */
  readonly von: string;
  /** 1 = it was in the lesson or starts anew, 0 = it only looks whether the other window still has it. */
  readonly rang: number;
}

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

export class Fenster {
  readonly ich = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  private kanal: BroadcastChannel | undefined;
  private readonly wartende = new Set<() => void>();

  /** Answers the other pages' questions with `hat` until the returned function is called. */
  oeffnen(hat: (frage: Frage) => boolean): () => void {
    let kanal: BroadcastChannel;
    try {
      kanal = new BroadcastChannel(NAME);
    } catch {
      return () => undefined; // blocked or missing: as if this were the only window
    }
    this.kanal = kanal;
    kanal.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (!istObjekt(data)) return;
      if (data.t === 'hier' && data.an === this.ich) this.nachgeben();
      else if (data.t === 'frage' && typeof data.von === 'string' && typeof data.rang === 'number' && hat({ von: data.von, rang: data.rang })) {
        kanal.postMessage({ t: 'hier', an: data.von });
      }
    };
    return () => {
      kanal.close();
      if (this.kanal === kanal) this.kanal = undefined;
    };
  }

  /** This page's open question is answered: the other one has the lesson, or goes first. */
  nachgeben(): void {
    for (const f of [...this.wartende]) f();
  }

  /** Whether another page in sight has the lesson (or is just taking it). */
  belegt(rang: number): Promise<boolean> {
    const kanal = this.kanal;
    if (!kanal) return Promise.resolve(false);
    return new Promise((fertig) => {
      const ende = (ja: boolean) => {
        window.clearTimeout(uhr);
        this.wartende.delete(da);
        fertig(ja);
      };
      const da = () => ende(true);
      const uhr = window.setTimeout(() => ende(false), FRAGE_MS);
      this.wartende.add(da);
      kanal.postMessage({ t: 'frage', von: this.ich, rang });
    });
  }
}
