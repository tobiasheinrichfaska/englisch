import { Ansage } from '../Ansage';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { anhalten } from '../../io/vorlesen';
import { KEIN_KIND_DABEI, ichTue, mitGeraet } from '../../logic/stunde/anzeige';
import { zuhoerenMoeglich } from '../../logic/stunde/ablauf';
import { darfBlaettern, dranBei, istGastgeber, kinderAn, kinderDerAufgabe, leserBei, schnappenDarf, type LaufendeUebung, type Stand } from '../../logic/stunde/stunde';
import { tippWirkt, type FussLage } from '../../logic/fokus/tipp';
import { rundenSchritte, verbBei } from '../../logic/uebungen/runde';
import type { RundenLevel } from '../../logic/uebungen/typen';
import { unterRand } from '../../logic/stunde/passung';
import { FARBE, NAME_UMBRUCH, hauptknopf, knopf } from '../uebungen/stil';
import { FOKUS_NIE } from '../fokusRettung';
import { LeserWahl } from './LeserWahl';
import { useStunde } from './stunde';
import { ANTWORT_MS, tippHolen, tippMerken as merkeTipp, tippVergessen as vergissTipp } from './fussTipp';
import { hoerbar } from '../../logic/meldungen/wiederholung';

/** After the state changed (see fussTipp.ts): puts the focus back into the bar when this device's tap lost it (see above). */
function fokusNachTipp(fuss: HTMLElement, jetzt: FussLage) {
  const tipp = tippHolen();
  const aktiv = document.activeElement;
  // The bar itself holding the focus (after an earlier card, or put there by the rescue) counts as lost, too.
  if (!tipp || (aktiv && aktiv !== document.body && aktiv !== fuss && document.contains(aktiv))) return;
  if (tipp.bis < Date.now()) {
    vergissTipp();
    return;
  }
  // Only the change this tap causes counts: not one of another device, not a refused request.
  if (!tippWirkt(tipp, jetzt, Date.now())) return;
  // The tapped button first, then „Weiter“; a backwards control (FOKUS_NIE, „◀ Zurück“) is never the fallback of a
  // forward tap: its next Enter would go back a card. Nothing usable left → the bar itself holds the focus.
  const ziel = [tipp.knopf, 'weiter', 'zurueck']
    .map((k) => fuss.querySelector<HTMLElement>(`button[data-fuss="${k}"]:not(:disabled)`))
    .find((e) => e && (e.dataset.fuss === tipp.knopf || !e.hasAttribute(FOKUS_NIE))) ?? fuss;
  ziel.focus({ preventScroll: true });
  vergissTipp();
}

interface FussDaten { stand: Stand; u: LaufendeUebung; level: RundenLevel; ich: string; schrittFrei: (pruefen: boolean) => boolean }

/**
 * The bottom of the task, always in sight, so the name of who is on turn is seen at once (in a
 * conversation the bubbles would push it out of view): who reads now
 * (on the teacher's device a chooser to give the card to another child), „Ich lese!“ while a card is open to
 * grab, „Vorgelesen ✓“ and the buttons to turn.
 * The bar itself stays from card to card, its contents are made anew: a „Weiter ▶“ that kept the focus while another
 * device turned the card would act on the next child's card. That focus goes to the bar instead (the group, which does
 * nothing on Enter; ui/fokusRettung.ts), so the next Tab goes on here and not at the top of the page.
 */
export function Fuss(daten: FussDaten) {
  const { stand, u } = daten;
  const leserId = leserBei(stand, u.karte, u.aufgabe)?.id;
  const fuss = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (fuss.current) fokusNachTipp(fuss.current, { karte: u.karte, vorgelesen: u.vorgelesen, leser: leserId });
  }, [u.karte, u.vorgelesen, u.wahlen, leserId]);
  // The bar sits inside the scroll container (sticky) and covers its bottom: tell the container its height, so keyboard
  // focus and scrollIntoView keep a focused control above the bar (WCAG 2.4.11). Set through the CSSOM (CSP: no style tags).
  useEffect(() => {
    const leiste = fuss.current;
    const behaelter = leiste?.parentElement?.closest('main');
    if (!leiste || !behaelter) return undefined;
    const setzen = () => { behaelter.style.scrollPaddingBottom = `${leiste.offsetHeight}px`; };
    setzen();
    if (typeof ResizeObserver === 'undefined') return () => { behaelter.style.scrollPaddingBottom = ''; };
    const beobachter = new ResizeObserver(setzen);
    beobachter.observe(leiste);
    return () => {
      beobachter.disconnect();
      behaelter.style.scrollPaddingBottom = '';
    };
  }, []);

  return (
    <div
      ref={fuss}
      tabIndex={-1}
      role="group"
      aria-label="Wer dran ist"
      data-testid="fuss"
      // After a press fokusNachTipp puts the focus back once the host's state arrives; the global rescue would pick
      // „Zurück“ early.
      data-fokus-eigen=""
      style={{ outline: 'none', position: 'sticky', bottom: 0, zIndex: 1, background: '#fff', borderTop: `2px solid ${FARBE.rand}`, padding: `10px 0 ${unterRand(16)}`, display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <FussInhalt key={`${u.aufgabe}:${u.seed}:${u.karte}`} {...daten} />
    </div>
  );
}

/**
 * What stands in the bar for one card.
 * `schrittFrei` is the double-tap guard (ui/uebungen/entprellen.ts) of the PARENT: this is remounted with every
 * card, and the new „Weiter“ sits where the old one was, so a stamp held in here would not survive the second tap.
 */
export function FussInhalt({ stand, u, level, ich, schrittFrei }: FussDaten) {
  const { anfragen, meldung, meldungNr } = useStunde();
  const gastgeber = istGastgeber(stand, ich);
  const platz = dranBei(stand, u.karte, u.aufgabe);
  const leser = leserBei(stand, u.karte, u.aufgabe);
  const meinZug = platz?.geraet.id === ich;
  const darf = darfBlaettern(stand, ich, u.aufgabe);
  const schritt = rundenSchritte(level, u.seed, u.wahlen)[u.karte];
  const offeneWahl = schritt?.art === 'wahl' && schritt.gewaehlt === undefined;
  // „wählt“ at a story's choice, as in the single round (regression: „Jetzt liest: Tom“ while Tom chose).
  const verb = verbBei(level, schritt);
  // A secret card (Tabu) is never read out first, even if the task came with „Erst zuhören“ (stored or sent).
  const mitZuhoeren = u.zuhoeren && zuhoerenMoeglich(level);
  const wartet = mitZuhoeren && !u.vorgelesen && !gastgeber;
  const offen = u.modus === 'schnappen' && !leser;
  const duerfen = schnappenDarf(stand, u.aufgabe);
  const hier = gastgeber ? [] : kinderAn(stand, ich).filter((k) => kinderDerAufgabe(stand, u.aufgabe).some((x) => x.id === k.id));
  // „Ich lese!“ was tapped: wait for the host — the grab wins (a new state) or is refused (then tap again).
  // The waiting flags remember the reader they were set for: this is not remounted when the reader of the card
  // changes (that would drop the focus of the teacher's chooser), so a flag of another reader does not count.
  const leserId = leser?.id;
  const lesernr = leserId ?? '';
  const [geschnapptBei, setGeschnapptBei] = useState<string | null>(null);
  const geschnappt = geschnapptBei === lesernr;
  useEffect(() => {
    if (geschnapptBei === null) return undefined;
    const t = window.setTimeout(() => setGeschnapptBei(null), ANTWORT_MS);
    return () => window.clearTimeout(t);
  }, [geschnapptBei]);
  // „Vorgelesen ✓“ was tapped: until the host's state says so the button waits; no answer in time → say it.
  const [gesendetBei, setGesendetBei] = useState<string | null>(null);
  const [keineAntwortBei, setKeineAntwortBei] = useState<string | null>(null);
  const gesendet = gesendetBei === lesernr;
  const keineAntwort = keineAntwortBei === lesernr;
  // Another reader has the card: the old tap is over. Given back later, the card must not come with „… hat nicht
  // geantwortet“ before anything was tapped (adjusted while rendering).
  if (gesendetBei !== null && !gesendet) setGesendetBei(null);
  if (keineAntwortBei !== null && !keineAntwort) setKeineAntwortBei(null);
  useEffect(() => {
    if (gesendetBei === null || u.vorgelesen) return undefined;
    const t = window.setTimeout(() => {
      setGesendetBei(null);
      setKeineAntwortBei(gesendetBei);
    }, ANTWORT_MS);
    return () => window.clearTimeout(t);
  }, [gesendetBei, u.vorgelesen]);
  const lage: FussLage = { karte: u.karte, vorgelesen: u.vorgelesen, leser: leser?.id };
  // NAME_UMBRUCH as well as the inherited break-word: WebKit let the reader's iPad line overflow without it.
  const zeile: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 700, color: meinZug ? FARBE.gruen : FARBE.text, ...NAME_UMBRUCH };

  return (
    <>
      {gastgeber ? (
        <label data-testid="wer-dran" style={{ ...zeile, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          Jetzt {verb}:
          <LeserWahl stand={stand} u={u} karte={u.karte} />
          {leser && !platz && <span style={{ fontSize: 16, color: FARBE.fehler }}>sitzt an keinem iPad – hier weiterblättern</span>}
        </label>
      ) : (
        <p data-testid="wer-dran" role="status" style={zeile}>
          {offen
            ? `Noch offen – wer ${verb}?`
            : leser
              ? `Jetzt ${verb}: ${meinZug ? `${leser.name} – du bist dran!` : mitGeraet(stand, leser)}`
              : KEIN_KIND_DABEI}
        </p>
      )}
      {offen && gastgeber && (
        <p style={{ margin: 0, fontSize: 17, color: FARBE.leise, ...NAME_UMBRUCH }}>
          {duerfen.length > 0 ? `Dürfen schnappen: ${duerfen.map((k) => mitGeraet(stand, k)).join(', ')}` : 'Niemand darf gerade schnappen.'}
        </p>
      )}
      {offen && hier.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {hier.map((k) =>
            duerfen.some((x) => x.id === k.id) ? (
              <button
                key={k.id}
                type="button"
                style={{ ...hauptknopf, ...NAME_UMBRUCH, fontSize: 24, opacity: geschnappt ? 0.5 : 1 }}
                // aria-disabled, not disabled: a disabled button drops the focus to the page while it waits.
                aria-disabled={geschnappt || undefined}
                data-fuss="schnappen"
                onClick={() => {
                  // Asks and stamps the step guard like „Weiter“: once the grab is won the bar gains „◀ Zurück“ /
                  // „Weiter“ under the finger (the second tap went a card back on every device), and „Ich lese!“ of an
                  // open card can appear where „◀ Zurück“ / „Weiter ▶“ was (the second tap grabbed the card).
                  if (geschnappt || !schrittFrei(true)) return;
                  merkeTipp('schnappen', lage);
                  setGeschnapptBei(lesernr);
                  if (!anfragen({ typ: 'schnappen', aufgabe: u.aufgabe, karte: u.karte, kind: k.id })) vergissTipp();
                }}
              >
                {ichTue(verb)}
                {hier.length > 1 ? ` (${k.name})` : ''}
              </button>
            ) : (
              <span key={k.id} style={{ fontSize: 17, color: FARBE.leise, ...NAME_UMBRUCH }}>
                {k.name} war in dieser Runde schon dran – erst die anderen.
              </span>
            ),
          )}
        </div>
      )}
      {mitZuhoeren && !u.vorgelesen && (meinZug || (gastgeber && !offen)) && (
        <button
          type="button"
          style={{ ...hauptknopf, alignSelf: 'flex-start', opacity: gesendet ? 0.5 : 1 }}
          aria-disabled={gesendet || undefined}
          data-fuss="vorgelesen"
          onClick={() => {
            if (gesendet || !schrittFrei(true)) return;
            merkeTipp('vorgelesen', lage);
            setGesendetBei(lesernr);
            setKeineAntwortBei(null);
            if (!anfragen({ typ: 'vorgelesen', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp();
          }}
        >
          {gesendet ? 'Vorgelesen ✓ …' : 'Vorgelesen ✓'}
        </button>
      )}
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
        {keineAntwort && !u.vorgelesen ? 'Das Lehrergerät hat nicht geantwortet – bitte noch einmal „Vorgelesen ✓“ tippen.' : null}
      </Ansage>
      {darf && (
        // Wraps when both buttons do not fit (320 px, wider fonts: WebKit overflowed by 16 px); „Weiter“ stays right.
        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button
            type="button"
            style={{ ...knopf, opacity: u.karte === 0 ? 0.4 : 1 }}
            disabled={u.karte === 0}
            data-fuss="zurueck"
            data-fokus-nie=""
            onClick={() => { if (!schrittFrei(true)) return; merkeTipp('zurueck', lage); anhalten(); if (!anfragen({ typ: 'zurueck', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp(); }}
          >
            ◀ Zurück
          </button>
          <button
            type="button"
            style={{ ...hauptknopf, marginLeft: 'auto', opacity: wartet || offeneWahl ? 0.4 : 1 }}
            disabled={wartet || offeneWahl}
            data-fuss="weiter"
            onClick={() => { if (!schrittFrei(true)) return; merkeTipp('weiter', lage); anhalten(); if (!anfragen({ typ: 'weiter', aufgabe: u.aufgabe, karte: u.karte, leser: leser?.id ?? null })) vergissTipp(); }}
          >
            {offeneWahl ? 'Erst wählen' : wartet ? 'Erst „Vorgelesen ✓“' : u.karte === u.karten - 1 ? 'Fertig ✓' : 'Weiter ▶'}
          </button>
        </div>
      )}
      <Ansage rolle="alert" style={{ margin: 0, color: FARBE.fehler, fontSize: 18 }}>
        {meldung ? hoerbar(meldung, meldungNr) : null}
      </Ansage>
    </>
  );
}
