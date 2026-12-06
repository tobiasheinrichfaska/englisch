import { FARBE, ZIEL, knopf } from './stil';

/** The levels of an exercise as numbered buttons, the chosen one green, its name below. */
export function LevelWahl({ namen, nr, onLevel }: { namen: readonly string[]; nr: number; onLevel: (nr: number) => void }) {
  if (namen.length < 2) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div role="group" aria-label="Level wählen" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 18, color: FARBE.leise, fontWeight: 700, marginRight: 4 }}>Level</span>
        {namen.map((name, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={i === nr}
            aria-label={`Level ${i + 1}: ${name}`}
            onClick={() => onLevel(i)}
            style={{
              ...knopf,
              minWidth: 52,
              minHeight: ZIEL,
              padding: '10px 14px',
              ...(i === nr ? { background: FARBE.gruen, color: '#fff' } : {}),
            }}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <p style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
        Level {nr + 1}: {namen[nr]}
      </p>
    </div>
  );
}
