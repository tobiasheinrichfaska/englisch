import { useEffect, useMemo, useRef, useState } from 'react';
import roh from '../daten/uebungen.json';
import { namenLaden, namenSpeichern } from '../io/namen';
import { ausFragment } from '../logic/netz/einladung';
import { aufgabeVon, imAuftrag, kinderAn } from '../logic/stunde/stunde';
import { baumAus, uebungMitId } from '../logic/uebungen/menue';
import { einladungImOffenenTab, type Seite, einmaligesVerbraucht, fragmentAbraeumen, seiteVon, zurueckAuf } from '../logic/navigation/zurueckSeite';
import { namenNachgefuehrt } from '../logic/uebungen/runde';
import { datenLesen, type AppDaten } from '../logic/uebungen/typen';
import { MeldungenSeite } from './meldungen/MeldungenSeite';
import { ReibNavi } from './navigation/ReibNavi';
import { eineSeiteOffen, eintragUebernehmen, uebernahmeEnde, useZurueckGeste } from './navigation/useZurueckGeste';
import { NetzSeite } from './netz/NetzSeite';
import { GemeinsameRunde } from './stunde/GemeinsameRunde';
import { StundeAnbieter } from './stunde/StundeKontext';
import { useStunde } from './stunde/stunde';
import { WiederBeitreten } from './stunde/WiederBeitreten';
import { UebungSeite } from './uebungen/UebungSeite';
import { useFokusRettung } from './fokusRettung';

const geladen: { daten: AppDaten } | { fehler: string } = (() => {
  try {
    return { daten: datenLesen(roh) };
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : String(e) };
  }
})();

const nichts = () => undefined;
const MELDUNG_AM_RAD_MS = 20_000;

export function App() {
  if ('fehler' in geladen) {
    return (
      <main style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1>Die Übungen lassen sich nicht laden</h1>
        <p role="alert">{geladen.fehler}</p>
      </main>
    );
  }
  return (
    <StundeAnbieter daten={geladen.daten}>
      <Uebungen daten={geladen.daten} />
    </StundeAnbieter>
  );
}

function Uebungen({ daten }: { daten: AppDaten }) {
  useFokusRettung();
  const baum = useMemo(() => baumAus(daten), [daten]);
  const { sitzung, ausweis, anfragen, meldung } = useStunde();
  // The names stay on this device (localStorage): every exercise starts with them at once. While an iPad is in
  // a lesson the teacher's device holds the one record of who sits here: the iPad shows
  // those names (StundeKontext stores them), and „Namen ändern“ sends the change there.
  const [lokal, setLokal] = useState<readonly string[]>(namenLaden);
  const [nichtGespeichert, setNichtGespeichert] = useState(false);
  const imVerbund = sitzung?.rolle === 'geraet' && sitzung.stand ? sitzung : undefined;
  const amGeraet = useMemo(
    () => (imVerbund?.stand ? kinderAn(imVerbund.stand, imVerbund.ich).map((k) => k.name) : undefined),
    [imVerbund],
  );
  // After the lesson the iPad keeps the names it last had there (adjusted while rendering, not in an effect).
  const [zuletzt, setZuletzt] = useState<string>();
  const nach = namenNachgefuehrt(amGeraet, zuletzt, amGeraet?.length === 0 ? namenLaden() : undefined);
  // A message of the lesson stands on the wheel for a while, not until the next lesson.
  const [verblasst, setVerblasst] = useState<string>();
  if (meldung === undefined && verblasst !== undefined) setVerblasst(undefined);
  useEffect(() => {
    if (meldung === undefined) return undefined;
    const t = window.setTimeout(() => setVerblasst(meldung), MELDUNG_AM_RAD_MS);
    return () => window.clearTimeout(t);
  }, [meldung]);
  const amRad = meldung === verblasst ? undefined : meldung;
  if (nach) {
    setZuletzt(nach.zuletzt);
    if (nach.lokal) setLokal(nach.lokal);
  }
  const namen = amGeraet && amGeraet.length > 0 ? amGeraet : lokal;
  const setNamen = (neu: readonly string[]) => {
    if (imVerbund) {
      anfragen({ typ: 'namen', namen: neu });
      return;
    }
    setLokal(neu);
    setNichtGespeichert(!namenSpeichern(neu));
  };
  // An iPad left a done task („Zurück zu den Übungen“): that task no longer takes the screen.
  const [verlassen, setVerlassen] = useState<string>();
  // „Gemeldete Aussprachen“ (Klingt falsch?), opened from the page „Gerät aufnehmen“.
  const [meldungen, setMeldungen] = useState(false);
  // „Per QR aufnehmen“: opened from the upper hub, or at once when this page came from an invitation link.
  // `ausUebung`: the host stepped out of a running exercise („iPad aufnehmen“) and returns to it with „Zurück“.
  // `scannen`: „Code scannen“ of „Wieder in die Stunde?“ — the iPad's camera starts at once.
  const [netz, setNetz] = useState<{ readonly eingeladen?: Uint8Array; readonly ausUebung?: true; readonly scannen?: true } | null>(() => {
    const eingeladen = ausFragment(window.location.hash);
    return eingeladen ? { eingeladen } : null;
  });
  // Back in a lesson, „Code scannen“ and the invitation of the link are used up (adjusted while rendering, so a
  // later remount — after the lesson ended under a task — never sees them).
  const netzVerbraucht = einmaligesVerbraucht(netz, sitzung?.rolle);
  if (netzVerbraucht !== netz) setNetz(netzVerbraucht);
  // A task runs: the devices of its children show it, whatever they showed before (the others work on as normal)
  // — the host may step out to take an iPad on again („iPad aufnehmen“) and comes back to it with „Zurück“.
  // Several tasks run side by side: an iPad shows its own, the host steers all of them.
  const u = sitzung?.stand && (sitzung.rolle === 'gastgeber' ? sitzung.stand.aufgaben[0] : aufgabeVon(sitzung.stand, sitzung.ich));
  const aufgabe = u ? `${u.aufgabe}:${u.id}:${u.level}:${u.seed}` : undefined;
  const inRunde = !!(sitzung?.stand && u && imAuftrag(sitzung.stand, sitzung.ich) && aufgabe !== verlassen && !(netz?.ausUebung && sitzung.rolle === 'gastgeber'));
  const wieder = !inRunde && !meldungen && !sitzung && !!ausweis && !netz;
  const netzZu = () => setNetz(null);
  // The invitation is used up once the Netz page is gone: a reload must not answer it again. The hash is taken
  // off the entry the user ends on, not only the current one — closing the page goes back to the entry below,
  // which still holds it (checked on every popstate while the page is closed).
  // An invitation link opened in the tab that already runs the app is no reload: the address changes, the app
  // stays. It opens the Netz page like a fresh start would (einladungImOffenenTab says when it may); otherwise the
  // fragment goes off the address as before. popstate and hashchange both come for such a change.
  const aktuell = useRef<Seite | null>(null);
  useEffect(() => {
    if (netz) return undefined;
    const pruefen = (adresse: string, state: unknown) => {
      const eingeladen = einladungImOffenenTab(adresse, state, { seite: aktuell.current, radSeiteOffen: eineSeiteOffen() });
      if (eingeladen) {
        // From the wheel the link's own entry becomes the page's entry (as after a reload with the link).
        if (!eineSeiteOffen()) {
          window.history.replaceState({ app: 'seite' }, '', window.location.pathname + window.location.search + window.location.hash);
          eintragUebernehmen();
        }
        setNetz((alt) => alt ?? { eingeladen });
      } else fragmentAbraeumen(window);
    };
    const beiPopstate = (e: PopStateEvent) => pruefen(window.location.href, e.state);
    const beiHashchange = (e: HashChangeEvent) => {
      if (window.location.hash) pruefen(e.newURL, window.history.state);
    };
    fragmentAbraeumen(window);
    window.addEventListener('popstate', beiPopstate);
    window.addEventListener('hashchange', beiHashchange);
    return () => {
      window.removeEventListener('popstate', beiPopstate);
      window.removeEventListener('hashchange', beiHashchange);
    };
  }, [netz]);
  // The system's back on a full page: the same as its „Zurück“; in a running round and on the rejoin page it
  // does nothing (it must neither end the lesson nor drop the connection).
  const seite = seiteVon({ inRunde, meldungen, netz: !!netz, wieder });
  useEffect(() => {
    aktuell.current = seite;
  });
  useZurueckGeste(seite, () => {
    if (!seite || zurueckAuf(seite) === 'bleiben') return false;
    if (seite === 'meldungen') setMeldungen(false);
    else netzZu();
  });
  // After the hook's first effect: a page entry kept over a reload that no page took over goes back.
  useEffect(uebernahmeEnde, []);
  if (inRunde) {
    return (
      <GemeinsameRunde
        daten={daten}
        onAufnehmen={() => setNetz({ ausUebung: true })}
        onFertig={() => setVerlassen(aufgabe)}
      />
    );
  }
  if (meldungen) return <MeldungenSeite onZurueck={() => setMeldungen(false)} />;
  // An iPad out of its lesson (reload, connection ended) asks first whether it joins again.
  if (wieder) return <WiederBeitreten onScannen={() => setNetz({ scannen: true })} />;
  if (netz) {
    return (
      <NetzSeite
        daten={daten}
        eingeladen={netz.eingeladen}
        scannen={netz.scannen}
        onMeldungen={() => setMeldungen(true)}
        // A task started from the page opened out of another task: its view takes over, and „Einladen“ is
        // there again once the task ends.
        onGestartet={() => setNetz((alt) => (alt?.ausUebung ? {} : alt))}
        onZurueck={netzZu}
      />
    );
  }
  return (
    <ReibNavi
      baum={baum}
      onSchritt={nichts}
      onSeite={nichts}
      mitte="Los!"
      obenMitte={{ name: 'Per QR aufnehmen', kurz: 'aufnehmen', onTippen: () => setNetz({}) }}
      // What the lesson has to say is also seen at the wheel („Das Lehrergerät hat die Stunde beendet.“).
      status={amRad ?? (nichtGespeichert ? 'Namen werden auf diesem Gerät nicht gespeichert' : undefined)}
      seiteZeigen={(id) => {
        const uebung = uebungMitId(daten, id);
        return uebung ? (
          <UebungSeite key={id} uebung={uebung} namen={namen} onNamen={setNamen} hinweis={imVerbund ? meldung : undefined} />
        ) : undefined;
      }}
    />
  );
}
