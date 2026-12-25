import { useEffect, useMemo, useRef, useState } from 'react';
import roh from '../daten/uebungen.json';
import { beiFremdenNamen, geschichteOhneKinder, namenLaden, namenSpeichern } from '../io/namen';
import { ausweisLaden } from '../io/stundeSpeicher';
import { eineSeiteOffen, einladungAnnehmen } from '../io/seitenVerlauf';
import { ausFragment } from '../logic/netz/einladung';
import { aufgabeVon, imAuftrag, kinderAn } from '../logic/stunde/stunde';
import { baumAus, uebungMitId } from '../logic/uebungen/menue';
import { einladungImOffenenTab, type Seite, einmaligesVerbraucht, fragmentAbraeumen, seiteVon, zurueckAuf } from '../logic/navigation/zurueckSeite';
import { gleicheNamen, namenNachgefuehrt, namenZusammen } from '../logic/uebungen/runde';
import { datenLesen, type AppDaten } from '../logic/uebungen/typen';
import { MeldungenSeite } from './meldungen/MeldungenSeite';
import { ReibNavi } from './navigation/ReibNavi';
import { useZurueckGeste } from './navigation/useZurueckGeste';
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
  const { sitzung, ausweis, anfragen, meldung, meldungFrisch } = useStunde();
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
  // After the lesson the iPad keeps the names it last had there, as they are stored (adjusted while rendering, not in an effect).
  const [zuletzt, setZuletzt] = useState<string>();
  const nach = namenNachgefuehrt(amGeraet, zuletzt, amGeraet?.length === 0 ? namenLaden() : undefined);
  // A message of the lesson stands on the wheel for a while (MELDUNG_FRISCH_MS), not until the next lesson.
  const amRad = meldungFrisch ? meldung : undefined;
  if (nach) {
    setZuletzt(nach.zuletzt);
    setLokal(nach.lokal ?? namenLaden());
  }
  // Another tab changed the names: this one follows. In a lesson the teacher's device has the word.
  const inStunde = !!imVerbund;
  useEffect(() => {
    if (inStunde) return undefined;
    return beiFremdenNamen(() => {
      const neu = namenLaden();
      setLokal((alt) => (gleicheNamen(alt, neu) ? alt : neu));
    });
  }, [inStunde]);
  // The teacher took the last child off this iPad: its story waited (namenVomLehrergeraet). Once the iPad is out of the
  // lesson and cannot come back into it, also not in another window, the story goes.
  const stundeOffen = sitzung?.rolle === 'geraet' || !!ausweis;
  useEffect(() => {
    if (!stundeOffen && !ausweisLaden(Date.now())) geschichteOhneKinder();
  }, [stundeOffen, lokal]);
  const namen = amGeraet && amGeraet.length > 0 ? amGeraet : lokal;
  const setNamen = (neu: readonly string[]) => {
    if (imVerbund) {
      anfragen({ typ: 'namen', namen: neu });
      return;
    }
    const alle = namenZusammen(namenLaden(), lokal, neu);
    setLokal(alle);
    setNichtGespeichert(!namenSpeichern(alle));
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
  // The invitation is used up once the Netz page is gone: a reload must not answer it again, so the fragment goes off
  // the address. An invitation link opened in the tab that already runs the app is no reload: the address changes, the
  // app stays. It opens the Netz page like a fresh start would (einladungImOffenenTab says when it may).
  const aktuell = useRef<Seite | null>(null);
  useEffect(() => {
    if (netz) return undefined;
    fragmentAbraeumen(window);
    einladungAnnehmen((eingeladen) => {
      if (!einladungImOffenenTab({ seite: aktuell.current, radSeiteOffen: eineSeiteOffen() })) return false;
      setNetz((alt) => alt ?? { eingeladen });
      return true;
    });
    return () => einladungAnnehmen(null);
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
