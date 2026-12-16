import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Knoten } from '../../logic/navigation/baum';
import { ZIEL } from '../uebungen/stil';
import { OHNE_KASTEN, flaechen, useDunkel, useWenigBewegung } from './farben';

const ohneRahmen: CSSProperties = {
  border: 'none',
  background: 'transparent',
  font: 'inherit',
  color: 'inherit',
  padding: '6px 4px',
  cursor: 'pointer',
  // A step of the way is a tap target for a child (iPad): 44 px high, the text centred in it.
  minHeight: ZIEL,
  minWidth: ZIEL,
};

/**
 * The frame over the whole screen: the way from the start at the top (each step tappable), the
 * exercise line below it, then the navigation itself.
 */
export function Rahmen({
  weg,
  onSprung,
  onSchliessen,
  uebung,
  status,
  children,
}: {
  weg: readonly Knoten[];
  onSprung: (index: number) => void;
  onSchliessen?: (() => void) | undefined;
  uebung?: string | undefined;
  /** One short line at the right of the way. */
  status?: string | undefined;
  children: ReactNode;
}) {
  const dunkel = useDunkel();
  const f = flaechen(dunkel);
  return (
    <div
      role="dialog"
      aria-label={onSchliessen ? 'Navigation (Probe)' : 'Navigation'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        background: f.grund,
        color: f.text,
        fontFamily: 'system-ui, sans-serif',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        overscrollBehavior: 'none',
        // Inherited by every field: no tap box (see OHNE_KASTEN).
        WebkitTapHighlightColor: OHNE_KASTEN.WebkitTapHighlightColor,
      }}
    >
      <nav
        aria-label="Weg"
        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 4px 4px 10px' }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            fontSize: 16,
          }}
        >
          {weg.map((k, i) => (
            <span key={k.id} style={{ display: 'inline-flex', alignItems: 'center' }}>
              {i > 0 && <span style={{ color: f.leise, padding: '0 2px' }}>›</span>}
              {i < weg.length - 1 ? (
                <button
                  type="button"
                  style={{ ...ohneRahmen, textDecoration: 'underline' }}
                  onClick={() => onSprung(i)}
                >
                  {k.name}
                </button>
              ) : (
                <strong style={{ padding: '6px 4px', minHeight: ZIEL, display: 'inline-flex', alignItems: 'center' }}>{k.name}</strong>
              )}
            </span>
          ))}
        </div>
        {/* always mounted: a live region inserted together with its text is often not announced (WCAG 4.1.3);
            empty it is out of the flex flow (absolute), so it takes no room and adds no gap */}
        <span
          role="status"
          title={status || undefined}
          style={
            status
              ? {
                  fontSize: 12,
                  color: f.leise,
                  maxWidth: '45%',
                  // wraps (never cut off with an ellipsis): the whole text must be readable without hover
                  overflowWrap: 'anywhere',
                  lineHeight: 1.25,
                  padding: '0 6px',
                }
              : { position: 'absolute', width: 1, height: 1, overflow: 'hidden' }
          }
        >
          {status}
        </span>
        {onSchliessen && (
          <button
            type="button"
            aria-label="Probe beenden"
            onClick={onSchliessen}
            style={{ ...ohneRahmen, width: 44, height: 44, fontSize: 22 }}
          >
            ✕
          </button>
        )}
      </nav>
      <div role="status">
        {uebung && (
          <div
            style={{
              margin: '0 10px 8px',
              padding: '8px 12px',
              borderRadius: 10,
              background: dunkel ? '#3b2f0b' : '#fff4d6',
              fontWeight: 600,
            }}
          >
            {uebung}
          </div>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {children}
      </div>
    </div>
  );
}

/** A page appears out of the field that grew over the screen: it fades in, a little from below. */
export function Einblenden({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const wenigBewegung = useWenigBewegung();
  useEffect(() => {
    if (wenigBewegung) return;
    ref.current?.animate(
      [
        { opacity: 0, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 200, easing: 'ease-out' },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page appears
  }, []);
  return (
    <div ref={ref} style={{ height: '100%' }}>
      {children}
    </div>
  );
}

/** A page at the end of the tree without a page behind it yet: only where it lives. */
export function Platzhalter({
  knoten,
  farbe,
  zurueck,
  onZurueck,
  hinweis,
}: {
  knoten: Knoten;
  farbe: string;
  zurueck: Knoten | undefined;
  onZurueck: () => void;
  hinweis?: string | undefined;
}) {
  const f = flaechen(useDunkel());
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '0 12px 12px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: farbe,
          color: '#fff',
          borderRadius: 14,
          padding: '28px 18px',
          fontSize: 30,
          fontWeight: 700,
          opacity: knoten.geplant ? 0.6 : 1,
        }}
      >
        {knoten.name}
      </div>
      {hinweis && <p style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{hinweis}</p>}
      <p style={{ margin: 0, fontSize: 17 }}>
        {knoten.geplant
          ? 'Diese Seite ist geplant und kommt noch.'
          : `Hier kommt die Seite „${knoten.name}“ hin.`}
      </p>
      <div style={{ flex: 1 }} />
      {zurueck && (
        <button
          type="button"
          onClick={onZurueck}
          style={{
            padding: '16px',
            fontSize: 18,
            borderRadius: 12,
            border: 'none',
            background: f.zurueck,
            color: f.text,
          }}
        >
          ↩ Zurück zu {zurueck.name}
        </button>
      )}
    </div>
  );
}
