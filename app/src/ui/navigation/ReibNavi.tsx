import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useZurueckGeste } from './useZurueckGeste';
import { ZIEL } from '../uebungen/stil';
import { useSchrittSperre } from '../uebungen/entprellen';
import { hintergrundradAn, verhaeltnis, zahnradzug } from '../../logic/navigation/getriebe';
import { entfalten, ohneZeiger, sanft } from '../../logic/navigation/rad';
import {
  OBEN,
  reibmasse,
  oberKnopf,
  gliederung,
  gruppenMitte,
  einrastenSeite,
  gruppeUnter,
  gruppenKeil,
  seiteBei,
  seiteUnter,
  seitenBreite,
  seitenKeil,
  zuGruppe,
  nachbar,
  wischen,
  wischErlaubt,
  type Lage,
} from '../../logic/navigation/ring';
import { WISCH_GESPERRT } from '../../logic/navigation/wischsperre';
import {
  OHNE_KASTEN,
  fokusMarke,
  farbeIn,
  flaechen,
  getriebeFarben,
  useDunkel,
  useWenigBewegung,
  type Flaechen,
  DURCHSICHT,
} from './farben';
import { Nabenraeder, RaederwerkHinten } from './Getriebe';
import { useGriff, useLage, useRingWeg, useVerlauf } from './lage';
import { MiniRad, RAD_FREIRAUM } from './MiniRad';
import type { Knoten } from '../../logic/navigation/baum';
import type { NaviProps } from './NaviProps';
import { Ring, Ringgeist, type Ringstueck } from './Ring';
import { Einblenden, Platzhalter, Rahmen } from './Rahmen';

const AUF_MS = 260;
/** The chosen area's outline on the lower wheel — off for a try. */
const BEREICH_UMRANDET = false;
const ZU_MS = 280;
/** The page wheel touches the area wheel with its bottom and turns the other way. */
const SEITENRAD: Lage = { versatz: Math.PI, richtung: -1 };

type Uebergang = { readonly art: 'auf' | 'zu'; readonly k: number };

/**
 * Two wheels coupled by friction: turning the main menu below turns the circle of all submenus
 * above, so that in a second step one turns the upper wheel to the target. Below the areas on a smaller
 * wheel, above all pages; they touch low on the screen. Turning the lower wheel brings the area's pages to the
 * contact; the upper wheel then turns page by page (and the lower one along). A tap on a page opens
 * it, on an area brings it to the contact.
 */
export function ReibNavi({
  baum,
  onSchritt,
  onSeite,
  onSchliessen,
  uebung,
  hinweis,
  startBereich,
  seiteZeigen,
  seiteGanz,
  mitte = 'Los!',
  obenMitte,
  startKnoten,
  onOrt,
  status,
}: NaviProps) {
  const wenigBewegung = useWenigBewegung();
  const dunkel = useDunkel();
  const f = flaechen(dunkel);
  const getriebe = getriebeFarben(dunkel, f.grund);
  // The page the app was on (the app remembers where it was).
  const [startSeite] = useState(() => {
    const k = gliederung(baum).seiten.findIndex((s) => s.knoten.id === startKnoten);
    return k >= 0 ? k : undefined;
  });
  // The first area stands whole at the pointer (the contact) on the start.
  const lage = useLage(
    wenigBewegung,
    (() => {
      if (startSeite !== undefined) return startSeite;
      const start = gliederung(baum);
      const i = start.gruppen.findIndex((g) => g.knoten.id === startBereich);
      // an area with an even number of pages: settle on a page beside its middle
      return einrastenSeite(gruppenMitte(start, Math.max(0, i)));
    })(),
  );
  const { stand, starte } = useVerlauf<Uebergang>(wenigBewegung);
  const { weg, hier, ringIndex, gl, oeffnen, zurueckBis, wechseln } = useRingWeg(
    baum,
    lage,
    onSchritt,
    onSeite,
    startSeite,
  );
  const offen = hier.art === 'seite' ? hier.knoten.id : null;
  useEffect(() => onOrt?.(offen), [offen, onOrt]);
  const flaeche = useRef<HTMLDivElement>(null);
  const [groesse, setGroesse] = useState({ b: 390, h: 700 });
  useEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const beobachter = new ResizeObserver(([eintrag]) => {
      if (eintrag) setGroesse({ b: eintrag.contentRect.width, h: eintrag.contentRect.height });
    });
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, [hier.art]);

  const { rOben, rUnten, kontakt, obenY, untenY } = reibmasse(groesse.b, groesse.h);
  const innenOben = rOben * 0.42;
  const innenUnten = rUnten * 0.42;
  // The upper hub button („Per QR aufnehmen“ sits in the middle of the upper wheel).
  // On an iPad the upper wheel's centre lies above the screen — the button then sits as high in the
  // wheel's inner hole as stays visible; on a phone exactly in the middle.
  const { r: knopfR, y: knopfY } = oberKnopf(rOben, obenY);
  const cx = groesse.b / 2;
  // The gear train from hub to hub (its geometry only changes with the screen).
  const zug = useMemo(
    () => zahnradzug({ x: cx, y: untenY }, { x: cx, y: obenY }),
    [cx, untenY, obenY],
  );
  const t = lage.t;
  const seiteJetzt = seiteBei(gl, t);
  const bereichJetzt = gl.seiten[seiteJetzt]?.gruppe ?? 0;

  // Opening, going back and the neighbour buttons ask the app's step guard: the second tap of a double tap lands on what
  // the new view shows there (an exercise's level or „Los ▶“, the wheel's piece under „Zurück“, the next neighbour button).
  const schrittFrei = useSchrittSperre();
  const seiteOeffnen = (k: number) => {
    if (stand || !gl.seiten[k] || !schrittFrei(true)) return;
    lage.anhalten();
    if (gl.seiten[k]?.knoten.kinder) {
      oeffnen(k);
      return;
    }
    // The page turns to the contact while it grows — back from it, it stands there.
    const n = gl.seiten.length;
    lage.gleiten(k + Math.round((lage.jetzt.current - k) / n) * n, AUF_MS);
    starte({ art: 'auf', k }, AUF_MS, () => oeffnen(k));
  };
  // The lower middle opens the exercise standing at the contact: turn, then press the middle.
  const mitteTippen = () => seiteOeffnen(seiteBei(gl, lage.jetzt.current));
  const zurueck = (i: number) => {
    if (stand) return;
    const k = zurueckBis(i);
    if (k !== undefined) starte({ art: 'zu', k }, ZU_MS);
  };
  const eineEbene = () => zurueck(weg.length - 2);
  // The buttons (breadcrumb, „Zurück“, the small wheel) ask the guard; the system's back gesture does not (it moved the
  // history already).
  const zurueckTipp = (i: number) => {
    if (schrittFrei(true)) zurueck(i);
  };
  const eineEbeneTipp = () => zurueckTipp(weg.length - 2);
  const wechselnTipp = (k: Parameters<typeof wechseln>[0]) => {
    if (schrittFrei(true)) wechseln(k);
  };
  useZurueckGeste(offen, eineEbene);

  const griff = useGriff(
    gl,
    lage,
    (x, y) => {
      if (obenMitte && Math.hypot(x - cx, y - knopfY) <= knopfR) {
        // A tap on the button; dragging from it still turns the upper wheel.
        return { cx, cy: obenY, lage: SEITENRAD, einrasten: einrastenSeite, tippen: () => obenMitte.onTippen() };
      }
      // Gears behind, where neither wheel covers them, turn too.
      const frei = Math.hypot(x - cx, y - untenY) > rUnten && Math.hypot(x - cx, y - obenY) > rOben;
      const hinten = frei ? hintergrundradAn(zug, x, y) : undefined;
      if (hinten) {
        const w = seitenBreite(gl);
        return {
          cx: hinten.x,
          cy: hinten.y,
          lage: OBEN,
          // its turn → the lower hub gear's turn (−t·w) → t
          dt: (winkel: number) => -winkel / (verhaeltnis(hinten.name) * w),
          einrasten: einrastenSeite,
          tippen: () => undefined,
        };
      }
      return y < kontakt
        ? {
            cx,
            cy: obenY,
            lage: SEITENRAD,
            einrasten: einrastenSeite,
            tippen: (winkel, abstand) => {
              if (abstand >= innenOben && abstand <= rOben) {
                seiteOeffnen(seiteUnter(gl, winkel, lage.jetzt.current, SEITENRAD));
              }
            },
          }
        : {
            cx,
            cy: untenY,
            lage: OBEN,
            // Both wheels settle on every page of the upper one,
            // not only on the areas' middles.
            einrasten: einrastenSeite,
            tippen: (winkel, abstand) => {
              if (abstand < innenUnten) mitteTippen();
              else if (abstand <= rUnten) {
                const i = gruppeUnter(gl, winkel, lage.jetzt.current);
                lage.gleiten(einrastenSeite(zuGruppe(gl, i, lage.jetzt.current)));
              }
            },
          };
    },
    !!stand,
  );

  if (hier.art === 'seite') {
    const ebene = weg[ringIndex]?.knoten ?? baum;
    const bereich = weg[ringIndex + 1]?.knoten ?? hier.knoten;
    const echt = hier.knoten.seite ? seiteZeigen?.(hier.knoten.seite) : undefined;
    const ganz = !!hier.knoten.seite && !!seiteGanz?.(hier.knoten.seite);
    // a page may divide the height itself (`seiteGanz`)
    const blattMasse: CSSProperties = ganz
      ? { height: '100%', overflow: 'hidden' }
      : { minHeight: '100%', padding: `12px 12px ${RAD_FREIRAUM}px` };
    const vorige = nachbar(bereich, hier.knoten, -1);
    const naechste = nachbar(bereich, hier.knoten, 1);
    return (
      <Rahmen
        weg={weg.map((s) => s.knoten)}
        onSprung={zurueckTipp}
        onSchliessen={onSchliessen}
        uebung={uebung}
        status={status}
      >
        <Wischflaeche
          key={hier.knoten.id}
          onWisch={(r) => {
            const ziel = r === 1 ? naechste : vorige;
            if (ziel) wechseln(ziel);
          }}
        >
          <Nachbarn vorige={vorige} naechste={naechste} onWechseln={wechselnTipp} f={f} />
          <div style={{ flex: 1, minHeight: 0 }}>
            <Einblenden>
              {echt ? (
                // The real page scrolls inside; room at the bottom for the small wheel. The pages are
                // drawn for light only (white rows, inherited text), so they stand on a light sheet —
                // in dark mode their text would be hard to read.
                <div
                  data-seitenscroll=""
                  style={{
                    height: '100%',
                    overflowY: ganz ? 'hidden' : 'auto',
                    // scrollIntoView and focus scrolling stop above the small wheel, not under it
                    scrollPaddingBottom: RAD_FREIRAUM,
                    touchAction: 'manipulation',
                    WebkitOverflowScrolling: 'touch',
                  }}
                >
                  <div
                    data-blatt="hell"
                    style={{
                      maxWidth: 680,
                      boxSizing: 'border-box',
                      margin: '0 auto',
                      background: '#fff',
                      color: '#1d232a',
                      colorScheme: 'light',
                      borderRadius: '12px 12px 0 0',
                      ...blattMasse,
                    }}
                  >
                    {echt}
                  </div>
                </div>
              ) : (
                <Platzhalter
                  knoten={hier.knoten}
                  farbe={farbeIn(baum, hier.knoten)}
                  zurueck={undefined}
                  onZurueck={eineEbeneTipp}
                  hinweis={hinweis}
                />
              )}
            </Einblenden>
          </div>
        </Wischflaeche>
        <MiniRad baum={baum} eltern={ebene} hier={bereich} onZurueck={eineEbeneTipp} />
      </Rahmen>
    );
  }

  const q = stand ? sanft(stand.p) : 1;
  const bewegt = stand?.m.k;
  const deckung = stand ? (stand.m.art === 'auf' ? 1 - q : q) : 1;
  const bereiche: Ringstueck[] = gl.gruppen.map((g, i) => ({
    id: `bereich-${g.knoten.id}`,
    knoten: g.knoten,
    keil: gruppenKeil(gl, i, t),
    farbe: farbeIn(baum, g.knoten),
    deckung,
    markiert: BEREICH_UMRANDET && !stand && i === bereichJetzt,
    waehlen: () => lage.gleiten(einrastenSeite(zuGruppe(gl, i, lage.jetzt.current))),
    zeigen: (sichtbar) => {
      // A glide under way still moves the piece: it counts as visible only once the wheel rests.
      if (!stand && !(sichtbar && !lage.bewegt())) lage.gleiten(einrastenSeite(zuGruppe(gl, i, lage.jetzt.current)));
    },
  }));
  const seiten: Ringstueck[] = gl.seiten.map((s, k) => ({
    id: `seite-${s.knoten.id}`,
    knoten: s.knoten,
    keil: seitenKeil(gl, k, t, SEITENRAD),
    farbe: farbeIn(baum, s.knoten),
    deckung: k === bewegt ? 0 : deckung,
    markiert: !stand && k === seiteJetzt,
    waehlen: () => seiteOeffnen(k),
    zeigen: (sichtbar) => {
      if (stand || (sichtbar && !lage.bewegt())) return;
      const n = gl.seiten.length;
      lage.gleiten(k + Math.round((lage.jetzt.current - k) / n) * n);
    },
    // a page standing in two areas: say which one
    bezeichnung: `${s.knoten.name} · ${gl.gruppen[s.gruppe]?.knoten.name ?? ''}`,
  }));
  const geist = (() => {
    if (!stand || bewegt === undefined) return undefined;
    const s = gl.seiten[bewegt];
    if (!s) return undefined;
    const a = stand.m.art === 'auf' ? q : 1 - q;
    const keil = seitenKeil(gl, bewegt, t, SEITENRAD);
    return {
      keil: entfalten(keil, 1, keil.mitte, a)[0] ?? keil,
      innen: innenOben * (1 - a),
      farbe: farbeIn(baum, s.knoten),
    };
  })();

  return (
    <Rahmen
      weg={weg.map((s) => s.knoten)}
      onSprung={zurueckTipp}
      onSchliessen={onSchliessen}
      uebung={uebung}
      status={status}
    >
      <div ref={flaeche} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        <svg
          width={groesse.b}
          height={groesse.h}
          viewBox={`0 0 ${groesse.b} ${groesse.h}`}
          style={{
            display: 'block',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none',
          }}
          // where the wheels stand, for the local checks
          data-kontakt={kontakt}
          data-unten-y={untenY}
          data-unten-r={rUnten}
          data-oben-y={obenY}
          data-oben-r={rOben}
          {...griff}
        >
          {/* the works behind the wheels, seen through the rings */}
          <RaederwerkHinten
            zug={zug}
            unten={-t * seitenBreite(gl)}
            farben={getriebe}
            deckung={deckung}
          />
          <Ring
            stuecke={bereiche}
            cx={cx}
            cy={untenY}
            innen={innenUnten}
            aussen={rUnten}
            schriftGrund={15}
            durchsicht={DURCHSICHT}
            f={f}
          />
          <Ring
            stuecke={seiten}
            cx={cx}
            cy={obenY}
            innen={innenOben}
            aussen={rOben}
            schriftGrund={16}
            durchsicht={DURCHSICHT}
            f={f}
          />
          {/* the hub gears, different in size; the train between them makes the ratio right */}
          <Nabenraeder
            zug={zug}
            unten={-t * seitenBreite(gl)}
            farben={getriebe}
            deckung={deckung}
          />
          {/* the upper middle: „Per QR aufnehmen“ */}
          {obenMitte && (
            <g
              role="button"
              tabIndex={0}
              aria-label={obenMitte.name}
              style={OHNE_KASTEN}
              onFocus={(e) => fokusMarke(e.currentTarget, true, f.text)}
              onBlur={(e) => fokusMarke(e.currentTarget, false, f.text)}
              opacity={deckung}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  obenMitte.onTippen();
                }
              }}
              onClick={(e) => {
                if (ohneZeiger(e)) obenMitte.onTippen();
              }}
            >
              <circle cx={cx} cy={knopfY} r={knopfR} fill={f.grund} opacity={0.92} stroke={f.text} strokeOpacity={0.25} />
              <text
                x={cx}
                y={knopfY - knopfR * 0.14}
                textAnchor="middle"
                dominantBaseline="central"
                fill={f.text}
                fontSize={knopfR * 0.52}
                fontWeight={800}
                style={{ pointerEvents: 'none' }}
              >
                QR
              </text>
              <text
                x={cx}
                y={knopfY + knopfR * 0.42}
                textAnchor="middle"
                dominantBaseline="central"
                fill={f.text}
                fontSize={Math.max(10, knopfR * 0.24)}
                style={{ pointerEvents: 'none' }}
              >
                {obenMitte.kurz}
              </text>
            </g>
          )}
          {/* the lower middle: opens the exercise at the contact */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`${mitte} – Übung öffnen`}
            style={OHNE_KASTEN}
            onFocus={(e) => fokusMarke(e.currentTarget, true, f.text)}
            onBlur={(e) => fokusMarke(e.currentTarget, false, f.text)}
            opacity={deckung}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                mitteTippen();
              }
            }}
            onClick={(e) => {
              if (ohneZeiger(e)) mitteTippen();
            }}
          >
            <circle
              cx={cx}
              cy={untenY}
              // at least a 44 px target (r 22); the hub (innenUnten >= 37 px) still holds it
              r={Math.max(22, rUnten * 0.14)}
              fill={f.grund}
              opacity={0.9}
            />
            <text
              x={cx}
              y={untenY}
              textAnchor="middle"
              dominantBaseline="central"
              fill={f.text}
              fontSize={Math.max(12, rUnten * 0.09)}
              fontWeight={700}
              style={{ pointerEvents: 'none' }}
            >
              {mitte}
            </text>
          </g>
          {/* where the wheels touch: the page there and its area are the chosen ones */}
          <path
            d={`M${cx - 10} ${kontakt}h20M${cx} ${kontakt - 10}v20`}
            stroke={f.text}
            strokeWidth={2}
            opacity={stand ? 0 : 0.5}
            style={{ pointerEvents: 'none' }}
          />
          {geist && (
            <Ringgeist
              keil={geist.keil}
              cx={cx}
              cy={obenY}
              innen={geist.innen}
              aussen={rOben}
              farbe={geist.farbe}
              deckung={1}
            />
          )}
        </svg>
      </div>
    </Rahmen>
  );
}

/**
 * A page's area for swiping to the page beside it. Not when the finger starts
 * on something that scrolls sideways itself (a wide table) or takes text, nor while the page holds unsaved text
 * (an element with `data-wisch-gesperrt`).
 */
function Wischflaeche({
  onWisch,
  children,
}: {
  onWisch: (richtung: -1 | 1) => void;
  children: ReactNode;
}) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return (
    <div
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
      onTouchStart={(e) => {
        const p = e.touches[0];
        start.current =
          e.touches.length === 1 && p && wischErlaubt(window.visualViewport?.scale) && !eigeneGeste(e.target, e.currentTarget) &&
          !e.currentTarget.querySelector(`[${WISCH_GESPERRT}]`)
            ? { x: p.clientX, y: p.clientY, t: e.timeStamp }
            : null;
      }}
      onTouchEnd={(e) => {
        const s = start.current;
        const p = e.changedTouches[0];
        start.current = null;
        // zoomed in by now (pinch slip): the drag panned the page, it is no swipe
        if (!s || !p || !wischErlaubt(window.visualViewport?.scale)) return;
        const r = wischen(p.clientX - s.x, p.clientY - s.y, e.timeStamp - s.t);
        if (r !== 0) onWisch(r);
      }}
    >
      {children}
    </div>
  );
}

/**
 * The target scrolls sideways itself, is a field to type in, or marks its own drag (`data-ohne-wisch`, e.g. the coins
 * of „Zahlen und Preise“, which also set touch-action: none): its own gesture.
 */
function eigeneGeste(ziel: EventTarget, bis: Element): boolean {
  for (let el = ziel instanceof Element ? ziel : null; el && el !== bis; el = el.parentElement) {
    if (el.matches('input, textarea, select, canvas, video, [aria-label="Kind wählen"], [data-ohne-wisch]'))
      return true;
    // the page's own scroll box scrolls up and down only
    if (el.hasAttribute('data-seitenscroll')) continue;
    const x = getComputedStyle(el).overflowX;
    if ((x === 'auto' || x === 'scroll') && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

/** The pages beside this one in its area, to tap as well as to swipe to. */
function Nachbarn({
  vorige,
  naechste,
  onWechseln,
  f,
}: {
  vorige: Knoten | undefined;
  naechste: Knoten | undefined;
  onWechseln: (k: Knoten) => void;
  f: Flaechen;
}) {
  if (!vorige && !naechste) return null;
  // No neighbour on this side (first or last page of the area): a spacer of the same size, not an unnamed
  // disabled button.
  const knopf = (k: Knoten | undefined, text: string, rechts: boolean) => {
    if (!k) return <div aria-hidden="true" style={{ flex: 1, minWidth: 0, minHeight: ZIEL }} />;
    return (
      <button
        type="button"
        aria-label={`Nebenan: ${k.name}`}
        onClick={() => onWechseln(k)}
        onFocus={(e) => fokusMarke(e.currentTarget, true, f.text)}
        onBlur={(e) => fokusMarke(e.currentTarget, false, f.text)}
        style={{
          ...OHNE_KASTEN,
          background: 'none',
          border: 'none',
          color: f.text,
          fontSize: 14,
          padding: '6px 4px',
          minHeight: ZIEL,
          textAlign: rechts ? 'right' : 'left',
          flex: 1,
          minWidth: 0,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {text}
      </button>
    );
  };
  return (
    <div style={{ display: 'flex', maxWidth: 680, width: '100%', margin: '0 auto', flexShrink: 0 }}>
      {knopf(vorige, vorige ? `‹ ${vorige.name}` : '', false)}
      {knopf(naechste, naechste ? `${naechste.name} ›` : '', true)}
    </div>
  );
}
