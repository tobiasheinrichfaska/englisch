import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { serviceWorkerAnmelden } from './io/serviceWorker';
import { tonFreischaltenBeimErstenTipp } from './io/vorlesen';
import { seiteneintragBeimStart } from './logic/navigation/zurueckSeite';
import { eintragUebernehmen } from './ui/navigation/useZurueckGeste';
import { App } from './ui/App';
import { FehlerGrenze } from './ui/FehlerGrenze';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
// Through the CSSOM, not a style attribute: the page's CSP refuses inline style attributes.
document.body.style.margin = '0';
// No pull-to-refresh (Chrome on Android, Safari): a reload would end the lesson across the devices.
document.documentElement.style.overscrollBehavior = 'none';
document.body.style.overscrollBehavior = 'none';
// No double-tap zoom on iPad Safari (a quick second tap on a button or text would zoom the page and shift the
// layout); pinch zoom stays allowed. touch-action is not inherited, but the browser intersects it along the
// ancestors up to the nearest scroll container, so every full-page scroller sets it itself; the wheel and the coin drag set 'none' themselves.
document.documentElement.style.touchAction = 'manipulation';
document.body.style.touchAction = 'manipulation';

// A reload keeps the history entry of the page that was open, but the app boots at the wheel: without this the
// first system back would do nothing on screen and only the second would leave the app.
const eintrag = seiteneintragBeimStart(window.history.state, window.location.hash);
if (eintrag === 'zurueck') window.history.back();
else if (eintrag === 'uebernehmen') eintragUebernehmen();

// A clip the teacher's device starts on every iPad may only sound after a tap has played sound here (iPadOS).
tonFreischaltenBeimErstenTipp();

createRoot(root).render(
  <StrictMode>
    <FehlerGrenze>
      <App />
    </FehlerGrenze>
  </StrictMode>,
);

// Installable on Android (public/sw.js keeps no copy); skipped on file://, where the app is opened
// locally. Without the worker the app works the same — only the install offer may be missing — so the
// reason goes to the console, not onto the page.
void serviceWorkerAnmelden().then((anmeldung) => {
  if (anmeldung.art === 'fehler') console.warn(`Service Worker nicht angemeldet: ${anmeldung.grund}`);
});
