// Browser checks of the built app (app/dist) — every exercise with its levels (a story with a choice,
// red Tabu words, German → English), MP3 playback, stored names and levels, and the serverless
// connection test, in Chromium and WebKit at iPad size. Playwright is a dev dependency of this app,
// so the GitHub check runs it too; its browsers come
// from `npx playwright install chromium webkit`. Exit code 1 if any check fails.
//   npm run build && node tests/e2e/pruefen.mjs [chromium|webkit]
// Note: Playwright's WebKit reports no network requests for media (so sound is checked
// through play()/ended in the page) and its screenshots inject a stylesheet the page's CSP refuses
// (so console errors are not counted while a screenshot is taken — this script takes one only when „Los ▶“ cannot be tapped, see los()).
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright';
import { ausgeben, beenden, zusammenfassung } from './ausgabe.mjs';

const SEITE = new URL('../../dist/index.html', import.meta.url).href;
const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg' };

/**
 * The connection checks open the app over http://127.0.0.1 — a secure context like the hosted https page — not
 * file://: WebKit refuses a certificate read back from IndexedDB on an opaque file:// origin („Certificate does
 * not have a valid origin“), so a reloaded iPad could not keep its identity there; online it can.
 */
function dienen() {
  const server = http.createServer(async (req, res) => {
    const name = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const datei = path.join(DIST, name);
    try {
      if (!datei.startsWith(DIST)) throw new Error('außerhalb');
      const inhalt = await readFile(datei);
      res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(inhalt);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((fertig) => server.listen(0, '127.0.0.1', () => fertig({ server, seite: `http://127.0.0.1:${server.address().port}/index.html` })));
}
const netz = await dienen();
const NETZ_SEITE = netz.seite;
const nurEine = process.argv[2];
const engines = ['chromium', 'webkit'].filter((e) => !nurEine || e === nurEine);
if (engines.length === 0) {
  console.error(`Unbekannte Engine „${nurEine}“ – erlaubt: chromium, webkit (oder ohne Argument beide).`);
  await beenden(1);
}
let fehlgeschlagen = 0;
let geprueft = 0;

// WebKit opened from file:// refuses the manifest across the null origin (harmless, online the
// manifest comes from the same origin) — the only console error allowed, and only on file://.
const ERLAUBT_LOKAL = /Origin null is not allowed by Access-Control-Allow-Origin/;

/** Why a run stopped: the first line and, for a timeout, what it was waiting for. */
function abbruch(e) {
  const zeilen = String(e).split('\n');
  const worauf = zeilen.find((z) => z.includes('waiting for'))?.trim() ?? '';
  return `${zeilen[0].slice(0, 120)}${worauf ? ` | ${worauf.slice(0, 140)}` : ''}`;
}

/**
 * The app ignores a second step change within 350 ms (a double tap must not skip a step), and on an exercise page
 * every tap on a button within 350 ms of a step change (the second tap of a double tap must not press what the new
 * view shows under the finger); the shared round's „Aufgabe beenden“ and „Für … starten ▶“ ask the guard too. The
 * checks tap the step buttons and what follows them faster than any person: every click waits until 420 ms after the
 * last click on a step button. The double-tap checks use dblclick or the touchscreen on purpose. Once per run (all
 * pages share the locator prototype).
 */
let klickTaktAn = false;
/** The click without the pacing: for the second tap of a double tap made with click() on purpose. */
let klickSofort = (knopf) => knopf.click();
function klickTakt(page) {
  if (klickTaktAn) return;
  klickTaktAn = true;
  const proto = Object.getPrototypeOf(page.locator('body'));
  const klick = proto.click;
  klickSofort = (knopf, ...args) => klick.apply(knopf, args);
  let letzter = 0;
  proto.click = async function (...args) {
    const warte = 420 - (Date.now() - letzter);
    if (warte > 0) await new Promise((r) => setTimeout(r, warte));
    const ergebnis = await klick.apply(this, args);
    // After the click: the tap is only dispatched once its target is found, scrolled to and stable.
    // A wheel piece opens its exercise and stamps the step guard too (its buttons refuse a tap within 350 ms).
    if (/Weiter|Fertig ✓|Los ▶|Zurück|Neue |Nächstes|Noch einmal|Nein, weiter|Ja, neu|Level \d|Namen ändern|beenden|löschen|entfernen|aus der Stunde nehmen|starten ▶|Gemeldete Aussprachen|Einladen \(|Beitreten \(| · (Lesen|Sprechen|Rechnen|Vokabeln)'|Übung öffnen/.test(String(this))) {
      letzter = Date.now();
    }
    return ergebnis;
  };
}

/** Does the message come wholly into the visible part of its page (smooth scrolling takes a moment)? */
async function kommtInsBild(meldung) {
  return meldung.evaluate((e) => new Promise((fertig) => {
    const ende = performance.now() + 2000;
    const schau = () => {
      const r = e.getBoundingClientRect();
      const s = e.closest('[data-seitenscroll]').getBoundingClientRect();
      if (r.top >= s.top - 1 && r.bottom <= s.bottom + 1) fertig(true);
      else if (performance.now() > ende) fertig(false);
      else requestAnimationFrame(schau);
    };
    schau();
  }), undefined, { timeout: 5000 }).catch(() => false);
}

async function seiteMitTon(context) {
  const page = await context.newPage();
  klickTakt(page);
  const fehler = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (SEITE.startsWith('file:') && ERLAUBT_LOKAL.test(m.text())) return;
    fehler.push(m.text().slice(0, 160));
  });
  page.on('pageerror', (e) => fehler.push(String(e).slice(0, 160)));
  await page.addInitScript(() => {
    window.__ton = [];
    // When a clip started to sound (Date.now()): „🔊 Für alle“ starts it on several devices at once.
    window.__beginn = [];
    const play = HTMLMediaElement.prototype.play;
    // The page plays all clips with one element (io/vorlesen.ts): listen once per element.
    const gesehen = new WeakSet();
    HTMLMediaElement.prototype.play = function () {
      if (!gesehen.has(this)) {
        gesehen.add(this);
        window.__tonElement = this;
        this.addEventListener('ended', () => window.__ton.push('ended'));
        this.addEventListener('error', () => window.__ton.push(`error ${this.error ? this.error.code : '?'}`));
        this.addEventListener('playing', () => {
          if (!this.muted) window.__beginn.push(Date.now());
        });
      }
      // Muted = the page unlocking its sound on the first tap (io/vorlesen.ts), not a clip.
      if (this.muted) return play.call(this);
      window.__ton.push('play');
      const versuch = play.call(this);
      // A refused play() (no audio device, autoplay rule) shows in the failed check instead of a 12-s wait.
      if (versuch && versuch.catch) versuch.catch((e) => window.__ton.push(`abgelehnt ${e && e.name ? e.name : e}`));
      return versuch;
    };
  });
  return { page, fehler };
}

/**
 * Everything a child taps or types into on the current page, by what is visible: buttons, summaries, selects,
 * fields — a checkbox or radio counts by its label (the tap area) — must be 44 px high; a field's text must be
 * at least 16 px (iOS zooms into a smaller one on focus). Returns what falls short, one line each.
 */
/**
 * A toggle must say its state in ONE way (#94): either its name changes or aria-pressed/-checked/-selected does,
 * never both (VoiceOver would read „A gewählt ✓, Umschalttaste, ein“). Returns every visible control of the page that
 * carries such an aria state AND a state word in its name (chosen/on/off/show/hide/tick).
 */
async function zustandDoppelt(page) {
  return page.evaluate(() => {
    const wort = /gewählt|✓|✔|\b(an|aus|ein)\b|verbergen|zeigen|ausgewählt|aktiv/i;
    const name = (e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim();
    return [...document.querySelectorAll('[aria-pressed], [aria-checked], [aria-selected]')]
      .filter((e) => e.getClientRects().length && wort.test(name(e)))
      .map((e) => `${e.tagName.toLowerCase()}„${name(e).slice(0, 40)}“`);
  });
}

/**
 * Every visible control must have an accessible name (WCAG 4.1.2): buttons, links, summaries, fields, selects,
 * textareas and role=button/link elements. The name is read the way a browser does, in order: aria-labelledby,
 * aria-label, the <label>s of a field, the text (alt text of images, title as last resort); a placeholder alone
 * does not count. Elements inside aria-hidden or hidden by CSS are not controls a person can reach. Returns the
 * controls without a name, one line each.
 */
async function ohneName(page, wurzel = 'body') {
  return page.evaluate((wurzel) => {
    const text = (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
    const bilder = (e) => [...e.querySelectorAll('img[alt], [role="img"][aria-label]')].map((i) => i.getAttribute('alt') ?? i.getAttribute('aria-label')).join(' ').trim();
    const mess = [];
    const alle = document.querySelector(wurzel).querySelectorAll('button, a[href], summary, input, textarea, select, [role="button"], [role="link"]');
    for (const e of alle) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || e.closest('[aria-hidden="true"]')) continue;
      if (e instanceof HTMLInputElement && e.type === 'hidden') continue;
      let name = '';
      const bez = e.getAttribute('aria-labelledby');
      if (bez) name = bez.split(/\s+/).map((id) => text(document.getElementById(id) ?? document.createElement('i'))).join(' ').trim();
      if (!name) name = (e.getAttribute('aria-label') ?? '').trim();
      if (!name && /^(input|textarea|select)$/i.test(e.tagName)) name = [...(e.labels ?? [])].map(text).join(' ').trim();
      // A field's content is its value, not its name; only buttons, links and summaries are named by their text.
      if (!name && !/^(input|textarea|select)$/i.test(e.tagName)) name = text(e) || bilder(e);
      if (!name && e instanceof HTMLInputElement && /^(submit|button|reset)$/.test(e.type)) name = e.value.trim();
      if (!name) name = (e.getAttribute('title') ?? '').trim();
      if (!name) mess.push(`${e.tagName.toLowerCase()}${e.disabled ? ' (gesperrt)' : ''}${e.dataset.testid ? ` [${e.dataset.testid}]` : ''} ohne Namen`);
    }
    return mess;
  }, wurzel);
}
/**
 * English words of the exercise data (the `en` and `sprechen` fields) that are not also German words (the `de`
 * fields), lower case — the vocabulary a screen reader would mispronounce with the German voice.
 */
let englischeWoerter;
async function englischWoerterLaden() {
  if (englischeWoerter) return englischeWoerter;
  const daten = JSON.parse(await readFile(new URL('../../src/daten/uebungen.json', import.meta.url), 'utf8'));
  const en = new Set();
  const de = new Set();
  const sammle = (o, k) => {
    if (Array.isArray(o)) o.forEach((x) => sammle(x, k));
    else if (o && typeof o === 'object') {
      // English stretches of a level name (`nameTeile`): the page must mark them as well.
      if (o.en === true && typeof o.t === 'string') for (const w of o.t.toLowerCase().match(/\p{L}{3,}/gu) ?? []) en.add(w);
      Object.entries(o).forEach(([a, b]) => sammle(b, a));
    }
    else if (typeof o === 'string') {
      const ziel = k === 'en' || k === 'sprechen' ? en : k === 'de' ? de : undefined;
      for (const w of o.toLowerCase().match(/\p{L}{3,}/gu) ?? []) ziel?.add(w);
    }
  };
  sammle(daten);
  // „plus“ and „minus“ are German words too (the Rechnen pages).
  englischeWoerter = [...en].filter((w) => !de.has(w) && !['plus', 'minus'].includes(w));
  return englischeWoerter;
}
/**
 * Language rule (WCAG 3.1.2): English words of the data shown in a German page must sit inside an element with
 * lang="en" (the nearest lang attribute above the text decides), or VoiceOver reads them with the German voice.
 * Returns `{ ohne, mit }`: the offending words with their text (one line each) and how many English words are
 * correctly marked, so a sweep that finds nothing to check can be told from one that passes.
 */
async function englischOhneLang(page) {
  const woerter = await englischWoerterLaden();
  return page.evaluate((woerter) => {
    const englisch = new Set(woerter);
    const ohne = [];
    let mit = 0;
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      const e = n.parentElement;
      if (!e || e.closest('script, style, noscript, [hidden]') || !e.getClientRects().length) continue;
      const treffer = (n.textContent ?? '').toLowerCase().match(/\p{L}{3,}/gu)?.filter((w) => englisch.has(w)) ?? [];
      if (treffer.length === 0) continue;
      if ((e.closest('[lang]')?.getAttribute('lang') ?? 'de').toLowerCase().startsWith('en')) mit += treffer.length;
      else ohne.push(`${e.tagName.toLowerCase()}„${(n.textContent ?? '').trim().slice(0, 40)}“ (${treffer.join(', ')})`);
    }
    return { ohne, mit };
  }, woerter);
}
const englischMitLang = async (pruefe, titel, page, mindestens = 0) => {
  const r = await englischOhneLang(page);
  pruefe(titel, r.ohne.length === 0 && r.mit >= mindestens, r.ohne.join(' | ') || `nur ${r.mit} englische Wörter mit lang="en" gefunden`);
};
/**
 * No two controls of a page may have the same accessible name unless they sit in different named groups
 * (role=group / region / form / list with aria-label or aria-labelledby): „Text zeigen“ twice is not a choice a
 * screen reader user or voice control can make. Names are read as in `ohneName`. Returns one line per clash.
 */
async function doppelteNamen(page, wurzel = 'body') {
  return page.evaluate((wurzel) => {
    const text = (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
    const name = (e) => {
      const bez = e.getAttribute('aria-labelledby');
      if (bez) return bez.split(/\s+/).map((id) => text(document.getElementById(id) ?? document.createElement('i'))).join(' ').trim();
      return (e.getAttribute('aria-label') ?? text(e) ?? '').trim();
    };
    const gruppe = (e) => {
      for (let g = e.parentElement; g; g = g.parentElement) {
        if (/^(group|region|form|list|radiogroup|toolbar)$/.test(g.getAttribute('role') ?? '') && (g.getAttribute('aria-label') || g.getAttribute('aria-labelledby'))) return name(g);
      }
      return '';
    };
    const gesehen = new Map();
    for (const e of document.querySelector(wurzel).querySelectorAll('button, a[href], summary, [role="button"], [role="link"]')) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || e.closest('[aria-hidden="true"]')) continue;
      const schluessel = `${gruppe(e)}\u0000${name(e)}`;
      gesehen.set(schluessel, (gesehen.get(schluessel) ?? 0) + 1);
    }
    return [...gesehen].filter(([k, n]) => n > 1 && k.split('\u0000')[1]).map(([k, n]) => `${n}× „${k.split('\u0000')[1].slice(0, 40)}“${k.split('\u0000')[0] ? ` in „${k.split('\u0000')[0]}“` : ''}`);
  }, wurzel);
}
const ohneDoppelteNamen = async (pruefe, titel, page, wurzel = 'body') => {
  const l = await doppelteNamen(page, wurzel);
  pruefe(titel, l.length === 0, l.join(' | '));
};
/**
 * Covered words („?“ on a button named „verdeckt …“): the name must hold the German clue that is on show under the „?“
 * (else the clue is lost to a screen reader and the name misses its visible text), and never a clue that is hidden
 * (a covered sum's number: the name would give the answer away). Insists on `mindestens` covered words so an empty
 * page cannot pass. Returns one line per fault.
 */
async function verdeckteNamen(page, mindestens = 1) {
  return page.evaluate((mindestens) => {
    // Currency signs stay in: a coin showing „£1“ must not be named just „1 Pfund“.
    const rein = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}£€$%]+/gu, '');
    const mess = [];
    let n = 0;
    for (const e of document.querySelectorAll('button[aria-label^="verdeckt"]')) {
      if (!e.getClientRects().length) continue;
      n += 1;
      const name = e.getAttribute('aria-label') ?? '';
      let gezeigt = '';
      let versteckt = '';
      const lauf = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let t = lauf.nextNode(); t; t = lauf.nextNode()) {
        if (getComputedStyle(t.parentElement).visibility === 'hidden') versteckt += t.textContent;
        else gezeigt += t.textContent;
      }
      if (!rein(name).includes(rein(gezeigt))) mess.push(`„${gezeigt.trim()}“ heißt „${name}“`);
      if (rein(versteckt) && rein(name).includes(rein(versteckt))) mess.push(`„${name}“ verrät „${versteckt.trim()}“`);
    }
    if (n < mindestens) mess.push(`nur ${n} verdeckte Wörter gefunden`);
    return mess;
  }, mindestens);
}
const verdeckteBenannt = async (pruefe, titel, page, mindestens = 1) => {
  const l = await verdeckteNamen(page, mindestens);
  pruefe(titel, l.length === 0, l.join(' | '));
};
async function zuKlein(page, wurzel = 'body') {
  return page.evaluate((wurzel) => {
    const beschreibe = (e) => `${e.tagName.toLowerCase()}„${(e.getAttribute('aria-label') ?? e.textContent ?? e.value ?? '').trim().slice(0, 30)}“`;
    const mess = [];
    for (const e of document.querySelector(wurzel).querySelectorAll('button, summary, select, textarea, input')) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const box = e instanceof HTMLInputElement && (e.type === 'checkbox' || e.type === 'radio') ? (e.closest('label') ?? e) : e;
      const h = box.getBoundingClientRect().height;
      if (h < 44) mess.push(`${beschreibe(e)} ${Math.round(h)}px hoch`);
      // Buttons and summaries are tapped with a finger from every side: 44 px wide too (a short word like „it“
      // must not make a 43 px chip). Fields stretch with their row, so only these count.
      const w = box.getBoundingClientRect().width;
      if (/^(button|summary)$/i.test(e.tagName) && w < 44) mess.push(`${beschreibe(e)} ${Math.round(w)}px breit`);
      if (/^(textarea|select|input)$/i.test(e.tagName) && !/^(checkbox|radio)$/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) {
        mess.push(`${beschreibe(e)} Schrift ${getComputedStyle(e).fontSize}`);
      }
    }
    return mess;
  }, wurzel);
}
/**
 * Label in Name (WCAG 2.5.3): every visible button, link, field and select whose visible text (its own text, or the
 * label text of a field) has letters or digits must have an accessible name that contains that text, so voice
 * control can say what it sees and a screen reader says the same. Emoji and signs are left out of the comparison.
 * Returns what does not: tag, visible text, accessible name.
 */
async function nameOhneText(page, wurzel = 'body') {
  return page.evaluate((wurzel) => {
    const rein = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const text = (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
    // What is on show: text under visibility:hidden (a covered number's German part) is not read, so not owed to the name.
    const gezeigt = (e) => {
      const lauf = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      let t = '';
      for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
        if (n.parentElement && getComputedStyle(n.parentElement).visibility !== 'hidden') t += n.textContent;
      }
      return t.replace(/\s+/g, ' ').trim();
    };
    const mess = [];
    const alle = document.querySelector(wurzel).querySelectorAll('button, a[href], [role="button"], input, textarea, select');
    for (const e of alle) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      if (e instanceof HTMLInputElement && e.type === 'hidden') continue;
      const feld = /^(input|textarea|select)$/i.test(e.tagName);
      let sichtbar;
      if (feld) {
        // The text of a wrapping <label> without the control itself, or of a <label for>.
        const etiketten = [...(e.labels ?? [])];
        sichtbar = etiketten.map((l) => {
          const kopie = l.cloneNode(true);
          kopie.querySelectorAll('input, textarea, select, option').forEach((x) => x.remove());
          return text(kopie);
        }).join(' ');
      } else {
        sichtbar = gezeigt(e);
      }
      if (!/[\p{L}\p{N}]/u.test(sichtbar)) continue;
      const bez = e.getAttribute('aria-labelledby');
      let name;
      if (bez) name = bez.split(/\s+/).map((id) => text(document.getElementById(id) ?? document.body.ownerDocument.createElement('i'))).join(' ');
      else if (e.getAttribute('aria-label')) name = e.getAttribute('aria-label');
      else name = sichtbar;
      if (!rein(name).includes(rein(sichtbar))) {
        mess.push(`${e.tagName.toLowerCase()}„${sichtbar.slice(0, 30)}“ heißt „${name.slice(0, 40)}“`);
      }
    }
    return mess;
  }, wurzel);
}
/**
 * Sweep over the feedback texts of the exercises (right, not quite, too little / too much, everyone repeats): every
 * visible element showing one must sit inside a live region (role=status or aria-live), and at least one must be there.
 */
const RUECKMELDUNG = /Richtig! 🎉|Nicht ganz|Noch nicht genug|Das ist zu viel|Alle sprechen den Satz jetzt/;
const rueckmeldungLive = async (pruefe, titel, page) => {
  const r = await page.evaluate((quelle) => {
    const muster = new RegExp(quelle);
    const treffer = [...document.querySelectorAll('body *')].filter((e) => {
      // The element's own text (a child like <span lang="en"> may hold part of the sentence).
      const eigen = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('');
      if (!muster.test(eigen)) return false;
      const box = e.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    return {
      anzahl: treffer.length,
      ohne: treffer.filter((e) => !e.closest('[role="status"],[aria-live="polite"],[aria-live="assertive"]')).map((e) => e.textContent?.slice(0, 40)),
    };
  }, RUECKMELDUNG.source);
  pruefe(titel, r.anzahl > 0 && r.ohne.length === 0, `gefunden: ${r.anzahl}, ohne Live-Region: ${r.ohne.join(' | ')}`);
};
/**
 * Heading structure of a page (what the VoiceOver heading rotor lists): headings that are in the page and not
 * hidden (visually hidden ones count). Returns `{ stufen, mess }`: the levels in order and what breaks the rules —
 * the first heading is not an h1, there is more than one h1, or a heading is more than one level deeper than the one
 * before it.
 */
async function ueberschriften(page) {
  return page.evaluate(() => {
    const k = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((e) => !e.closest('[aria-hidden="true"], [hidden]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden');
    const stufen = k.map((e) => Number(e.tagName[1]));
    const mess = [];
    if (stufen.length > 0 && stufen[0] !== 1) mess.push(`erste Überschrift ist h${stufen[0]} „${k[0].textContent.slice(0, 30)}“`);
    if (stufen.filter((x) => x === 1).length > 1) mess.push(`${stufen.filter((x) => x === 1).length} h1`);
    stufen.forEach((x, i) => { if (i > 0 && x > stufen[i - 1] + 1) mess.push(`h${stufen[i - 1]} → h${x} „${k[i].textContent.slice(0, 30)}“`); });
    return { stufen, mess, texte: k.map((e) => e.textContent.trim()) };
  });
}
/** After a tap that removed or re-mounted the pressed button the focus is on a real element of the page, not on body. */
const fokusNichtAufSeite = async (pruefe, titel, page) => {
  await page.waitForTimeout(300);
  const aktiv = await page.evaluate(() => `${document.activeElement?.tagName}|${document.activeElement?.textContent?.slice(0, 40) ?? ''}`);
  pruefe(titel, !aktiv.startsWith('BODY|') && !aktiv.startsWith('HTML|'), `Fokus: ${aktiv}`);
};
/**
 * Double-tap zoom (#131): touch-action is intersected only up to the nearest scroll container, so html and body do
 * not reach what a full-page scroller (overflow auto/scroll) holds. Walks every element of `wurzel` up to its nearest
 * scroller and lists those whose scroller, or any element on the way, lacks 'manipulation' or says 'none'.
 */
const ohneDoppeltipp = (page, wurzel) =>
  page.evaluate((w) => {
    // A text field that scrolls its own text is no page scroller: the chain goes on to the page's container.
    const scroll = (e) => !/^(TEXTAREA|INPUT|SELECT)$/.test(e.tagName) && /^(auto|scroll)$/.test(getComputedStyle(e).overflowY);
    const fehl = new Set();
    for (const e of (document.querySelector(w ?? 'body') ?? document.body).querySelectorAll('*')) {
      if (e.getClientRects().length === 0 || e.closest('svg, canvas')) continue;
      const kette = [];
      let s = null;
      for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
        kette.push(x);
        if (scroll(x)) { s = x; break; }
      }
      if (!s) continue;
      const werte = kette.map((x) => getComputedStyle(x).touchAction);
      if (getComputedStyle(s).touchAction !== 'manipulation' || werte.includes('none')) fehl.add(`${s.tagName}${s.getAttribute('data-seitenscroll') !== null ? '[seitenscroll]' : ''} ${s.getAttribute('aria-label') ?? s.textContent.slice(0, 20)}: ${werte.join(',')}`);
    }
    return [...fehl];
  }, wurzel ?? null);
const bedienbar = async (pruefe, titel, page, wurzel) => {
  const taFehl = await ohneDoppeltipp(page, wurzel);
  pruefe(`${titel} – Doppeltipp-Zoom aus bis zum Scroll-Container`, taFehl.length === 0, taFehl.join(' | '));
  const mess = await zuKlein(page, wurzel);
  pruefe(titel, mess.length === 0, mess.join(' | '));
  const ohneText = await nameOhneText(page, wurzel);
  pruefe(`${titel} – Name enthält den sichtbaren Text`, ohneText.length === 0, ohneText.join(' | '));
  const namenlos = await ohneName(page, wurzel);
  pruefe(`${titel} – jedes Bedienelement hat einen Namen`, namenlos.length === 0, namenlos.join(' | '));
};

/**
 * Every text field that takes a person's name must switch autocorrect and spell check off (#113): iOS would
 * „correct“ a name into a word. Checks the fields whose label is „Name“, „Name von …“ or „Neues Kind an …“ and
 * insists on finding at least `mindestens` of them, so a renamed label cannot empty the sweep.
 */
async function namenfelderOhneKorrektur(pruefe, titel, page, mindestens) {
  const felder = await page.evaluate(() =>
    [...document.querySelectorAll('input, textarea')]
      .filter((e) => /^(Name|Name von .*|Neues Kind an .*)$/.test(e.getAttribute('aria-label') ?? ''))
      .map((e) => ({ label: e.getAttribute('aria-label'), korrektur: e.getAttribute('autocorrect'), pruefung: e.spellcheck, voll: e.getAttribute('autocomplete') })));
  const falsch = felder.filter((f) => f.korrektur !== 'off' || f.pruefung !== false || f.voll !== 'off').map((f) => JSON.stringify(f));
  pruefe(`${titel} – Namensfelder ohne Autokorrektur und Rechtschreibprüfung (${felder.length})`, felder.length >= mindestens && falsch.length === 0, falsch.join(' | ') || `nur ${felder.length} gefunden`);
}

async function uebungen(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page, fehler } = await seiteMitTon(context);
  // Wait for what must show, not only a fixed time: on a slow run 700–800 ms can be too short and the next
  // click hangs.
  const rad = () => page.getByRole('button', { name: 'Per QR aufnehmen' });
  const oeffne = async (stueck) => {
    const g = page.getByRole('button', { name: stueck });
    await g.focus();
    await g.press('Enter');
    await rad().waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(800);
  };
  const zurueck = async () => {
    await page.getByRole('button', { name: /Zurück/ }).last().click();
    await rad().waitFor({ timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(700);
  };
  // Waits until the clip has ended (a sentence can take several seconds) or failed.
  const ton = async (klick) => {
    await page.evaluate(() => (window.__ton = []));
    await klick();
    await page
      .waitForFunction(() => window.__ton.some((t) => t === 'ended' || /^(error|abgelehnt)/.test(t)), null, { timeout: 12000 })
      .catch(() => undefined);
    return page.evaluate(() => window.__ton.join(','));
  };
  const anhoeren = (name = '🔊 Anhören', n = 0) => ton(() => page.getByRole('button', { name }).nth(n).click());
  // A sound check passes on „play,ended“; a failed one names what came instead.
  const tonPruefen = (titel, wert) =>
    pruefe(titel, wert === 'play,ended', wert === 'play,ended' ? '' : `erhalten: ${wert || 'nichts'}`);

  // Every tappable control is at least 44 px high (kids on iPads); all matches of a locator count.
  const mindestens44 = async (titel, locator) => {
    const masse = await locator.evaluateAll((els) => els.map((e) => [Math.round(e.getBoundingClientRect().height * 10) / 10, Math.round(e.getBoundingClientRect().width * 10) / 10]));
    pruefe(titel, masse.length > 0 && masse.every(([h, b]) => h >= 44 && b >= 44), `Höhe × Breite: ${masse.map(([h, b]) => `${h}×${b}`).join(', ') || 'kein Element'}`);
  };
  // The focus is on a real element after the pressed button went away, not on the page (body).
  const fokusAuf = async (titel, tag) => {
    const aktiv = await page.evaluate(() => `${document.activeElement?.tagName}|${document.activeElement?.textContent ?? ''}`);
    pruefe(titel, aktiv.startsWith(`${tag}|`) && !aktiv.startsWith('BODY|'), `Fokus: ${aktiv}`);
  };
  // The exact control that holds the focus: tag|accessible name (aria-label, else text). A round's area is its DIV.
  const fokusZeichen = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return `${a?.tagName}|${(a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().slice(0, 60)}`;
    });
  const fokusGenau = async (titel, soll) => {
    const ist = await fokusZeichen();
    pruefe(titel, ist === soll, `Fokus: ${ist}, erwartet: ${soll}`);
  };
  const ohneUeberlauf = async (titel) =>
    pruefe(titel, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth));

  await page.goto(SEITE);
  await page.waitForTimeout(600);
  // On the GitHub check, WebKit on Windows Server plays no MP3 without the Media Foundation
  // feature — this line names that reason. With it („probably“) the runner still never finished a clip (no audio
  // device): the GitHub check runs WebKit on Linux (.github/workflows/tests.yml, job `webkit`).
  const mp3 = await page.evaluate(() => new Audio().canPlayType('audio/mpeg'));
  console.log(`  (MP3 in ${engine}: canPlayType = „${mp3}“${mp3 ? '' : ' – kann hier kein MP3 abspielen; unter Windows Server fehlt dann die Media Foundation'})`);
  pruefe('Rad: vier Bereiche', (await page.getByRole('button', { name: /^(Lesen|Sprechen|Rechnen|Vokabeln)$/ }).count()) === 4);
  // The hub buttons stay 44 px targets at short landscape screens too (the lower one used to shrink with the wheel).
  for (const [b, h] of [[1024, 680], [1024, 480], [844, 390], [667, 250], [820, 1180]]) {
    await page.setViewportSize({ width: b, height: h });
    await page.waitForTimeout(400);
    await mindestens44(`Rad ${b}x${h}: Nabe „Übung öffnen“ ist mindestens 44 × 44 px`, page.getByRole('button', { name: /– Übung öffnen$/ }));
    await mindestens44(`Rad ${b}x${h}: Nabe „Per QR aufnehmen“ ist mindestens 44 × 44 px`, rad());
    // ... and whole on the screen (on short phones in landscape the upper hub used to rise above the top edge).
    const lage = await rad().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, r.left, r.bottom, r.right]; });
    pruefe(`Rad ${b}x${h}: Nabe „Per QR aufnehmen“ liegt ganz im Fenster`, lage[0] >= 0 && lage[1] >= 0 && lage[2] <= h && lage[3] <= b, `oben ${lage[0]}, unten ${lage[2]}`);
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(400);
  // Keyboard focus on a wheel piece is visible (WCAG 2.4.7): its shape gets a stroke; a tap draws nothing.
  {
    // Stroke width of the focused piece's shape, and how many pieces carry the mark at all.
    const stand = () => page.evaluate(() => {
      const a = document.activeElement;
      const form = a?.getAttribute('role') === 'button' ? a.querySelector('path') : null;
      const weit = [...document.querySelectorAll('g[role=button] > path')].filter((p) => getComputedStyle(p).strokeWidth === '3.5px').length;
      return { fokus: form ? getComputedStyle(form).strokeWidth : null, markiert: weit };
    });
    let st = { fokus: null, markiert: 0 };
    for (let i = 0; i < 12 && st.fokus === null; i++) {
      await page.keyboard.press('Tab');
      st = await stand();
    }
    pruefe('Fokus: ein Radstück zeigt den Tastaturfokus als Rand', st.fokus === '3.5px', `Strichbreite ${st.fokus}`);
    pruefe('Fokus: nur das fokussierte Radstück ist markiert', st.markiert === 1, `${st.markiert} markiert`);
    await page.keyboard.press('Tab');
    st = await stand();
    pruefe('Fokus: nach dem Weitertabben wandert die Markierung mit', st.markiert === 1, `${st.markiert} markiert`);
    // The device switches between light and dark while the focus rests on a piece: the mark keeps the page's text colour.
    const farben = () => page.evaluate(() => {
      const p = document.activeElement?.querySelector('path, circle');
      const text = document.activeElement?.closest('[role=dialog]');
      return p && text ? [getComputedStyle(p).stroke, getComputedStyle(text).color] : ['', '-'];
    });
    const hell = await farben();
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction((alt) => getComputedStyle(document.querySelector('[role=dialog]')).color !== alt, hell[1], { timeout: 5000 });
    const dunkel = await farben();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction((alt) => getComputedStyle(document.querySelector('[role=dialog]')).color === alt, hell[1], { timeout: 5000 });
    pruefe('Fokus: der Rand folgt dem Wechsel zwischen hell und dunkel', hell[0] === hell[1] && dunkel[0] === dunkel[1], `${hell} | ${dunkel}`);
    // A press with the mouse focuses the piece too, but draws nothing (fokusMarke: a tap is not keyboard focus).
    // Released elsewhere, so the press does not become a click that leaves the wheel.
    const stueck = page.locator('g[role=button]').first();
    await stueck.hover();
    await page.mouse.down();
    st = await stand();
    const fokussiert = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'button');
    await page.mouse.move(2, 2);
    await page.mouse.up();
    pruefe('Fokus: ein Tipp auf ein Radstück zeichnet keinen Rand', fokussiert && st.markiert === 0, `${st.markiert} markiert, fokussiert ${fokussiert}`);
  }
  // Tab across the whole wheel page: a piece the screen cuts off turns into view when the keyboard focuses it, so every
  // focused piece's centre lies inside the window and carries the stroke (WCAG 2.4.7). Every piece stays reachable.
  for (const [b, h] of [[1180, 820], [820, 1180], [1024, 680]]) {
    await page.setViewportSize({ width: b, height: h });
    await page.waitForTimeout(400);
    await page.evaluate(() => { (document.activeElement instanceof HTMLElement) && document.activeElement.blur(); });
    const gesamt = await page.locator('svg g[role=button]').count();
    const gesehen = new Set();
    const schlecht = [];
    for (let i = 0; i < gesamt + 25 && gesehen.size < gesamt; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(380); // the wheel glides for 200 ms
      const st = await page.evaluate(() => {
        const a = document.activeElement;
        if (a?.getAttribute('role') !== 'button' || a.tagName.toLowerCase() !== 'g') return null;
        const r = a.getBoundingClientRect();
        const m = a.querySelector('path, circle');
        return {
          name: a.getAttribute('aria-label'),
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          strich: m ? getComputedStyle(m).strokeWidth : null,
          b: document.documentElement.clientWidth,
          h: document.documentElement.clientHeight,
        };
      });
      if (!st) continue;
      gesehen.add(st.name);
      if (!(st.x >= 0 && st.x <= st.b && st.y >= 0 && st.y <= st.h && st.strich === '3.5px')) {
        schlecht.push(`${st.name} (${Math.round(st.x)},${Math.round(st.y)}) Strich ${st.strich}`);
      }
    }
    pruefe(`Fokus ${b}x${h}: jedes per Tab erreichte Radstück liegt mit der Mitte im Fenster und zeigt den Rand`,
      schlecht.length === 0 && gesehen.size > 0, schlecht.slice(0, 4).join('; '));
    pruefe(`Fokus ${b}x${h}: alle ${gesamt} Radstücke bleiben per Tastatur erreichbar`, gesehen.size === gesamt, `${gesehen.size} von ${gesamt}`);
  }
  // Rapid Tab: the next Tab arrives while the wheel still glides to the previous piece, so a piece may look visible only
  // mid-glide and the old glide would end on its own target. Where the wheel ends depends on the whole run of keys, so
  // each piece gets its own fresh page: n quick Tabs, then the glide settles and the piece the focus ended on — its box
  // including the focus stroke — lies wholly inside the window, whatever the rhythm of the keys.
  for (const [b, h, luecken] of [[820, 1180, [0, 30, 40, 60]], [1180, 820, [0, 30, 60]], [1024, 680, [0, 30, 60]], [390, 700, [0, 30, 60]]]) {
    await page.setViewportSize({ width: b, height: h });
    for (const luecke of luecken) {
      const schlecht = [];
      let gesamt = 0;
      for (let n = 1; n <= (gesamt || 40); n++) {
        await page.goto('about:blank');
        await page.goto(SEITE);
        await rad().waitFor({ timeout: 5000 });
        gesamt = await page.locator('svg g[role=button]').count();
        for (let i = 0; i < n; i++) {
          await page.keyboard.press('Tab');
          if (luecke > 0) await page.waitForTimeout(luecke);
        }
        await page.waitForTimeout(320); // the wheel glides for 200 ms
        const st = await page.evaluate(() => {
          const a = document.activeElement;
          if (a?.getAttribute('role') !== 'button' || a.tagName.toLowerCase() !== 'g') return null;
          const r = a.getBoundingClientRect();
          const rand = 2; // half the 3.5 px focus stroke, rounded up
          return {
            name: a.getAttribute('aria-label'),
            ueber: Math.round(Math.max(rand - r.left, rand - r.top, r.right + rand - document.documentElement.clientWidth, r.bottom + rand - document.documentElement.clientHeight)),
          };
        });
        if (st && st.ueber > 0) schlecht.push(`Tab ${n} „${st.name}“ ragt ${st.ueber} px hinaus`);
      }
      pruefe(`Fokus ${b}x${h}, Tab im Abstand von ${luecke} ms: nach dem Gleiten liegt jedes Radstück samt Rand ganz im Fenster`,
        schlecht.length === 0 && gesamt > 0, schlecht.slice(0, 3).join('; '));
    }
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(400);
  // A screen reader's press in Chromium: pointerdown and pointerup on the button's <g> at (0, 0), then a click with
  // detail 1. No browser API here triggers the real one, so the same events are dispatched; the check also holds what the
  // app tells them apart by: a real tap never has a <g> or <text> as its target.
  {
    const frisch = async () => {
      await page.goto('about:blank');
      await page.goto(SEITE);
      await rad().waitFor({ timeout: 5000 });
      await page.waitForTimeout(300);
    };
    await frisch();
    const namen = await page.locator('svg g[role=button]').evaluateAll((a) => a.map((g) => g.getAttribute('aria-label')));
    const falsch = [];
    for (const name of namen) {
      await frisch();
      await page.getByRole('button', { name, exact: true }).evaluate((g) => {
        const o = { bubbles: true, cancelable: true, composed: true, clientX: 0, clientY: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
        g.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
        g.dispatchEvent(new PointerEvent('pointerup', o));
        g.dispatchEvent(new PointerEvent('click', { ...o, detail: 1 }));
      });
      const [stueck, bereich] = name.split(' · ');
      // Waits for the result, not a fixed time: a page opens after a 260 ms glide, which took up to 1.2 s on a loaded machine.
      let nachher;
      let richtig = false;
      for (const ende = Date.now() + 5000; ; await page.waitForTimeout(50)) {
        nachher = await page.evaluate(() => ({
          rad: !!document.querySelector('svg[data-kontakt]'),
          weg: document.querySelector('nav[aria-label="Weg"]')?.textContent ?? '',
          vorn: [...document.querySelectorAll('svg[data-kontakt] text[font-weight="700"]')].map((t) => t.closest('g[role=button]')?.getAttribute('aria-label') ?? ''),
        }));
        richtig = bereich ? !nachher.rad && nachher.weg.includes(stueck) && nachher.weg.includes(bereich)
          : name === 'Per QR aufnehmen' ? await page.getByRole('button', { name: 'Einladen (Lehrergerät)' }).isVisible()
            : name.endsWith('Übung öffnen') ? !nachher.rad : nachher.rad && nachher.vorn.some((v) => v.endsWith(` · ${name}`));
        if (richtig || Date.now() > ende) break;
      }
      if (!richtig) falsch.push(`${name} → ${nachher.weg || 'Rad'}`);
    }
    pruefe(`Rad: der Druck einer Vorlesehilfe (Klick auf die Gruppe bei 0, 0) wirkt an jedem der ${namen.length} Knöpfe`, falsch.length === 0 && namen.length > 6, falsch.slice(0, 3).join('; '));
    await frisch();
    await page.evaluate(() => {
      window.__ziele = [];
      for (const art of ['pointerdown', 'pointerup', 'click']) window.addEventListener(art, (e) => window.__ziele.push(e.target.nodeName), true);
    });
    for (const art of ['tippen', 'klicken']) {
      const b = await page.getByRole('button', { name: 'Rechnen', exact: true }).locator('text').boundingBox();
      if (art === 'tippen') await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(500);
    }
    const ziele = await page.evaluate(() => window.__ziele);
    pruefe('Rad: ein echter Tipp oder Klick trifft nie eine Gruppe oder einen Text', ziele.length >= 5 && !ziele.some((z) => z === 'g' || z === 'text'), ziele.join(' '));
    await frisch();
  }
  pruefe('Rad: „QR aufnehmen“ sichtbar', await page.getByRole('button', { name: 'Per QR aufnehmen' }).isVisible());
  // The system's back on the page „Gerät aufnehmen“ goes to the wheel, not out of the app.
  await rad().click();
  await page.getByRole('button', { name: 'Einladen (Lehrergerät)' }).waitFor({ timeout: 5000 });
  await page.goBack();
  pruefe('Zurück-Geste auf der Netz-Seite führt zum Rad, nicht aus der App',
    await rad().waitFor({ timeout: 5000 }).then(() => true, () => false) && page.url().startsWith(SEITE));

  // The „Level N“ button of a round resets it; with progress it asks first („Ja, neu“ confirms).
  const levelKnopf = async (name) => {
    await page.getByRole('button', { name }).click();
    const frage = page.getByRole('group', { name: 'Neu anfangen?' });
    if (await frage.isVisible()) await frage.getByRole('button', { name: 'Ja, neu' }).click();
  };
  const level = async (n) => {
    await page.getByRole('button', { name: new RegExp(`^Level ${n}:`) }).click();
    await page.waitForTimeout(450); // a level jump stamps the step guard: „Los ▶“ within 350 ms of it is ignored on purpose
  };
  // A double tap on „Weiter“ moves exactly one step: the new step's own „Weiter“ sits at the same place and is
  // already enabled, so without the guard the second tap of the pair skips a step. Checked on the exact counter
  // („N von M“ on a line of its own; its element also holds the „Level“ button, so no getByText): it must grow by
  // exactly 1, so a skip (or no move at all) fails; with the window set to 0 this fails.
  const zaehlerNr = () => page.evaluate(() => {
    const m = /^(\d+) von \d+$/m.exec(document.body.innerText);
    return m ? Number(m[1]) : null;
  });
  // Only a step whose „Weiter“ sits where the next step's „Weiter“ does can be skipped (the second tap lands on the
  // same spot): call it where the layout of two neighbouring steps matches, or the check could not fail.
  const doppeltipp = async (titel) => {
    await page.waitForTimeout(450); // „Los ▶“ just changed the step: a tap within 350 ms of it is ignored on purpose
    const weiterKnopf = page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ });
    const vorher = await zaehlerNr();
    await weiterKnopf.dblclick();
    await page.waitForTimeout(700);
    const nachher = await zaehlerNr();
    pruefe(titel, vorher !== null && nachher === vorher + 1, `Zähler vorher ${vorher}, nachher ${nachher}`);
  };
  const los = async () => {
    try {
      await page.getByRole('button', { name: 'Los ▶' }).click({ timeout: 15000 });
    } catch (e) {
      // What the page showed instead (test names only) — into the project's gitignored .tmp/.
      await page.screenshot({ path: fileURLToPath(new URL(`../../../.tmp/e2e-los-${engine}.png`, import.meta.url)) }).catch(() => undefined);
      throw e;
    }
  };

  await oeffne('Geschichten · Lesen');
  pruefe('Ohne Namen: „Wer macht mit?“', await page.getByText('Wer macht mit?').isVisible());
  await bedienbar(pruefe, 'Namen-Seite mit Weg und „Nebenan“: alles mindestens 44 px hoch, Felder mindestens 16 px', page);
  {
    // „Nebenan“ buttons: a keyboard focus draws an outline, a mouse click does not.
    const nb = page.getByRole('button', { name: /^Nebenan:/ }).first();
    const kontur = () => nb.evaluate((e) => getComputedStyle(e).outlineStyle);
    const ohne = await kontur();
    await nb.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const mit = await kontur();
    // No double-tap zoom: touch-action is not inherited, the browser intersects it along the ancestor chain, so
    // html and body must both say 'manipulation' and no element up to the root may narrow it to 'auto'.
    const ta = await nb.evaluate((e) => {
      const weg = (start) => { const k = []; for (let x = start; x; x = x.parentElement) k.push(getComputedStyle(x).touchAction); return k; };
      const text = document.querySelector('h1, h2, p');
      return { html: getComputedStyle(document.documentElement).touchAction, body: getComputedStyle(document.body).touchAction, kette: weg(e), textKette: text ? weg(text) : [] };
    });
    pruefe('Doppeltipp-Zoom aus: html und body „manipulation“', ta.html === 'manipulation' && ta.body === 'manipulation', JSON.stringify(ta));
    pruefe('Doppeltipp-Zoom aus: „Nebenan“ und Text haben „manipulation“ im Vorfahren-Weg, nie „none“', [ta.kette, ta.textKette].every((k) => k.includes('manipulation') && !k.includes('none')), JSON.stringify(ta));
    pruefe('Fokus: „Nebenan“ zeigt den Tastaturfokus als Rahmen', ohne === 'none' && mit === 'solid', `ohne ${ohne}, mit ${mit}`);
    // Focus leaves the button first: a press on an already keyboard-focused button keeps :focus-visible.
    await page.keyboard.press('Tab');
    await nb.hover();
    await page.mouse.down();
    const getippt = await kontur();
    await page.mouse.move(2, 2);
    await page.mouse.up();
    pruefe('Fokus: ein Tipp auf „Nebenan“ zeichnet keinen Rahmen', getippt === 'none', `Rahmen ${getippt}`);
  }
  for (const name of ['Max', 'Moritz']) {
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Dazu' }).click();
  }
  await page.getByLabel('Name').fill('max');
  await page.getByRole('button', { name: 'Dazu' }).click();
  pruefe('Doppelter Name abgelehnt', await page.getByText('„max“ ist schon dabei.').isVisible());
  // The „✕ entfernen“ buttons are 44 px high and the name chips neither touch nor overlap (a wrong name must not be removed by a slip).
  await mindestens44('Namen: „✕ entfernen“ ist mindestens 44 px hoch', page.getByRole('button', { name: /entfernen$/ }));
  const chipKaesten = await page.locator('ol > li').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const beruehren = chipKaesten.some((a, i) => chipKaesten.some((b, k) => k > i && a.left < b.right + 8 && b.left < a.right + 8 && a.top < b.bottom + 8 && b.top < a.bottom + 8));
  pruefe('Namen: die Namens-Chips haben mindestens 8 px Abstand', chipKaesten.length === 2 && !beruehren, JSON.stringify(chipKaesten));
  await ohneUeberlauf('Namen: kein waagerechter Überlauf (820)');
  await page.setViewportSize({ width: 768, height: 1024 });
  await ohneUeberlauf('Namen: kein waagerechter Überlauf (768)');
  await page.setViewportSize({ width: 820, height: 1180 });
  // Removing a name with Enter on its „✕“: the pressed button is gone, the focus stays on the page's controls
  // (a neighbouring „✕“, and on the names page itself when the last name goes), never on body.
  await page.getByLabel('Name').fill('Zora');
  await page.getByRole('button', { name: 'Dazu' }).click();
  const entfernen = async (name) => {
    const k = page.getByRole('button', { name: `${name} entfernen` });
    await k.focus();
    await k.press('Enter');
    await page.waitForTimeout(450); // a second removal within 350 ms is refused (double tap)
  };
  // Max, Moritz, Zora: a name from the middle goes, the focus takes the NEXT name's „✕“ (the pressed button is gone,
  // so its place is remembered), then the last name goes: the one before it; the last of all: the names page.
  await page.getByLabel('Name').fill('moritz');
  await page.getByRole('button', { name: 'Dazu' }).click();
  const schonDabei = page.getByText('„moritz“ ist schon dabei.');
  const abgelehnt = await schonDabei.isVisible();
  await entfernen('Moritz');
  pruefe('Namen: „„moritz“ ist schon dabei.“ geht weg, wenn Moritz entfernt ist', abgelehnt && (await schonDabei.count()) === 0);
  await fokusGenau('Namen: nach „Moritz entfernen“ liegt der Fokus auf „Zora entfernen“', 'BUTTON|Zora entfernen');
  await page.getByLabel('Name').fill('');
  await entfernen('Zora');
  await fokusGenau('Namen: nach „Zora entfernen“ (letzter Name der Liste) liegt der Fokus auf „Max entfernen“', 'BUTTON|Max entfernen');
  await entfernen('Max');
  await fokusGenau('Namen: nach dem Entfernen des letzten Namens liegt der Fokus auf dem Feld „Name“', 'INPUT|Name');
  // A name typed but not yet added with „Dazu“ takes part when „Los geht's“ is pressed (never lost without a word).
  pruefe('Namen: genau eine Überschrift der Ebene 1 auf der Namen-Seite', (await page.locator('h1').count()) === 1);
  await namenfelderOhneKorrektur(pruefe, 'Namen-Seite', page, 1);
  await page.getByLabel('Name').fill('Max');
  await page.getByRole('button', { name: 'Dazu' }).click();
  await page.getByLabel('Name').fill('Moritz');
  pruefe('Namen: ein getippter Name zählt im Knopf „Los geht\'s“ mit', (await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).count()) === 1);
  await page.getByLabel('Name').fill('max');
  await page.getByRole('button', { name: /Los geht's/ }).click();
  pruefe('Namen: ein abgelehnter getippter Name hält „Los geht\'s“ an und nennt den Grund',
    (await page.getByText('„max“ ist schon dabei.').isVisible()) && (await page.getByText('Wer macht mit?').isVisible()));
  {
    // The reason stands above the list: in a small window (or with many names) it was out of sight at „Los geht's“. Twice
    // the same reason: it comes into sight again.
    await page.setViewportSize({ width: 820, height: 340 });
    const gerollt = [];
    const da = [];
    for (let i = 0; i < 2; i += 1) {
      gerollt.push(await page.locator('[data-seitenscroll]').evaluate((e) => ((e.scrollTop = e.scrollHeight), e.scrollTop)));
      await page.getByRole('button', { name: /Los geht's/ }).click();
      da.push(await kommtInsBild(page.getByText('„max“ ist schon dabei.')));
    }
    pruefe('Namen: der Grund einer Ablehnung kommt ins Bild (kleines Fenster), auch beim zweiten Mal', gerollt[0] > 0 && da.every(Boolean), `gerollt ${gerollt}, im Bild ${da}`);
    await page.setViewportSize({ width: 820, height: 1180 });
  }
  await page.getByLabel('Name').fill('Moritz');
  await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).click();
  await page.waitForTimeout(450); // „Namen ändern“ below asks the step guard: within 350 ms of „Los geht's“ it is ignored on purpose
  pruefe('Namen: „Los geht\'s“ nimmt den getippten Namen mit', await page.getByText('Es fängt an:').isVisible());
  pruefe('Übung: genau eine Überschrift der Ebene 1 in der Runde', (await page.locator('h1').count()) === 1);
  await page.getByRole('button', { name: 'Namen ändern' }).click();
  await page.waitForTimeout(450);
  pruefe('Namen: beide Namen stehen in der Liste', (await page.locator('ol > li').count()) === 2 && (await page.locator('ol').innerText()).includes('Moritz'));
  {
    // After a removal the next chip's ✕ moves under the finger (names of the same width): a double tap removes one
    // name, not two (with the last one the stored story would go too).
    await entfernen('Moritz');
    await page.getByLabel('Name').fill('Tom');
    await page.getByRole('button', { name: 'Dazu' }).click();
    await page.waitForTimeout(450);
    const gespeichert = () => page.evaluate(() => localStorage.getItem('englisch-namen'));
    await page.getByRole('button', { name: 'Max entfernen' }).dblclick();
    await page.waitForTimeout(450);
    pruefe('Namen: Doppeltipp auf „✕“ entfernt genau einen Namen', (await gespeichert()) === '["Tom"]', `gespeichert ${await gespeichert()}`);
    // A held Enter on a ✕ removes one name too (the auto-repeat is dropped; focus moves on to the next ✕).
    await page.getByLabel('Name').fill('Ida');
    await page.getByRole('button', { name: 'Dazu' }).click();
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Tom entfernen' }).focus();
    // Longer than the 350 ms of the step guard: the repeats must be dropped, not only slowed down.
    for (let i = 0; i < 25; i++) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(33);
    }
    await page.keyboard.up('Enter');
    await page.waitForTimeout(450);
    pruefe('Namen: gehaltene Eingabetaste auf „✕“ entfernt genau einen Namen', (await gespeichert()) === '["Ida"]', `gespeichert ${await gespeichert()}`);
    await entfernen('Ida');
  }
  // A fresh page for the checks below (they start the first round of a page).
  await zurueck();
  await oeffne('Geschichten · Lesen');
  for (const name of ['Max', 'Moritz']) {
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Dazu' }).click();
  }
  await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).click();
  await fokusAuf('Namen: nach „Los geht\'s“ liegt der Fokus auf „Los ▶“, nicht auf der Seite', 'BUTTON');
  await page.waitForTimeout(450); // both page changes ask the step guard: a tap within 350 ms of the last is ignored on purpose
  await page.getByRole('button', { name: 'Namen ändern' }).click();
  await fokusAuf('Namen: nach „Namen ändern“ liegt der Fokus auf der Überschrift', 'H2');
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).click();
  await fokusAuf('Namen: nach „Los geht\'s“ (zurück in die Runde) liegt der Fokus nicht auf der Seite', 'DIV');
  await page.waitForTimeout(450); // „Los ▶“ refuses a tap within 350 ms of „Los geht's“ (double tap)
  await bedienbar(pruefe, 'Startseite einer Runde: alles mindestens 44 px hoch', page);
  await mindestens44('Level-Zahlen sind mindestens 44 px hoch', page.getByRole('group', { name: 'Level wählen' }).getByRole('button'));
  await mindestens44('„Namen ändern“ ist mindestens 44 px hoch', page.getByRole('button', { name: 'Namen ändern' }));
  pruefe('Geschichten: acht Level, Level 1 = Zoo', (await page.getByRole('group', { name: 'Level wählen' }).getByRole('button').count()) === 8
    && (await page.getByText('Level 1: A Day at the Zoo').isVisible()));
  await los();
  // Word buttons of a row: a short word („a“, „I“) is still a 44 px wide target, and the words are not packed together.
  const woerter = await page.locator('[lang=en] > div > button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const dicht = woerter.some((a, i) => woerter.some((b, k) => k > i && Math.abs(a.top - b.top) < 4 && b.left - a.right < 8 && a.left - b.right < 8));
  pruefe('Zoo: Wort-Knöpfe mindestens 44 px breit und hoch, mindestens 8 px Abstand', woerter.length > 3 && woerter.every((r) => r.width >= 44 && r.height >= 44) && !dicht,
    woerter.map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`).join(', '));
  for (const breite of [768, 1024, 820]) {
    await page.setViewportSize({ width: breite, height: breite === 820 ? 1180 : 1024 });
    await ohneUeberlauf(`Zoo: kein waagerechter Überlauf (${breite})`);
  }
  pruefe('Zoo: Max liest zuerst', (await page.getByRole('status').filter({ hasText: 'liest' }).filter({ hasText: 'Max' }).count()) > 0);
  tonPruefen('Zoo: Wort antippen spielt MP3', await ton(() => page.getByRole('button', { name: /^hot/ }).first().click()));
  tonPruefen('Zoo: Satz anhören spielt MP3', await anhoeren());
  // „Klingt falsch?“: after a clip it can be reported; the report names text, clip and place.
  await page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ }).waitFor();
  await bedienbar(pruefe, 'Klingt falsch?: Knopf mindestens 44 px hoch, Name enthält den sichtbaren Text', page, 'div:has(> button[aria-label^="Klingt falsch?"])');
  await page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ }).click();
  const gemeldet = await page.evaluate(() => JSON.parse(localStorage.getItem('englisch-meldungen') ?? '[]'));
  pruefe('Klingt falsch?: gemeldet mit Text, Datei und Ort', (await page.getByText(/Gemeldet ✓/).isVisible())
    && gemeldet.length === 1 && /^[0-9a-f]{40}\.mp3$/.test(gemeldet[0]?.datei ?? '') && gemeldet[0]?.wo === 'Geschichten · Level 1',
  JSON.stringify(gemeldet));
  pruefe('Klingt falsch?: „Gemeldet ✓“ steht in einer Statusmeldung (Sprachausgabe)', await page.getByRole('status').filter({ hasText: /Gemeldet ✓/ }).isVisible());
  await page.getByRole('button', { name: /^Weiter: .* ▶$/ }).click();
  pruefe('Zoo: dann Moritz', (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  // From the second card on the next card's „Weiter“ sits at the same spot (the first card's does not).
  await doppeltipp('Doppeltipp auf „Weiter“ (Geschichten): genau ein Schritt, der Zähler wächst um 1');
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: /^Weiter: .* ▶$/ }).click();
  pruefe('Zoo: nach Doppeltipp und einem Tipp wieder Moritz', (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  // „Level 1“ in the middle of a round asks first: „Nein, weiter“ keeps the progress, „Ja, neu“ resets.
  // The name says what the button does (it resets the round), and „expanded“ is set only while the question is open.
  pruefe('Level-Knopf der Runde: der Name sagt „neu anfangen“, geschlossen ohne aria-expanded',
    (await page.getByRole('button', { name: /^Level 1/ }).evaluateAll((l) => l.filter((e) => e.getAttribute('aria-pressed') === null).map((e) => `${e.getAttribute('aria-label') ?? e.textContent}|${e.getAttribute('aria-expanded')}`))).join() === 'Level 1 – neu anfangen|null');
  await page.getByRole('button', { name: 'Level 1' }).click();
  pruefe('Level-Knopf der Runde: bei offener Rückfrage aria-expanded="true"', (await page.getByRole('button', { name: /^Level 1/ }).evaluateAll((l) => l.some((e) => e.getAttribute('aria-expanded') === 'true'))));
  const frage = page.getByRole('group', { name: 'Neu anfangen?' });
  pruefe('Level-Knopf mit Fortschritt: Rückfrage „Neu anfangen?“, Fokus auf „Nein, weiter“',
    await frage.isVisible() && (await page.getByRole('button', { name: 'Nein, weiter' }).evaluate((e) => e === document.activeElement))
    && (await page.getByRole('button', { name: 'Nein, weiter' }).boundingBox())?.height >= 44
    && (await page.getByRole('button', { name: 'Ja, neu' }).boundingBox())?.height >= 44);
  await page.keyboard.press('Escape');
  pruefe('Escape schließt die Rückfrage, der Fortschritt bleibt, Fokus zurück auf „Level 1“',
    (await frage.count()) === 0 && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0
    && (await page.getByRole('button', { name: 'Level 1' }).evaluate((e) => e === document.activeElement)));
  // At 320 px (Slide Over) the open question stays inside the screen: no part cut off, the page scroller cannot be
  // panned sideways (it was 316 px wide at x = 12, WCAG 1.4.10).
  {
    const vorher = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Level 1' }).click();
    const mass = await frage.evaluate((g) => {
      const r = g.getBoundingClientRect();
      const sc = document.querySelector('[data-seitenscroll]');
      return { links: Math.round(r.left), rechts: Math.round(r.right), sc: sc ? [sc.scrollWidth, sc.clientWidth] : null };
    });
    pruefe('„Neu anfangen?“ bei 320 px: ganz im Bild, kein waagerechter Bildlauf', mass.links >= 0 && mass.rechts <= 320
      && mass.sc !== null && mass.sc[0] <= mass.sc[1], JSON.stringify(mass));
    await ohneUeberlauf('„Neu anfangen?“ bei 320 px: kein waagerechter Überlauf');
    await page.keyboard.press('Escape');
    await page.setViewportSize(vorher);
    await page.waitForTimeout(200);
  }
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.getByRole('button', { name: 'Nein, weiter' }).click();
  pruefe('„Nein, weiter“: Fortschritt bleibt', (await frage.count()) === 0 && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  // The question covers the round below it: it closes (progress kept) when focus leaves it, at a tap next to it and at
  // Escape with focus outside it. It stayed open over the word buttons the focus had moved to.
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  // The next control after the wrapper is „Namen ändern“ top right (the manual test MT-50 5c says so).
  pruefe('Tab über „Ja, neu“ hinaus schließt „Neu anfangen?“, der Fortschritt bleibt, Fokus auf „Namen ändern“',
    (await frage.count()) === 0 && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0
    && (await page.getByRole('button', { name: 'Namen ändern' }).evaluate((e) => e === document.activeElement)),
    await page.evaluate(() => document.activeElement?.textContent ?? ''));
  // Shift-Tab from „Nein, weiter“ goes back to the Level button (still inside, the question stays); Escape there closes
  // it too (it did nothing), focus stays on the button.
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.keyboard.press('Shift+Tab');
  const aufKnopf = (await frage.count()) === 1
    && (await page.getByRole('button', { name: /^Level 1/ }).evaluateAll((l) => l.some((e) => e === document.activeElement)));
  await page.keyboard.press('Escape');
  pruefe('Escape auf dem Level-Knopf schließt „Neu anfangen?“, Fokus bleibt auf dem Knopf', aufKnopf && (await frage.count()) === 0
    && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0
    && (await page.getByRole('button', { name: 'Level 1' }).evaluate((e) => e === document.activeElement)));
  await page.getByRole('button', { name: 'Level 1' }).click();
  const daneben = await page.evaluate(() => {
    // A spot outside the question and the button that is no control (a tap there must do nothing else).
    const g = document.querySelector('[role="group"][aria-label="Neu anfangen?"]');
    const r = g.getBoundingClientRect();
    for (const [x, y] of [[r.right + 10, r.top + 10], [r.left + 10, r.bottom + 10], [innerWidth - 4, innerHeight - 4]]) {
      const e = document.elementFromPoint(x, y);
      if (e && !g.contains(e) && !e.closest('button, a, input, [role="button"]')) return { x, y };
    }
    return null;
  });
  if (daneben) await page.mouse.click(daneben.x, daneben.y);
  pruefe('Tipp neben „Neu anfangen?“ schließt die Rückfrage, der Fortschritt bleibt', daneben !== null
    && (await frage.count()) === 0 && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0, JSON.stringify(daneben));
  await page.getByRole('button', { name: 'Level 1' }).click();
  // Focus going nowhere (Safari's tap on a spot that takes no focus) keeps it; Escape then closes it.
  await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur());
  const nochOffen = (await frage.count()) === 1;
  await page.keyboard.press('Escape');
  pruefe('Escape außerhalb von „Neu anfangen?“ schließt die Rückfrage', nochOffen && (await frage.count()) === 0
    && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  // A tap on „Namen ändern“ next to the open question only closes it (the tap presses nothing else).
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.getByRole('button', { name: 'Namen ändern' }).click();
  await page.waitForTimeout(300);
  pruefe('Tipp auf „Namen ändern“ neben „Neu anfangen?“ schließt nur die Rückfrage', (await frage.count()) === 0
    && (await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).count()) === 0);
  // With the question open, „Namen ändern“ activated without a pointer (VoiceOver, voice control) hides the round: the
  // question must not stay behind as an invisible inner level.
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.getByRole('button', { name: 'Namen ändern' }).evaluate((e) => e.click());
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).click();
  await page.waitForTimeout(300);
  pruefe('„Neu anfangen?“ ist nach „Namen ändern“ und zurück geschlossen', (await page.locator('[aria-label="Neu anfangen?"]').count()) === 0
    && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  {
    // The second tap of a double tap on „Los geht's“ can land on „Weiter“ of the round shown in its place: it must not
    // skip a card (the second tap is made on „Weiter“ itself, at once, whatever lies under the first one).
    await page.waitForTimeout(450);
    const vorher = await zaehlerNr();
    await page.getByRole('button', { name: 'Namen ändern' }).click();
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: /Los geht's mit 2 Personen/ }).click();
    await page.getByRole('button', { name: /^Weiter/ }).click();
    await page.waitForTimeout(450);
    const nachher = await zaehlerNr();
    pruefe('Namen: Doppeltipp auf „Los geht\'s“ – der zweite Tipp auf „Weiter“ überspringt keine Karte', vorher !== null && nachher === vorher,
      `Zähler vorher ${vorher}, nachher ${nachher}`);
  }
  await page.getByRole('button', { name: 'Level 1' }).click();
  await page.getByRole('button', { name: 'Ja, neu' }).click();
  pruefe('„Ja, neu“: zurück auf der Startseite der Übung', await page.getByRole('button', { name: 'Los ▶' }).isVisible());
  await los();
  pruefe('Auf dem ersten Schritt fragt der Level-Knopf nicht', await (async () => {
    await page.getByRole('button', { name: 'Level 1' }).click();
    return (await frage.count()) === 0 && (await page.getByRole('button', { name: 'Los ▶' }).isVisible());
  })());
  // Level 4: the readers steer the story — a choice waits for an answer, then the story goes on.
  await level(4);
  await los();
  let gewaehlt = false;
  let gesperrt = false;
  for (let i = 0; i < 60 && !(await page.getByText('Geschafft! 🎉').isVisible()); i += 1) {
    const wahl = page.getByRole('button', { name: /^A wählen$/ });
    if (await wahl.count()) {
      gesperrt ||= await page.getByRole('button', { name: 'Erst wählen' }).isDisabled();
      if (!gewaehlt) {
        await mindestens44('Geschichte: „A wählen“ und „Anhören“ sind mindestens 44 px hoch',
          page.getByRole('button', { name: /^(A|B|C) wählen$|^🔊 Anhören$/ }));
      }
      if (!gewaehlt) tonPruefen('Geschichte: Antwort anhören', await anhoeren('🔊 Anhören', 0));
      await wahl.click();
      gewaehlt = true;
    }
    await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).click();
  }
  pruefe('Geschichte: Weiter erst nach der Wahl', gesperrt);
  pruefe('Geschichte mit Wahl bis zum Ende', gewaehlt && (await page.getByText('Geschafft! 🎉').isVisible()));
  pruefe('Ende: „Nächstes Level ▶“', await page.getByRole('button', { name: 'Nächstes Level ▶' }).isVisible());
  await fokusAuf('Ende der Runde: Fokus liegt auf der Überschrift, nicht auf der Seite', 'H2');
  {
    // A second tap 120 ms after „Nächstes Level ▶“ that lands on the new page's „Los ▶“ (wherever it sits): the new
    // round mounted with the first tap, but the stamp of the step changes outlives the round, so the start page stays.
    await page.waitForTimeout(450);
    const kante = await page.getByRole('button', { name: 'Nächstes Level ▶' }).boundingBox();
    await page.touchscreen.tap(kante.x + 20, kante.y + kante.height - 8);
    await page.waitForTimeout(40);
    const losKante = await page.getByRole('button', { name: 'Los ▶' }).boundingBox();
    await page.waitForTimeout(40);
    await page.touchscreen.tap(losKante.x + losKante.width / 2, losKante.y + losKante.height / 2);
    await page.waitForTimeout(500);
    pruefe('Doppeltipp auf „Nächstes Level ▶“: die Startseite des neuen Levels bleibt stehen',
      (await page.getByRole('button', { name: 'Los ▶' }).isVisible()) && (await page.getByText('Es fängt an').isVisible()));
  }
  await fokusAuf('Ende der Runde: nach „Nächstes Level“ liegt der Fokus nicht auf der Seite', 'BUTTON');
  await zurueck();

  await page.reload();
  await page.waitForTimeout(700);
  await oeffne('Zeitformen · Lesen');
  pruefe('Namen bleiben nach dem Neuladen', (await page.getByText('Wer macht mit?').count()) === 0);
  await los();
  pruefe('Zeitformen: drei Zeilen', (await page.getByText(/^(Past|Present|Future) · /).count()) === 3);
  {
    // Leaving the page stops a clip that is still sounding (UebungSeite unmount). The clip is slowed to 1/16 so
    // that it cannot end by itself during the check.
    await page.evaluate(() => {
      const play = HTMLMediaElement.prototype.play;
      window.__playOrig = play;
      HTMLMediaElement.prototype.play = function () {
        this.playbackRate = 1 / 16;
        return play.call(this);
      };
    });
    const spielt = async () => page.evaluate(() => window.__ton.at(-1) === 'play');
    await page.evaluate(() => (window.__ton = []));
    await page.getByRole('button', { name: /Anhören/ }).first().click();
    await page.waitForFunction(() => window.__beginn.length > 0, null, { timeout: 8000 }).catch(() => undefined);
    const vorher = await spielt();
    await page.getByRole('button', { name: /^Zurück zu / }).first().click();
    await page.waitForTimeout(700);
    const weiter = await page.evaluate(() => new Promise((ok) => {
      const e = window.__tonElement;
      ok(e ? !e.paused : 'kein Element');
    }));
    await page.evaluate(() => { HTMLMediaElement.prototype.play = window.__playOrig; });
    pruefe('Seite verlassen: ein laufender Clip wird angehalten', vorher && weiter === false, `lief: ${vorher}, danach: ${weiter}`);
    await oeffne('Zeitformen · Lesen');
    await los();
  }
  {
    // A clip that starts only after the 4-s limit (MP3 from a slow school network): the red hint shows, and goes away
    // when the clip sounds after all — the child must not hear the word while being told it failed. The page is a
    // file:// one (no request to hold back), so play() itself starts 5.5 s late here.
    await page.evaluate(() => {
      const play = HTMLMediaElement.prototype.play;
      window.__playOrig = play;
      HTMLMediaElement.prototype.play = function () {
        if (this.muted) return play.call(this);
        return new Promise((ok, nein) => setTimeout(() => play.call(this).then(ok, nein), 5500));
      };
    });
    const hinweis = page.getByText('Vorlesen hat nicht geklappt', { exact: false });
    await page.evaluate(() => (window.__beginn = []));
    await page.getByRole('button', { name: '🔊 Anhören' }).nth(1).click();
    const gezeigt = await hinweis.waitFor({ timeout: 5000 }).then(() => true, () => false);
    const gespielt = await page.waitForFunction(() => window.__beginn.length > 0, null, { timeout: 10000 }).then(() => true, () => false);
    const weg = await hinweis.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
    await page.evaluate(() => { HTMLMediaElement.prototype.play = window.__playOrig; });
    await page.waitForFunction(() => window.__tonElement?.paused || window.__tonElement?.ended, null, { timeout: 15000 }).catch(() => undefined);
    pruefe('Vorlesen spät: der Hinweis „nicht geklappt“ verschwindet, wenn der Clip doch noch klingt', gezeigt && gespielt && weg,
      `Hinweis gezeigt: ${gezeigt}, Clip begann: ${gespielt}, Hinweis weg: ${weg}`);
  }
  await doppeltipp('Doppeltipp auf „Weiter“ (Zeitformen): genau ein Schritt, der Zähler wächst um 1');
  {
    // A held Enter on „Weiter“ (key repeat) moves exactly one step: the repeats are dropped, not only slowed to one per 350 ms.
    await page.waitForTimeout(450);
    const weiter = page.getByRole('button', { name: /^Weiter/ });
    await weiter.focus();
    await page.keyboard.down('Enter');
    for (let i = 0; i < 45; i += 1) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(33);
    }
    await page.keyboard.up('Enter');
    await page.waitForTimeout(300);
    pruefe('Enter gehalten auf „Weiter“ (Zeitformen): genau ein Schritt, „3 von“', await page.evaluate(() => /^3 von \d+$/m.test(document.body.innerText)));
  }
  tonPruefen('Zeitformen: Zeile anhören', await anhoeren('🔊 Anhören', 2));
  await mindestens44('Zeitformen: „🔊 Anhören“ jeder Zeile ist mindestens 44 px hoch', page.getByRole('button', { name: '🔊 Anhören' }));
  {
    // A new step starts at the top: at a short viewport the page scrolls, and „Weiter“ sits at the bottom; the next
    // card must not keep the scroll position (its first rows would be out of sight), and the focus must not scroll it away again.
    await page.setViewportSize({ width: 820, height: 560 });
    await page.waitForTimeout(300);
    const behaelter = page.locator('[data-seitenscroll]');
    const stand = () => behaelter.evaluate((e) => e.scrollTop);
    await behaelter.evaluate((e) => (e.scrollTop = e.scrollHeight));
    const vorher = await stand();
    await page.getByRole('button', { name: /^Weiter/ }).click();
    await page.waitForTimeout(600);
    const nachher = await stand();
    const kopfOben = await page.getByRole('button', { name: 'Namen ändern' }).evaluate((e) => e.getBoundingClientRect().top >= 0);
    pruefe('Zeitformen: nach „Weiter“ (kurzer Bildschirm) beginnt die neue Karte oben', vorher > 0 && nachher === 0 && kopfOben, `scrollTop ${vorher} → ${nachher}, Kopf sichtbar: ${kopfOben}`);
    // „Los geht's“ sits at the bottom of the names page: the round shown in its place must not keep that position, nor
    // the names page the one of the round.
    await page.setViewportSize({ width: 320, height: 420 });
    const unten = () => behaelter.evaluate((e) => (e.scrollTop = e.scrollHeight, e.scrollTop));
    const runde = await unten();
    await page.getByRole('button', { name: 'Namen ändern' }).evaluate((e) => e.click());
    await page.getByRole('button', { name: /^Los geht's/ }).waitFor();
    const namenOben = await stand();
    const namen = await unten();
    await page.waitForTimeout(450); // both page changes ask the step guard: a tap within 350 ms of the last is ignored on purpose
    await page.getByRole('button', { name: /^Los geht's/ }).click();
    await page.getByRole('button', { name: 'Namen ändern' }).waitFor();
    const rundeOben = await stand();
    pruefe('Zeitformen: „Wer macht mit?“ und die Karte danach beginnen oben (kurzer Bildschirm)', runde > 0 && namenOben === 0 && namen > 0 && rundeOben === 0,
      `Runde ${runde} → Namen ${namenOben}, Namen ${namen} → Runde ${rundeOben}`);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(450); // the step guard again: „Level 1“ below would be refused right after „Los geht's“
  }
  await levelKnopf('Level 1');
  await level(4);
  await los();
  pruefe('Zeitformen Level 4: Past und Future selbst sagen', (await page.getByLabel(/verdeckt/).count()) > 3
    && (await page.getByRole('button', { name: '🔊 Anhören' }).count()) === 1);
  await verdeckteBenannt(pruefe, 'Zeitformen Level 4: jedes verdeckte Wort trägt sein deutsches Wort im Namen', page, 4);
  pruefe('Zeitformen Level 4: die Namen der verdeckten Wörter sind verschieden', await page.getByLabel(/verdeckt/).evaluateAll((l) => new Set(l.map((e) => e.getAttribute('aria-label'))).size > 1));
  await zurueck();

  await oeffne('Schreiben · Lesen');
  await level(1);
  await page.getByRole('group', { name: 'Figuren' }).getByRole('button', { name: /Rex/ }).click();
  await los();
  pruefe('Schreiben: Max schreibt zuerst', (await page.getByRole('status').filter({ hasText: 'schreibt' }).filter({ hasText: 'Max' }).count()) > 0);
  await mindestens44('Schreiben: Kopfknöpfe „Namen ändern“ und „Level“ sind mindestens 44 px hoch',
    page.getByRole('button', { name: /^(Namen ändern|Level \d)$/ }));
  await mindestens44('Schreiben: Satzanfang-Chips sind mindestens 44 px hoch', page.getByRole('button', { name: /^(It is …|Hello!)/ }));
  await mindestens44('Schreiben: „Wörter zum Einfügen“ ist mindestens 44 px hoch', page.locator('summary'));
  {
    // A held Enter on the summary toggles the <details> once, not on every key repeat (six presses would toggle it back to where it began).
    const zusammen = page.locator('summary').first();
    await zusammen.focus();
    const vorher = await zusammen.evaluate((e) => e.parentElement.open);
    await page.keyboard.down('Enter');
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(33);
    }
    await page.keyboard.up('Enter');
    const nachher = await zusammen.evaluate((e) => e.parentElement.open);
    pruefe('Enter gehalten auf „Wörter zum Einfügen“: die Liste wechselt genau einmal', nachher === !vorher, `vorher ${vorher}, nachher ${nachher}`);
    if (nachher !== vorher) { await page.keyboard.press('Enter'); }
  }
  await page.locator('summary').click();
  await bedienbar(pruefe, 'Schreiben: Wörter-Chips (auch kurze wie „it“) und alle Knöpfe der Runde sind mindestens 44 px hoch und breit', page);
  await mindestens44('Schreiben: „Erzählen“ / „Jemand sagt etwas“ sind mindestens 44 px hoch', page.getByRole('group', { name: 'Was schreibst du?' }).getByRole('button'));
  await ohneUeberlauf('Schreiben: kein waagerechter Überlauf (820)');
  await page.setViewportSize({ width: 768, height: 1024 });
  await ohneUeberlauf('Schreiben: kein waagerechter Überlauf (768)');
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.getByRole('button', { name: /^It is …/ }).click();
  await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).pressSequentially('a sunny day.');
  await page.getByRole('button', { name: /^Fertig ✓ – weiter: Moritz/ }).click();
  pruefe('Schreiben: Satzanfang eingefügt, dann Moritz', (await page.getByText('It is a sunny day.').isVisible())
    && (await page.getByRole('status').filter({ hasText: 'Moritz' }).count()) > 0);
  {
    // Enter twice 60 ms apart on „Fertig ✓“: the first saves and clears the text, the second must not show the
    // „Bitte zuerst etwas …“ alert to the next child. The entry is taken back afterwards (the checks below expect Moritz).
    await page.waitForTimeout(450);
    await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill('Doppelt gedrückt.');
    await page.getByRole('button', { name: /^Fertig ✓/ }).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(450);
    pruefe('Schreiben: Enter zweimal auf „Fertig ✓“: ein Eintrag, keine Fehlermeldung für das nächste Kind',
      // with text: an empty alert region may stay in the page (it is mounted before its message, WCAG 4.1.3)
      (await page.getByRole('alert').filter({ hasText: /\S/ }).count()) === 0 && (await page.getByText('Doppelt gedrückt.').count()) === 1);
    await page.getByRole('button', { name: /Letzten Teil zurücknehmen/ }).click();
    await page.waitForTimeout(450);
  }
  {
    // iPad across: the pressed button sits at the bottom of the page. The next child must see its own name and the last line
    // (regression: only „weiter: …“ with the child after it was in sight), after „Fertig ✓“ and after taking the part back.
    await page.setViewportSize({ width: 1180, height: 746 });
    const unten = () => page.locator('[data-seitenscroll]').evaluate((e) => ((e.scrollTop = e.scrollHeight), e.scrollTop));
    const dran = page.getByRole('status').filter({ hasText: 'Jetzt schreibt' });
    const imBild = (e) => e.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const s = el.closest('[data-seitenscroll]').getBoundingClientRect();
      return r.top >= s.top - 1 && r.bottom <= s.bottom + 1;
    });
    await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill('Scrolled down.');
    const vorher = [await unten()];
    await page.getByRole('button', { name: /^Fertig ✓/ }).click();
    await page.waitForTimeout(450);
    const nachFertig = [await imBild(dran), await imBild(page.getByText('Scrolled down.'))];
    vorher.push(await unten());
    await page.getByRole('button', { name: /Letzten Teil zurücknehmen/ }).click();
    await page.waitForTimeout(450);
    const nachZurueck = [await imBild(dran), await imBild(page.getByText('It is a sunny day.'))];
    pruefe('Schreiben: nach „Fertig ✓“ und „Letzten Teil zurücknehmen“ (quer) sind „Jetzt schreibt: …“ und die letzte Zeile im Bild',
      vorher.every((v) => v > 0) && [...nachFertig, ...nachZurueck].every(Boolean), `gerollt ${vorher}; ${nachFertig}; ${nachZurueck}`);
    await page.setViewportSize({ width: 820, height: 1180 });
  }
  await page.getByRole('button', { name: '💬 Jemand sagt etwas' }).click();
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  pruefe('Schreiben: leer geht nicht', await page.getByText('Bitte zuerst etwas auf Englisch schreiben.').isVisible());
  await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).pressSequentially('Woof!');
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  pruefe('Schreiben: wörtliche Rede braucht eine Figur', await page.getByText('Wer sagt das? Bitte eine Figur antippen.').isVisible());
  await mindestens44('Schreiben: Figuren-Knöpfe zum Sagen sind mindestens 44 px hoch', page.getByRole('group', { name: 'Wer sagt es?' }).getByRole('button'));
  await page.getByRole('group', { name: 'Wer sagt es?' }).getByRole('button', { name: /Rex/ }).click();
  pruefe('Schreiben: „Wer sagt das?“ geht weg, wenn eine Figur angetippt ist', (await page.getByText('Wer sagt das? Bitte eine Figur antippen.').count()) === 0);
  await page.getByRole('button', { name: /^Hello!/ }).click();
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  pruefe('Schreiben: Rex sagt etwas', await page.getByText('“Woof! Hello!”').isVisible());
  {
    // A long unbroken word (a 60-letter run) must break inside the story's paragraphs at 320 px (Slide Over), narration and speech alike.
    await page.setViewportSize({ width: 320, height: 640 });
    const lang = 'Supercalifragilisticexpialidocious'.repeat(2).slice(0, 60);
    for (const art of ['erzaehlen', 'rede']) {
      if (art === 'rede') {
        await page.getByRole('button', { name: '💬 Jemand sagt etwas' }).click();
        await page.getByRole('group', { name: 'Wer sagt es?' }).getByRole('button', { name: /Rex/ }).click();
      } else {
        await page.getByRole('group', { name: 'Was schreibst du?' }).getByRole('button').first().click();
      }
      await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill(lang);
      await page.getByRole('button', { name: /^Fertig ✓/ }).click();
      await page.waitForTimeout(450);
    }
    const mass = await page.evaluate((w) => [...document.querySelectorAll('p')].filter((p) => p.textContent.includes(w))
      .map((p) => ({ breit: p.scrollWidth, innen: p.clientWidth, rechts: Math.round(p.getBoundingClientRect().right) })), lang);
    pruefe('Schreiben: langes Wort bricht um (320 px), Erzählung und wörtliche Rede', mass.length >= 1 && mass.every((m) => m.breit <= m.innen && m.rechts <= 320), JSON.stringify(mass));
    await ohneUeberlauf('Schreiben: langes Wort – kein waagerechter Überlauf (320)');
    for (let i = 0; i < 2; i += 1) {
      await page.getByRole('button', { name: /Letzten Teil zurücknehmen/ }).click();
      await page.waitForTimeout(450);
    }
    await page.setViewportSize({ width: 820, height: 1180 });
  }
  {
    // A double tap on „↩ Letzten Teil zurücknehmen“ takes back one part, not also the previous child's.
    const teile = () => page.evaluate(() => JSON.parse(localStorage.getItem('englisch-geschichte') ?? '{"eintraege":[]}').eintraege.length);
    await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill('Taken back.');
    await page.getByRole('button', { name: /^Fertig ✓/ }).click();
    await page.waitForTimeout(450);
    const vorher = await teile();
    await page.getByRole('button', { name: /Letzten Teil zurücknehmen/ }).dblclick();
    await page.waitForTimeout(450);
    const nachher = await teile();
    pruefe('Schreiben: Doppeltipp auf „Letzten Teil zurücknehmen“ nimmt genau einen Teil zurück', vorher === 3 && nachher === 2, `vorher ${vorher}, nachher ${nachher}`);
  }
  await page.reload();
  await page.waitForTimeout(700);
  await oeffne('Schreiben · Lesen');
  pruefe('Schreiben: Geschichte bleibt auf dem Gerät', await page.getByText('Eure Geschichte hat schon 2 Teile.').isVisible());
  await mindestens44('Schreiben: Figuren und „Lesen“ auf der Startseite sind mindestens 44 px hoch',
    page.getByRole('group', { name: 'Figuren' }).getByRole('button').or(page.locator('p').getByRole('button', { name: 'Lesen', exact: true })));
  {
    // The second tap of a double tap on „Neue Geschichte“ lands on „Ja, Geschichte löschen“: the story must stay.
    await page.getByRole('button', { name: 'Neue Geschichte' }).dblclick();
    await page.waitForTimeout(450);
    pruefe('Schreiben: Doppeltipp auf „Neue Geschichte“ löscht die Geschichte nicht, die Frage bleibt offen',
      (await page.evaluate(() => JSON.parse(localStorage.getItem('englisch-geschichte') ?? '{"eintraege":[]}').eintraege.length)) === 2
        && (await page.getByRole('button', { name: 'Ja, Geschichte löschen' }).isVisible()));
    await page.getByRole('button', { name: 'Nein', exact: true }).click();
    await page.waitForTimeout(450);
  }
  await page.getByRole('button', { name: 'Neue Geschichte' }).click();
  await fokusAuf('Schreiben: „Neue Geschichte“ – Fokus liegt auf „Nein“', 'BUTTON');
  pruefe('Schreiben: der Fokus ist auf „Nein“', await page.getByRole('button', { name: 'Nein', exact: true }).evaluate((e) => e === document.activeElement));
  await page.getByRole('button', { name: 'Nein', exact: true }).click();
  await page.waitForTimeout(300);
  await fokusGenau('Schreiben: „Nein“ gibt den Fokus an „Neue Geschichte“ zurück', 'BUTTON|Neue Geschichte');
  await page.getByRole('button', { name: 'Weiterschreiben ▶' }).click();
  // A half line of speech left in the field must not follow into the new story.
  await page.getByRole('button', { name: '💬 Jemand sagt etwas' }).click();
  await page.getByRole('textbox', { name: /sagt \(auf Englisch\)/ }).fill('Half a line of the old');
  await page.getByRole('button', { name: 'Geschichte beenden' }).click();
  await fokusAuf('Schreiben: Ende – Fokus liegt auf der Überschrift', 'H2');
  // The half line is not in the story: the end page says so, and „Weiterschreiben ▶“ brings it back.
  const zeileFehlt = page.getByText('Die angefangene Zeile fehlt hier noch.');
  pruefe('Schreiben: Ende – die angefangene Zeile fehlt, und die Seite sagt es', await zeileFehlt.isVisible());
  await page.getByRole('button', { name: 'Weiterschreiben ▶' }).click();
  const zeile = page.getByRole('textbox', { name: /sagt \(auf Englisch\)/ });
  pruefe('Schreiben: „Weiterschreiben ▶“ bringt die angefangene Zeile zurück', (await zeile.inputValue()) === 'Half a line of the old');
  await zeile.fill('');
  await page.getByRole('button', { name: 'Geschichte beenden' }).click();
  pruefe('Schreiben: Ende ohne angefangene Zeile – kein Hinweis', (await zeileFehlt.count()) === 0);
  await page.getByRole('button', { name: 'Weiterschreiben ▶' }).click();
  await zeile.fill('Half a line of the old');
  await page.getByRole('button', { name: 'Geschichte beenden' }).click();
  await page.getByRole('button', { name: 'Neue Geschichte' }).click();
  await page.waitForTimeout(450); // „Ja“ refuses a tap within 350 ms of „Neue Geschichte“ (double tap)
  await page.getByRole('button', { name: 'Ja, Geschichte löschen' }).click();
  await fokusAuf('Schreiben: nach „Ja, Geschichte löschen“ liegt der Fokus nicht auf der Seite', 'BUTTON');
  await los();
  pruefe('Schreiben: die neue Geschichte beginnt mit leerem Feld im Modus „Erzählen“',
    (await page.getByRole('textbox', { name: 'Auf Englisch weitererzählen:' }).inputValue()) === ''
      && (await page.getByRole('button', { name: '📝 Erzählen' }).getAttribute('aria-pressed')) === 'true');
  await zurueck();

  // With the last name gone the story goes too: the still-mounted round must not keep (or write back) it.
  await oeffne('Schreiben · Lesen');
  await los();
  await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).pressSequentially('Old line of the removed child.');
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  await page.getByRole('button', { name: 'Namen ändern' }).click();
  for (const name of ['Max', 'Moritz']) {
    await page.waitForTimeout(450); // ✕ and the round's steps refuse a tap within 350 ms of a page change (double tap)
    await page.getByRole('button', { name: `${name} entfernen` }).click();
  }
  // The last name takes the story along: asked first, „Nein“ keeps both (regression R103-U1: gone without a word).
  await fokusGenau('Namen: die Frage nach der Geschichte beginnt auf „Nein“', 'BUTTON|Nein');
  await page.getByRole('button', { name: 'Nein', exact: true }).click();
  await fokusGenau('Namen: nach „Nein“ liegt der Fokus wieder auf „Moritz entfernen“', 'BUTTON|Moritz entfernen');
  pruefe('Namen: das ✕ am letzten Namen löscht die Geschichte nicht ohne Frage',
    (await page.evaluate(() => localStorage.getItem('englisch-geschichte') ?? '')).includes('Old line') && (await page.locator('ol > li').count()) === 1);
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Moritz entfernen' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Ja, Geschichte löschen' }).click();
  await fokusGenau('Namen: nach „Ja, Geschichte löschen“ liegt der Fokus auf dem Feld „Name“', 'INPUT|Name');
  await page.getByLabel('Name').fill('Zoe');
  await page.getByRole('button', { name: 'Dazu' }).click();
  await page.getByRole('button', { name: /Los geht's/ }).click();
  await page.waitForTimeout(450);
  pruefe('Schreiben: nach dem letzten Namen ist die Geschichte der neuen Kinder leer',
    (await page.getByText('Old line of the removed child.').count()) === 0 && (await page.getByText('Eure Geschichte hat schon').count()) === 0);
  await los();
  await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).pressSequentially('New line.');
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  pruefe('Schreiben: nichts vom entfernten Kind wird wieder gespeichert',
    !(await page.evaluate(() => localStorage.getItem('englisch-geschichte') ?? '')).match(/Max|Moritz|Old line/));
  await zurueck();
  await page.evaluate(() => {
    localStorage.removeItem('englisch-geschichte');
    localStorage.setItem('englisch-namen', JSON.stringify(['Max', 'Moritz']));
  });
  await page.reload();
  await page.waitForTimeout(700);

  await oeffne('Gefühle · Sprechen');
  await level(2);
  await los();
  pruefe('Gefühle: Bild und Satz', await page.getByText('😊').first().isVisible());
  await zurueck();
  await oeffne('Gefühle · Sprechen');
  await level(3);
  await los();
  await verdeckteBenannt(pruefe, 'Gefühle Level 3: jedes verdeckte Wort trägt sein deutsches Wort im Namen', page, 1);
  await zurueck();

  // Gespräche: choose a line, read it, then the other role answers — a bubble per line.
  await oeffne('Gespräche · Sprechen');
  await level(1);
  await los();
  pruefe('Gespräch: Jetzt spricht, Sätze zum Sagen', (await page.getByRole('status').filter({ hasText: 'spricht' }).count()) > 0
    && (await page.getByRole('button', { name: /^A sagen$/ }).isVisible()));
  pruefe('Gespräch: Hörmodus – die Sätze sind verdeckt, „Text zeigen“ deckt auf',
    (await page.getByRole('button', { name: 'Text zeigen' }).count()) >= 2 && (await page.getByRole('button', { name: '📖 Text zeigen' }).count()) === 1);
  pruefe('Gespräch: jede Antwort hat Bilder, auch wenn der Text verdeckt ist',
    (await page.getByTestId('antwort-bild').count()) >= 2 && (await page.getByTestId('antwort-bild').first().isVisible()));
  await mindestens44('Gespräch: „Text zeigen“, „Nur hören“ und „A sagen“ sind mindestens 44 px hoch',
    page.getByRole('button', { name: /Text zeigen$|^👂 Nur hören$|^(A|B|C) sagen$/ }));
  tonPruefen('Gespräch: Satz anhören', await anhoeren('🔊 A anhören', 0));
  await ohneDoppelteNamen(pruefe, 'Gespräch (Hörmodus): „Text zeigen“, „Anhören“ und „Alle zusammen“ sind pro Antwort in einer benannten Gruppe unterscheidbar', page);
  pruefe('Gespräch: jede Antwort ist eine Gruppe „Antwort A“, „Antwort B“ …', (await page.getByRole('group', { name: /^Antwort [A-C]$/ }).count()) >= 2);
  await mindestens44('Gespräch: „Alle zusammen“ ist mindestens 44 px hoch', page.getByRole('button', { name: '👥 Alle zusammen' }));
  await page.getByRole('button', { name: '👥 Alle zusammen' }).first().click();
  pruefe('Gespräch: „Alle zusammen“ sagt, dass alle nachsprechen', await page.getByText('Alle sprechen den Satz jetzt zusammen nach!').isVisible());
  await rueckmeldungLive(pruefe, 'Gespräch: „Alle zusammen“ steht in einer Live-Region', page);
  await page.getByRole('button', { name: '📖 Text zeigen' }).click();
  pruefe('Gespräch: „📖 Text zeigen“ zeigt die Sätze, „👂 Nur hören“ verdeckt sie wieder',
    (await page.getByRole('button', { name: 'Text zeigen', exact: true }).count()) === 0 && (await page.getByRole('button', { name: '👂 Nur hören' }).count()) === 1);
  await page.getByRole('button', { name: '👂 Nur hören' }).click();
  await page.getByRole('button', { name: '📖 Text zeigen' }).click(); // the sentences stay shown from here on
  let textBleibt;
  let verlauf = false;
  let dranSichtbar = true;
  for (let i = 0; i < 15 && !(await page.getByText('Geschafft! 🎉').isVisible()); i += 1) {
    await page.getByRole('button', { name: /^A sagen$/ }).click();
    await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).click();
    verlauf ||= await page.getByRole('log', { name: 'Gespräch bisher' }).isVisible();
    // The next step or the end must show before the loop looks again (else a slow run can hang here).
    await page.getByRole('button', { name: /^A sagen$/ }).or(page.getByText('Geschafft! 🎉')).first().waitFor({ timeout: 10000 });
    if (textBleibt === undefined && !(await page.getByText('Geschafft! 🎉').isVisible())) {
      textBleibt = (await page.getByRole('button', { name: 'Text zeigen', exact: true }).count()) === 0
        && (await page.getByRole('button', { name: '👂 Nur hören' }).count()) === 1;
    }
    // Who speaks stands at the bottom and comes into sight on every step, also as the bubbles grow.
    if (!(await page.getByText('Geschafft! 🎉').isVisible())) {
      dranSichtbar &&= await page
        .waitForFunction(() => {
          const zeile = [...document.querySelectorAll('[role=status]')].find((e) => /^Jetzt /.test(e.textContent ?? ''));
          const weiter = [...document.querySelectorAll('button')].find((e) => /^(Weiter: .* ▶|Fertig ✓|Erst wählen)$/.test(e.textContent ?? ''));
          const sichtbar = (e) => {
            const r = e?.getBoundingClientRect();
            return r !== undefined && r.top >= 0 && r.bottom <= window.innerHeight + 0.5;
          };
          return sichtbar(zeile) && sichtbar(weiter);
        }, undefined, { timeout: 3000 })
        .then(() => true, () => false);
    }
  }
  pruefe('Gespräch: wer „Text zeigen“ gewählt hat, behält die Sätze im nächsten Schritt', textBleibt === true);
  await fokusAuf('Gespräch: Ende – Fokus liegt auf der Überschrift', 'H2');
  pruefe('Gespräch: Sprechblasen und Ende', verlauf && (await page.getByText('Geschafft! 🎉').isVisible()));
  pruefe('Gespräch: wer dran ist, steht unten über „Weiter“ – beide immer zu sehen', dranSichtbar);
  // Small (enlarged) window: the start page after it begins at the top, not where the end page was scrolled (regression).
  await page.setViewportSize({ width: 590, height: 410 });
  const gerollt = () => page.locator('[data-seitenscroll]').evaluate((e) => e.scrollTop);
  await page.locator('[data-seitenscroll]').evaluate((e) => (e.scrollTop = e.scrollHeight));
  const endeGerollt = await gerollt();
  await page.getByRole('button', { name: /^Noch einmal ▶$/ }).click();
  await fokusAuf('Gespräch: nach „Noch einmal“ liegt der Fokus nicht auf der Seite', 'BUTTON');
  const startGerollt = await gerollt();
  pruefe('Gespräch: nach „Noch einmal“ beginnt die Startseite oben (590×410)', endeGerollt > 0 && startGerollt === 0, `${endeGerollt} → ${startGerollt}`);
  await page.setViewportSize({ width: 820, height: 1180 });
  await zurueck();
  await oeffne('Gespräche · Sprechen');
  await level(1);
  await los();
  // The automatic scroll of a conversation keeps „Weiter“ clear of the wheel in the corner (it sits fixed over the page).
  for (const [breite, hoehe] of [[768, 1024], [568, 700]]) {
    await page.setViewportSize({ width: breite, height: hoehe });
    let frei = true;
    let detail = '';
    const messen = async () => {
      await page.waitForTimeout(900); // the smooth scroll ends
      const weiter = page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓|Erst wählen)$/ });
      if ((await weiter.count()) === 0) return;
      const w = await weiter.boundingBox();
      const r = await page.getByRole('button', { name: /^Zurück zu / }).boundingBox();
      const schnitt = Math.max(0, Math.min(w.x + w.width, r.x + r.width) - Math.max(w.x, r.x)) * Math.max(0, Math.min(w.y + w.height, r.y + r.height) - Math.max(w.y, r.y));
      const getroffen = await weiter.evaluate((e) => { const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return t === e || e.contains(t); });
      if (schnitt > 0 || !getroffen) { frei = false; detail += ` ${breite}: Schnitt ${Math.round(schnitt)} px², Mitte getroffen ${getroffen}`; }
    };
    const sagen = page.getByRole('button', { name: /^[AB] sagen$/ });
    for (let i = 0; i < 4 && !(await page.getByText('Geschafft! 🎉').isVisible()); i += 1) {
      await sagen.first().click();
      await messen();
      await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).click();
      await sagen.or(page.getByText('Geschafft! 🎉')).first().waitFor({ timeout: 10000 });
      await messen();
    }
    pruefe(`Gespräch (${breite}×${hoehe}): „Weiter“ liegt nach jedem Schritt frei vom Rad`, frei, detail);
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await zurueck();

  // Zahlen und Preise: coins are dragged onto the tray (a short tap lays one too), the amount is heard, never shown first.
  await oeffne('Zahlen und Preise · Rechnen');
  await level(1);
  await los();
  tonPruefen('Preise: Betrag anhören', await anhoeren('🔊 Betrag anhören', 0));
  const pfund = page.getByRole('button', { name: '1 Pfund Münze' });
  const tablett = page.getByRole('group', { name: 'Tablett' });
  const ziehe = async (von, nach) => {
    const a = await von.boundingBox();
    const b = await nach.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
  };
  let wischeSeite;
  if (engine === 'chromium') {
    // A coin dragged sideways with a real touch (CDP) is the coin's gesture, not the page swipe to the next exercise.
    const cdp = await context.newCDPSession(page);
    const beruehre = async (art, x, y) =>
      cdp.send('Input.dispatchTouchEvent', { type: art, touchPoints: art === 'touchEnd' ? [] : [{ x, y }] });
    const wisch = async (von, nach, vorEnde) => {
      await beruehre('touchStart', von.x, von.y);
      for (let i = 1; i <= 8; i += 1) await beruehre('touchMove', von.x + ((nach.x - von.x) * i) / 8, von.y + ((nach.y - von.y) * i) / 8);
      await vorEnde?.(); // runs between the last move and the lift
      await beruehre('touchEnd', nach.x, nach.y);
      await page.waitForTimeout(500);
    };
    const m = await pfund.boundingBox();
    await wisch({ x: m.x + m.width / 2, y: m.y + m.height / 2 }, { x: 790, y: m.y + m.height / 2 + 143 });
    pruefe('Preise: eine seitlich gezogene Münze wischt nicht zur Nachbarseite (Runde bleibt)', await page.getByText('Auf dem Tablett:').isVisible());
    wischeSeite = wisch;
  }
  pruefe('Preise: ohne Münze steht 0 auf dem Tablett', await page.getByText('Auf dem Tablett: 0p').isVisible());
  await ziehe(pfund, tablett);
  pruefe('Preise: eine Münze auf das Tablett gezogen', await page.getByText('Auf dem Tablett: £1.00').isVisible());
  pruefe('Preise: die Summe auf dem Tablett ist eine Statusmeldung (wird vorgelesen)', (await page.locator('p[role="status"]', { hasText: 'Auf dem Tablett: £1.00' }).count()) === 1);
  await ziehe(pfund, page.getByText('Preise', { exact: false }).first()); // dropped beside the tray: nothing is laid
  pruefe('Preise: neben dem Tablett losgelassen legt nichts', await page.getByText('Auf dem Tablett: £1.00').isVisible());
  await pfund.click();
  pruefe('Preise: ein kurzes Antippen legt auch eine Münze (wer nicht ziehen kann)', await page.getByText('Auf dem Tablett: £2.00').isVisible());
  await page.getByRole('button', { name: 'Leeren' }).click();
  pruefe('Preise: Leeren räumt das Tablett', await page.getByText('Auf dem Tablett: 0p').isVisible());
  // Keyboard: the last coin taken off the tray, and „Leeren“, hand the focus to the first coin of „Münzen“, not to the round.
  const ersteMuenze = await page.evaluate(() => document.querySelector('[role="group"][aria-label="Münzen"] button')?.getAttribute('aria-label') ?? '');
  const ziel = `BUTTON|${ersteMuenze}`;
  await pfund.focus();
  await pfund.press('Enter');
  const weg = page.getByRole('button', { name: /wieder wegnehmen$/ });
  await weg.first().focus();
  await weg.first().press('Enter');
  await page.waitForTimeout(300);
  await fokusGenau('Preise: nach dem Wegnehmen der letzten Münze liegt der Fokus auf der ersten Münze der Gruppe „Münzen“', ziel);
  await pfund.press('Enter');
  await pfund.press('Enter');
  await weg.first().focus();
  await weg.first().press('Enter');
  await page.waitForTimeout(300);
  await weg.first().waitFor();
  pruefe('Preise: nach dem Wegnehmen einer von zwei Münzen liegt der Fokus auf der Münze, die auf dem Tablett bleibt', (await fokusZeichen()).endsWith('wieder wegnehmen'), await fokusZeichen());
  const leeren = page.getByRole('button', { name: 'Leeren' });
  await leeren.focus();
  await leeren.press('Enter');
  await page.waitForTimeout(300);
  await fokusGenau('Preise: nach „Leeren“ liegt der Fokus auf der ersten Münze der Gruppe „Münzen“', ziel);
  pruefe('Preise: das Tablett ist nach „Leeren“ leer', await page.getByText('Auf dem Tablett: 0p').isVisible());
  await pfund.click({ button: 'right' });
  pruefe('Preise: ein Rechtsklick legt keine Münze', await page.getByText('Auf dem Tablett: 0p').isVisible());
  await pfund.click();
  await page.getByRole('button', { name: 'Prüfen' }).click();
  const hinweisText = page.getByText(/Noch nicht genug|Das ist zu viel/);
  const hinweisDa = await hinweisText.isVisible();
  if (hinweisDa) {
    await rueckmeldungLive(pruefe, 'Preise: „Noch nicht genug / zu viel“ steht in einer Live-Region', page);
    await page.getByRole('button', { name: 'Leeren' }).click();
    pruefe('Preise: „Leeren“ löscht auch den Hinweis „zu viel / nicht genug“', !(await hinweisText.isVisible()));
  }
  let richtig = !hinweisDa && (await page.getByText(/^Richtig! 🎉/).isVisible());
  for (let i = 0; i < 11 && !richtig; i += 1) {
    await pfund.click();
    await page.getByRole('button', { name: 'Prüfen' }).click();
    richtig = await page.getByText(/^Richtig! 🎉/).isVisible();
  }
  pruefe('Preise: mit Pfund-Münzen ist der Betrag zu legen, die Zahl erscheint erst nach „Prüfen“', richtig);
  await rueckmeldungLive(pruefe, 'Preise: „Richtig“ (Münzen legen) steht in einer Live-Region', page);
  await englischMitLang(pruefe, 'Preise: Rückmeldung „Richtig“ – die englische Betragsansage steht in lang="en"', page, 1);
  pruefe('Preise: erst nach „Richtig“ geht es weiter', await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).isEnabled());
  await zurueck();

  if (wischeSeite) {
    // A real page swipe on an empty area still goes to the neighbouring exercise.
    await oeffne('Zahlen und Preise · Rechnen');
    const hier = () => page.evaluate(() => /Rechnen\s*›\s*Zahlen und Preise/.test(document.body.innerText));
    const sicht = await hier();
    await wischeSeite({ x: 150, y: 1100 }, { x: 700, y: 1110 });
    pruefe('Preise: ein echtes Wischen auf freier Fläche wechselt die Seite', sicht && !(await hier()));
    await zurueck();

    // Pinch-zoomed page (visualViewport.scale 2.5): the same drag pans the page, it does not switch the exercise.
    await oeffne('Zahlen und Preise · Rechnen');
    const skala = (w) => page.evaluate((v) => Object.defineProperty(window.visualViewport, 'scale', { value: v, configurable: true }), w);
    await skala(2.5);
    await wischeSeite({ x: 150, y: 1100 }, { x: 700, y: 1110 });
    pruefe('Preise: auf herangezoomter Seite (Skala 2,5) wechselt ein Wischen die Seite nicht', await hier());
    await skala(1);
    // Zoomed only after the drag began (pinch slip): the lift must not count as a swipe either.
    await wischeSeite({ x: 150, y: 1100 }, { x: 700, y: 1110 }, () => skala(2.5));
    pruefe('Preise: wird erst während des Wischens herangezoomt (Skala 2,5 vor dem Loslassen), wechselt es die Seite nicht', await hier());
    await skala(1);
    // Zoomed when the touch starts, back at scale 1 before the lift: only the touchstart guard stops this swipe.
    await skala(2.5);
    await wischeSeite({ x: 150, y: 1100 }, { x: 700, y: 1110 }, () => skala(1));
    pruefe('Preise: beginnt das Wischen auf herangezoomter Seite (Skala 2,5), wechselt es die Seite auch bei Skala 1 beim Loslassen nicht', await hier());
    await skala(1);
    await wischeSeite({ x: 150, y: 1100 }, { x: 700, y: 1110 });
    pruefe('Preise: bei Skala 1 wechselt dasselbe Wischen die Seite', !(await hier()));
    await zurueck();
  }

  // On the first amount the „Level“ button asks once the child did something there: coins on the tray (Level 4) or a
  // number chosen (Level 5) would be lost by a reset without the question.
  const neuFrage = page.getByRole('group', { name: 'Neu anfangen?' });
  await oeffne('Zahlen und Preise · Rechnen');
  await levelKnopf('Level 1').catch(() => undefined);
  await level(4);
  await los();
  await page.getByRole('group', { name: 'Münzen' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Level 4 – neu anfangen' }).click();
  pruefe('Preise Level 4: Münze auf dem Tablett im ersten Betrag, „Level 4“ fragt „Neu anfangen?“', await neuFrage.isVisible());
  await neuFrage.getByRole('button', { name: 'Nein, weiter' }).click();
  pruefe('Preise Level 4: „Nein, weiter“ lässt die Münze auf dem Tablett',
    (await neuFrage.count()) === 0 && (await page.getByRole('group', { name: 'Tablett' }).getByRole('button').count()) === 1);
  {
    // A press next to the open question held longer than the step guard (350 ms): the click comes at the lift, after
    // the guard. It emptied the tray; it only closes the question now. The next tap on „Leeren“ works (nothing stale).
    const tablett = () => page.getByRole('group', { name: 'Tablett' }).getByRole('button').count();
    await page.getByRole('button', { name: 'Level 4 – neu anfangen' }).click();
    const leeren = await page.getByRole('button', { name: 'Leeren' }).boundingBox();
    const offen = (await neuFrage.count()) === 1;
    await page.mouse.move(leeren.x + leeren.width / 2, leeren.y + leeren.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.up();
    await page.waitForTimeout(300);
    pruefe('Preise Level 4: ein langer Druck (500 ms) neben „Neu anfangen?“ auf „Leeren“ schließt nur die Frage',
      offen && (await neuFrage.count()) === 0 && (await tablett()) === 1, `offen: ${offen}, Tablett: ${await tablett()}`);
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Leeren' }).click();
    pruefe('Preise Level 4: danach leert ein Tipp auf „Leeren“ das Tablett', (await tablett()) === 0);
  }
  await zurueck();

  await oeffne('Zahlen und Preise · Rechnen');
  await levelKnopf('Level 1').catch(() => undefined);
  await level(5);
  await los();
  const wahl = page.getByRole('group', { name: 'Zahlen zur Wahl' }).getByRole('button');
  pruefe('Preise Level 5: drei Zahlen zur Wahl', (await wahl.count()) === 3);
  let gefunden = false;
  for (let i = 0; i < 3 && !gefunden; i += 1) {
    await wahl.nth(i).click();
    gefunden = await page.getByText(/^Richtig! 🎉/).isVisible();
  }
  pruefe('Preise Level 5: die richtige Zahl wird erkannt', gefunden);
  await page.getByRole('button', { name: 'Level 5 – neu anfangen' }).click();
  pruefe('Preise Level 5: nach der Wahl im ersten Betrag fragt „Level 5“ „Neu anfangen?“', await neuFrage.isVisible());
  await neuFrage.getByRole('button', { name: 'Nein, weiter' }).click();
  {
    // On the second amount the question lies over the number choices. „Nein, weiter“ closed it with the first tap of a
    // double tap and the second chose the number under the finger; a tap next to it closed it and chose the number tapped.
    // Both taps only close it now. Touchscreen taps on purpose (not paced by klickTakt).
    await page.getByRole('button', { name: /^Weiter: .* ▶$/ }).click();
    const gewaehlt = () => page.evaluate(() => [...document.querySelectorAll('[aria-label="Zahlen zur Wahl"] button')]
      .filter((e) => e.disabled || e.getAttribute('aria-pressed') === 'true').length + (/Richtig!|Nicht ganz/.test(document.body.innerText) ? 1 : 0));
    const mitte = async (ort) => {
      const b = await ort.boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    await page.getByRole('button', { name: 'Level 5 – neu anfangen' }).click();
    // A spot of „Nein, weiter“ with a number choice under it (where they overlap depends on the engine's layout).
    const nein = await page.evaluate(() => {
      const knopf = [...document.querySelectorAll('[role=group][aria-label="Neu anfangen?"] button')].find((e) => e.textContent === 'Nein, weiter');
      const k = knopf.getBoundingClientRect();
      for (const z of document.querySelectorAll('[aria-label="Zahlen zur Wahl"] button')) {
        const r = z.getBoundingClientRect();
        const l = Math.max(k.left, r.left), o = Math.max(k.top, r.top), re = Math.min(k.right, r.right), u = Math.min(k.bottom, r.bottom);
        if (re - l > 8 && u - o > 8) return { x: (l + re) / 2, y: (o + u) / 2 };
      }
      return { x: k.left + k.width / 2, y: k.top + k.height / 2, keine: true };
    });
    const darunter = !nein.keine;
    await page.touchscreen.tap(nein.x, nein.y);
    await page.waitForTimeout(120);
    await page.touchscreen.tap(nein.x, nein.y);
    await page.waitForTimeout(400);
    pruefe('Preise Level 5: Doppeltipp auf „Nein, weiter“ über den Zahlen schließt die Frage und wählt keine Zahl',
      darunter && (await neuFrage.count()) === 0 && (await gewaehlt()) === 0, `Zahl darunter: ${darunter} ${JSON.stringify(nein)}, gewählt: ${await gewaehlt()}`);
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Level 5 – neu anfangen' }).click();
    const kante = await neuFrage.boundingBox();
    const wahlen = await Promise.all([0, 1, 2].map((i) => mitte(wahl.nth(i))));
    const daneben = wahlen.find((m) => m.x > kante.x + kante.width || m.y > kante.y + kante.height);
    if (daneben) {
      await page.touchscreen.tap(daneben.x, daneben.y);
      await page.waitForTimeout(400);
    }
    pruefe('Preise Level 5: ein Tipp neben „Neu anfangen?“ auf eine Zahl schließt die Frage und wählt die Zahl nicht',
      !!daneben && (await neuFrage.count()) === 0 && (await gewaehlt()) === 0, `Zahl neben der Frage: ${!!daneben}, gewählt: ${await gewaehlt()}`);
  }
  await zurueck();

  await oeffne('Zahlen und Preise · Rechnen');
  await levelKnopf('Level 5').catch(() => undefined);
  await level(6);
  await los();
  pruefe('Preise Level 6: Preisschild zum Sagen, „Weiter“ gleich frei',
    (await page.getByRole('img', { name: /^Preisschild: / }).isVisible()) && (await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).isEnabled()));
  await doppeltipp('Doppeltipp auf „Weiter“ (Zahlen und Preise): genau ein Schritt, der Zähler wächst um 1');
  for (let i = 0; i < 40 && !(await page.getByText('Geschafft! 🎉').isVisible()); i += 1) {
    await page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }).click();
  }
  await fokusAuf('Preise: Ende – Fokus liegt auf der Überschrift', 'H2');
  await page.getByRole('button', { name: /^Neue Beträge ▶$/ }).click();
  await fokusAuf('Preise: nach „Neue Beträge“ liegt der Fokus nicht auf der Seite', 'BUTTON');
  await zurueck();

  // Wörter in drei Schritten: see and hear, find the picture, say it — nothing has to be read.
  await oeffne('Wörter in drei Schritten · Vokabeln');
  await level(1);
  await los();
  pruefe('Drei Schritte: Schritt 1 „Das ist …“ mit Bild, ohne Wort', (await page.getByRole('heading', { name: '1 · Das ist …' }).isVisible())
    && (await page.getByText('Wort zeigen').isVisible()));
  tonPruefen('Drei Schritte: Wort anhören', await anhoeren('🔊 Anhören', 0));
  await mindestens44('Drei Schritte: „Wort zeigen“ ist mindestens 44 px hoch', page.getByRole('button', { name: 'Wort zeigen' }));
  await page.getByRole('button', { name: 'Wort zeigen' }).click();
  pruefe('Drei Schritte: „Wort zeigen“ zeigt das Wort', await page.getByRole('button', { name: 'Wort verbergen' }).isVisible());
  await englischMitLang(pruefe, 'Drei Schritte: das gezeigte englische Wort steht in lang="en"', page);
  pruefe('Drei Schritte: „Wort verbergen“ meldet seinen Zustand nur im Namen, nicht auch als „gedrückt“', (await page.getByRole('button', { name: 'Wort verbergen' }).getAttribute('aria-pressed')) === null);
  pruefe('Drei Schritte: kein Knopf meldet seinen Zustand doppelt (Name und „gedrückt“)', (await zustandDoppelt(page)).length === 0, (await zustandDoppelt(page)).join(', '));
  const weiter = () => page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ });
  await page.getByRole('button', { name: 'Wort verbergen' }).click(); // the layout of step 1 as at the start, like step 2's
  await doppeltipp('Doppeltipp auf „Weiter“ (Wörter in drei Schritten): genau ein Schritt, der Zähler wächst um 1');
  for (let i = 0; i < 2; i += 1) await weiter().click();
  pruefe('Drei Schritte: Schritt 2 „Zeig mir …“, erst nach dem richtigen Bild geht es weiter',
    (await page.getByRole('heading', { name: '2 · Zeig mir …' }).isVisible()) && (await weiter().count()) === 0);
  pruefe('Drei Schritte: Fokus liegt nach dem Schrittwechsel auf der Überschrift',
    await page.evaluate(() => document.activeElement?.tagName === 'H2'));
  for (let i = 0; i < 3; i += 1) {
    const bilder = page.getByRole('group', { name: 'Bilder zur Wahl' }).getByRole('button', { name: /^Bild \d$/ });
    for (let k = 0; k < 3 && !(await page.getByText(/^Richtig! 🎉/).isVisible()); k += 1) await bilder.first().click(); // a wrong picture is renamed and drops out
    pruefe(`Drei Schritte: richtiges Bild ${i + 1} erkannt`, await page.getByText(/^Richtig! 🎉/).isVisible());
    await englischMitLang(pruefe, `Drei Schritte: Rückmeldung zu Bild ${i + 1} – englisches Wort in lang="en"`, page);
    await weiter().click();
  }
  pruefe('Drei Schritte: Schritt 3 „Was ist das?“ mit Vergleichs-Ton', (await page.getByRole('heading', { name: '3 · Was ist das?' }).isVisible())
    && (await page.getByRole('button', { name: '🔊 Zum Vergleich anhören' }).isVisible()));
  for (let i = 0; i < 3; i += 1) await weiter().click();
  pruefe('Drei Schritte: nach neun Schritten Geschafft', await page.getByText('Geschafft! 🎉').isVisible());
  await fokusAuf('Drei Schritte: Ende – Fokus liegt auf der Überschrift', 'H2');
  await zurueck();

  await oeffne('Erklären · Sprechen');
  await level(1);
  await los();
  pruefe('Erklären Level 1: ganze Sätze', await page.getByText('So kannst du es erklären').isVisible());
  // Each row is a group named for what it is: the word, then the sentences numbered among themselves.
  pruefe('Erklären Level 1: Zeilen heißen „Das Wort“, „Satz 1“, „Satz 2“…', await page.getByRole('group').evaluateAll((g) => {
    const namen = g.map((x) => x.getAttribute('aria-label')).filter((n) => n === 'Das Wort' || /^Satz \d+$/.test(n ?? ''));
    return namen.length > 2 && namen.every((n, i) => n === (i === 0 ? 'Das Wort' : `Satz ${i}`));
  }));
  {
    // iPad across: the hint of a failed clip stands below the long card (regression: out of sight, the child saw nothing).
    await page.setViewportSize({ width: 1180, height: 746 });
    await page.evaluate(() => {
      window.__playOrig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('blockiert', 'NotSupportedError'));
    });
    const oben = () => page.locator('[data-seitenscroll]').evaluate((e) => (e.scrollTop = 0));
    const hinweis = page.getByText('Vorlesen hat nicht geklappt', { exact: false });
    const da = [];
    for (let i = 0; i < 2; i += 1) {
      await oben();
      await page.getByRole('button', { name: /^🔊/ }).first().click();
      da.push(await kommtInsBild(hinweis));
    }
    await page.evaluate(() => { HTMLMediaElement.prototype.play = window.__playOrig; });
    pruefe('Erklären Level 1 (quer): der Hinweis „nicht geklappt“ kommt ins Bild, auch beim zweiten Mal', da.every(Boolean), `im Bild ${da}`);
    await oben();
    await page.setViewportSize({ width: 820, height: 1180 });
  }
  pruefe('Erklären: Jetzt erklärt', (await page.getByRole('status').filter({ hasText: 'erklärt' }).count()) > 0);
  await levelKnopf('Level 1');
  await level(6);
  await los();
  pruefe('Erklären Level 6: alle Wörter rot verboten', await page.getByText('Verboten – diese Wörter nicht sagen!').isVisible()
    && (await page.getByText('Hilfswörter').count()) === 0);
  await zurueck();
  await oeffne('Erklären · Sprechen');
  pruefe('Level bleibt gemerkt', (await page.getByRole('button', { name: /^Level 6:/ }).getAttribute('aria-pressed')) === 'true');
  await zurueck();

  for (const [stueck, zeichen] of [['Plus · Rechnen', '+'], ['Minus · Rechnen', '−'], ['Mal · Rechnen', '·'], ['Geteilt · Rechnen', ':']]) {
    await oeffne(stueck);
    await los();
    const unten = await page.locator('span[lang="de"]').allTextContents();
    pruefe(`${stueck.split(' ')[0]}: Rechnung mit „${zeichen}“, Ergebnis verdeckt`, unten.includes(zeichen) && (await page.getByLabel(/verdeckt/).count()) === 1);
    await verdeckteBenannt(pruefe, `${stueck.split(' ')[0]}: der Name des verdeckten Ergebnisses verrät die Zahl nicht`, page, 1);
    tonPruefen(`${stueck.split(' ')[0]}: Frage anhören`, await anhoeren());
    await page.getByRole('button', { name: 'Aufdecken', exact: true }).click();
    pruefe(`${stueck.split(' ')[0]}: aufgedeckt`, (await page.getByLabel(/verdeckt/).count()) === 0);
    await zurueck();
  }
  await oeffne('Plus · Rechnen');
  await level(7);
  await los();
  const zahlen = (await page.locator('span[lang="de"]').allTextContents()).filter((t) => /^\d+$/.test(t)).map(Number);
  pruefe('Plus Level 7: Zahlen über 10', zahlen.some((z) => z > 10), zahlen.join(' '));
  tonPruefen('Plus Level 7: Frage anhören', await anhoeren());
  await zurueck();

  await oeffne('Basiswortschatz · Vokabeln');
  await level(1);
  await los();
  tonPruefen('Basis: Anhören trotz verdecktem Deutsch', await anhoeren());
  pruefe('Basis: „Deutsch?“ ist ein eigener Knopf von mindestens 44 px Höhe',
    await page.getByRole('button', { name: /^Deutsch\? zu .* aufdecken/ }).evaluate((e) => e.tagName === 'BUTTON' && !e.parentElement?.closest('button') && e.getBoundingClientRect().height >= 43.5));
  await page.getByRole('button', { name: /^Deutsch\? zu .* aufdecken/ }).click();
  pruefe('Basis: Deutsch aufgedeckt', (await page.getByRole('button', { name: /^Deutsch\? zu .* aufdecken/ }).count()) === 0);
  pruefe('Basis: nach „Deutsch?“ liegt der Fokus auf einem Wortknopf, nicht auf der Seite',
    await page.evaluate(() => document.activeElement?.tagName === 'BUTTON' && !!document.activeElement.closest('[lang="en"]')));
  await levelKnopf('Level 1');
  await level(3);
  await los();
  pruefe('Basis Level 3: Englisch verdeckt, noch nichts zu hören', (await page.getByLabel(/verdeckt/).count()) === 1
    && (await page.getByRole('button', { name: '🔊 Anhören' }).count()) === 0);
  await verdeckteBenannt(pruefe, 'Basis Level 3: das verdeckte Wort trägt sein deutsches Wort im Namen', page, 1);
  await page.getByRole('button', { name: 'Aufdecken', exact: true }).click();
  tonPruefen('Basis Level 3: aufgedeckt und anhören', await anhoeren());
  await zurueck();

  await oeffne('Unregelmäßige · Vokabeln');
  await level(2);
  await los();
  pruefe('Verben: eine Form sichtbar', (await page.getByLabel(/verdeckt/).count()) === 2);
  await verdeckteBenannt(pruefe, 'Verben: die verdeckten Formen tragen ihr deutsches Wort im Namen', page, 2);
  tonPruefen('Verben: alle drei anhören', await anhoeren('🔊 Alle drei anhören'));
  await zurueck();
  // Full-page changes by keyboard: the whole page tree is swapped, the focus must still land on a real element.
  const seitenwechsel = async (titel, knopf) => {
    await page.waitForTimeout(450); // „Zurück“ asks the step guard: a press within 350 ms of the last page change is ignored on purpose
    await knopf.focus();
    const alt = await knopf.elementHandle();
    await knopf.press('Enter');
    // Until the old page is gone and the focus lies on an element (not a fixed time: a loaded machine opened a page later);
    // a focus left on the page fails below after 5 s.
    const gewechselt = await page.waitForFunction((e) => !e.isConnected && document.activeElement && !['BODY', 'HTML'].includes(document.activeElement.tagName), alt, { timeout: 5000 }).then(() => true, () => false);
    const aktiv = await page.evaluate(() => `${document.activeElement?.tagName}|${(document.activeElement?.textContent ?? '').slice(0, 30)}`);
    pruefe(titel, gewechselt && !aktiv.startsWith('BODY|') && !aktiv.startsWith('HTML|'), `Fokus: ${aktiv}`);
  };
  await seitenwechsel('Seitenwechsel: Rad → „Per QR aufnehmen“ (Tastatur) lässt den Fokus nicht auf der Seite', rad());
  await seitenwechsel('Seitenwechsel: „⚑ Gemeldete Aussprachen“ (Tastatur) lässt den Fokus nicht auf der Seite',
    page.getByRole('button', { name: '⚑ Gemeldete Aussprachen' }));
  await seitenwechsel('Seitenwechsel: Meldungen → zurück (Tastatur) lässt den Fokus nicht auf der Seite',
    page.getByRole('button', { name: /Zurück/ }).last());
  await seitenwechsel('Seitenwechsel: Netzseite → zurück zum Rad (Tastatur) lässt den Fokus nicht auf der Seite',
    page.getByRole('button', { name: /Zurück/ }).last());
  await seitenwechsel('Seitenwechsel: Rad → Übung öffnen (Tastatur) lässt den Fokus nicht auf der Seite',
    page.getByRole('button', { name: 'Geschichten · Lesen' }));
  await zurueck();
  // The reports on „Gemeldete Aussprachen“, as one text to copy.
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await bedienbar(pruefe, 'Gerät aufnehmen (Auswahl): Knöpfe mindestens 44 px hoch', page);
  await page.getByRole('button', { name: '⚑ Gemeldete Aussprachen' }).click();
  await bedienbar(pruefe, 'Gemeldete Aussprachen: Knöpfe mindestens 44 px hoch, Textfeld mindestens 16 px', page);
  const kopie = await page.locator('#meldungen-text').inputValue();
  pruefe('Gemeldete Aussprachen: Liste und Text zum Kopieren', kopie.startsWith('Gemeldete Aussprachen – englisch (1)\n„')
    && kopie.includes('Geschichten · Level 1 · dieses Gerät'), kopie);
  await zurueck();
  await zurueck();

  // Focus after a pressed button vanished or was disabled (keyboard / screen reader): never on the page (body).
  // One app-wide rescue (ui/fokusRettung.ts) covers every case below; each is pressed with Enter on the focused button.
  const tippe = async (knopf) => {
    await knopf.focus();
    await knopf.press('Enter');
    await page.waitForTimeout(400); // the rounds ignore a second step change within 350 ms (double tap)
  };
  const fokusNichtBody = async (titel) => {
    const aktiv = await page.evaluate(() => `${document.activeElement?.tagName}|${(document.activeElement?.textContent ?? '').slice(0, 30)}`);
    pruefe(titel, !aktiv.startsWith('BODY|') && !aktiv.startsWith('HTML|'), `Fokus: ${aktiv}`);
  };
  const losTaste = () => tippe(page.getByRole('button', { name: 'Los ▶' }));
  await oeffne('Geschichten · Lesen');
  await level(1);
  await losTaste();
  await fokusNichtBody('Fokus: Runde „Los ▶“ (Geschichten)');
  await fokusGenau('Fokus: „Los ▶“ (Geschichten) – der Knopf ist weg, der Fokus liegt auf der Runde, nicht auf „Level 1“', 'DIV|Geschichten');
  await tippe(page.getByRole('button', { name: /^Weiter/ }));
  await page.getByRole('button', { name: /Anhören/ }).first().click();
  await page.waitForTimeout(1500);
  const falschKnopf = page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ });
  if ((await falschKnopf.count()) > 0) {
    await tippe(falschKnopf.first());
    const nachFalsch = await fokusZeichen();
    pruefe('Fokus: „Klingt falsch?“ ab Schritt 2 – der Fokus liegt auf „Weiter“, nicht auf „◀ Zurück“', /^BUTTON\|(Weiter: .* ▶|Fertig ✓)$/.test(nachFalsch), `Fokus: ${nachFalsch}`);
  } else pruefe('Fokus: „Klingt falsch?“ ab Schritt 2 da', false);
  await tippe(page.getByRole('button', { name: /^◀ Zurück/ }));
  await fokusNichtBody('Fokus: „◀ Zurück“ zum ersten Schritt (Knopf gesperrt)');
  await zurueck();

  await oeffne('Gefühle · Sprechen');
  await level(1);
  await losTaste();
  await fokusNichtBody('Fokus: „Los ▶“ (Gefühle)');
  await fokusGenau('Fokus: „Los ▶“ (Gefühle) – der Fokus liegt auf der Runde, nicht auf „Level 1“', 'DIV|Gefühle');
  await tippe(page.getByRole('button', { name: 'Aufdecken', exact: true }));
  await fokusNichtBody('Fokus: „Aufdecken“ (alles) verschwindet');
  const nachAufdecken = await fokusZeichen();
  pruefe('Fokus: „Aufdecken“ (alles) – der Fokus liegt auf „Weiter“ der Karte, nicht auf „Level 1“', /^BUTTON\|(Weiter: .* ▶|Fertig ✓)$/.test(nachAufdecken), `Fokus: ${nachAufdecken}`);
  // From the second step on „◀ Zurück“ sits before „Weiter“ in the bottom bar: it must never take the focus.
  await tippe(page.getByRole('button', { name: /^Weiter/ }));
  await tippe(page.getByRole('button', { name: 'Aufdecken', exact: true }));
  const nachAufdecken1 = await fokusZeichen();
  pruefe('Fokus: „Aufdecken“ ab Schritt 2 – der Fokus liegt auf „Weiter“, nicht auf „◀ Zurück“', /^BUTTON\|(Weiter: .* ▶|Fertig ✓)$/.test(nachAufdecken1), `Fokus: ${nachAufdecken1}`);
  await zurueck();

  await oeffne('Gespräche · Sprechen');
  await losTaste();
  await fokusNichtBody('Fokus: „Los ▶“ (Gespräche)');
  await fokusGenau('Fokus: „Los ▶“ (Gespräche) – der Fokus liegt auf der Runde, nicht auf „Level 1“', 'DIV|Gespräche');
  // „Weiter: X ▶“ turns into the disabled „Erst wählen“ on a choice step: the focus must not fall back onto „◀ Zurück“.
  await page.getByRole('button', { name: /^A sagen$/ }).first().click();
  await tippe(page.getByRole('button', { name: /^Weiter: .* ▶$/ }));
  const nachWeiter = await page.evaluate(() => `${document.activeElement?.tagName}|${(document.activeElement?.textContent ?? '').slice(0, 30)}`);
  pruefe('Fokus: „Weiter“ → „Erst wählen“ schickt den Fokus nicht auf „◀ Zurück“', nachWeiter !== 'BUTTON|◀ Zurück' && !nachWeiter.startsWith('BODY|'), `Fokus: ${nachWeiter}`);
  await fokusGenau('Fokus: „Weiter“ → „Erst wählen“ – der Fokus liegt auf der Runde (kein Knopf davor, keiner danach)', 'DIV|Gespräche');
  // A story's step list only holds the steps so far: the hidden heading must not claim „von N“ (it would announce every line as the last card).
  const geschichteUe = await ueberschriften(page);
  pruefe('Gespräche, Schritt 2: die versteckte Überschrift der Ebene 2 sagt „Zeile 2“, nicht „Karte 2 von 2“',
    geschichteUe.stufen.some((x, i) => x === 2 && geschichteUe.texte[i] === 'Zeile 2') && !geschichteUe.texte.some((t) => /^Karte \d+ von \d+$/.test(t)),
    geschichteUe.texte.join(' | '));
  const textZeigen = page.getByRole('button', { name: 'Text zeigen', exact: true });
  for (let i = 0; i < 5 && (await textZeigen.count()) === 0; i += 1) await tippe(page.getByRole('button', { name: /^Weiter/ }));
  if ((await textZeigen.count()) > 0) {
    await tippe(textZeigen.first());
    await fokusNichtBody('Fokus: „Text zeigen“ wird durch den Satz ersetzt');
    const aktivT = await page.evaluate(() => document.activeElement?.tagName);
    pruefe('Fokus: nach „Text zeigen“ liegt der Fokus auf einem Knopf der Karte, nicht auf der ganzen Runde', aktivT === 'BUTTON', `Fokus: ${aktivT}`);
  } else pruefe('Fokus: „Text zeigen“ gefunden', false);
  await tippe(page.getByRole('button', { name: '🔊 Anhören' }).first());
  await page.waitForTimeout(1500);
  const falsch = page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ });
  if ((await falsch.count()) > 0) {
    await tippe(falsch.first());
    await fokusNichtBody('Fokus: „Klingt falsch?“ wird zu „Gemeldet ✓“');
  } else pruefe('Fokus: „Klingt falsch?“ nach dem Anhören da', false);
  await zurueck();

  await oeffne('Zahlen und Preise · Rechnen');
  await level(1);
  await losTaste();
  await fokusNichtBody('Fokus: „Los ▶“ (Preise)');
  await fokusGenau('Fokus: „Los ▶“ (Preise) – der Fokus liegt auf der Runde', 'DIV|Zahlen und Preise');
  await tippe(page.getByRole('button', { name: '1 Pfund Münze' }));
  await tippe(page.getByRole('button', { name: /wieder wegnehmen$/ }).first());
  await fokusNichtBody('Fokus: eine Münze vom Tablett genommen (Knopf weg)');
  await tippe(page.getByRole('button', { name: '1 Pfund Münze' }));
  await tippe(page.getByRole('button', { name: 'Leeren' }));
  await fokusNichtBody('Fokus: „Leeren“ (danach gesperrt)');
  await zurueck();

  // After a clip was played the „⚑ Klingt falsch?“ button exists: the rescue must never hand it the focus (Enter would report).
  const nichtAufMelden = (titel) => fokusZeichen().then((z) => pruefe(titel, !z.includes('Klingt falsch? Aussprache von') && !z.startsWith('BODY|'), `Fokus: ${z}`));
  await oeffne('Zeitformen · Lesen');
  await level(3);
  await losTaste();
  await page.getByRole('button', { name: /Anhören/ }).first().click();
  await page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ }).waitFor({ timeout: 8000 });
  await tippe(page.getByRole('button', { name: 'Aufdecken', exact: true }));
  await nichtAufMelden('Fokus: „Aufdecken“ nach „Anhören“ – der Fokus liegt nie auf „Klingt falsch?“ (Zeitformen)');
  await zurueck();
  await oeffne('Zahlen und Preise · Rechnen');
  await level(4);
  await losTaste();
  await page.getByRole('button', { name: /Betrag anhören/ }).click();
  await page.getByRole('button', { name: /Klingt falsch\? Aussprache von/ }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: /Münze$/ }).first().click();
  await page.getByRole('button', { name: /Münze$/ }).first().click();
  await tippe(page.getByRole('button', { name: 'Leeren' }));
  await nichtAufMelden('Fokus: „Leeren“ nach „Betrag anhören“ – der Fokus liegt nie auf „Klingt falsch?“ (Preise)');
  await zurueck();

  // Schreiben: never on an ending or backwards control (the next Enter would end the story or step back).
  await oeffne('Schreiben · Lesen');
  await losTaste();
  for (const text of ['It is a dog.', 'It is a cat.']) {
    await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill(text);
    await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  }
  await tippe(page.getByRole('button', { name: /^Level 1/ }));
  await fokusGenau('Fokus: Schreiben „Level 1“ → Startseite – der Fokus liegt auf der Runde, nicht auf „Namen ändern“', 'DIV|Schreiben');
  await tippe(page.getByRole('button', { name: 'Weiterschreiben ▶' }));
  while ((await page.getByRole('button', { name: /Letzten Teil/ }).count()) > 0) {
    await tippe(page.getByRole('button', { name: /Letzten Teil/ }));
    if ((await page.getByRole('button', { name: /Letzten Teil/ }).count()) > 0) await fokusNichtBody('Fokus: Schreiben „Letzten Teil zurücknehmen“ (weitere Teile)');
  }
  const nachUndo = await fokusZeichen();
  pruefe('Fokus: Schreiben letzter Teil zurückgenommen – der Fokus liegt nicht auf „Geschichte beenden“ und nicht auf der Seite',
    !/Geschichte beenden|Namen ändern|^BODY/.test(nachUndo), `Fokus: ${nachUndo}`);
  await zurueck();

  // A WRONG choice is disabled; the focus moves on to another still enabled number of the group, not to the whole
  // round. A round can start with the right number first (1 in 3), so open new rounds until a wrong one was pressed:
  // with 6 tries all six started right in about 1 run of 730 (seen on CI); with 20 it is about 1 in 3.5 billion.
  // Every try ends on the wheel, so a failed search does not step back once more from there (that aborted the run).
  let falscheGedrueckt = 0;
  for (let versuch = 0; versuch < 20 && falscheGedrueckt === 0; versuch += 1) {
    await oeffne('Zahlen und Preise · Rechnen');
    await levelKnopf('Level 1').catch(() => undefined);
    await level(5);
    await losTaste();
    const zahlWahl = page.getByRole('group', { name: 'Zahlen zur Wahl' }).getByRole('button');
    for (let i = 0; i < 3 && !(await page.getByText(/^Richtig! 🎉/).isVisible()); i += 1) {
      await tippe(zahlWahl.nth(i));
      if (await page.getByText(/^Richtig! 🎉/).isVisible()) break;
      falscheGedrueckt += 1;
      // The strike-through is only seen; a screen reader must hear that this amount was ruled out (as „Bild N, falsch“).
      const nameZ = await zahlWahl.nth(i).evaluate((b) => `${b.getAttribute('aria-label')}|${b.textContent}`);
      pruefe(`Zahlen und Preise: falsche Zahl ${i + 1} heißt „<Betrag>, falsch“`, /^(.+), falsch\|\1$/.test(nameZ), nameZ);
      const aktivZ = await page.evaluate(() => {
        const a = document.activeElement;
        return a instanceof HTMLButtonElement && !a.disabled && !!a.closest('[role="group"][aria-label="Zahlen zur Wahl"]') ? 'in der Gruppe' : `${a?.tagName}`;
      });
      pruefe(`Fokus: falsche Zahl ${i + 1} gewählt – der Fokus liegt auf einer anderen wählbaren Zahl`, aktivZ === 'in der Gruppe', `Fokus: ${aktivZ}`);
    }
    await zurueck();
  }
  pruefe('Fokus: mindestens eine falsche Zahl wurde gedrückt', falscheGedrueckt > 0);

  // A choice group (numbers, pictures), pressed with Enter: the LAST choice first, then the first enabled one until the
  // right one is hit. After a wrong choice the focus takes the next enabled choice after it, else the nearest one before
  // it (also when the wrong one was the last of the group); after the right one it takes the newly enabled „Weiter“.
  // Rounds are repeated until the last choice was wrong at least once (the right one is not known beforehand).
  const wahlGruppe = async (titel, gruppe, neueRunde) => {
    let letzteFalsch = false;
    let richtigGesehen = false;
    for (let versuch = 0; versuch < 10 && !(letzteFalsch && richtigGesehen); versuch += 1) {
      await neueRunde();
      const wahl = page.getByRole('group', { name: gruppe }).getByRole('button');
      for (let runde = 0; runde < 6; runde += 1) {
        const frei = await wahl.evaluateAll((l) => l.map((e) => !e.disabled));
        const k = runde === 0 ? frei.length - 1 : frei.indexOf(true);
        if (k < 0) break;
        await tippe(wahl.nth(k));
        if (await page.getByText(/^Richtig! 🎉/).isVisible()) {
          const z = await fokusZeichen();
          pruefe(`${titel}: richtige Wahl ${k + 1} – der Fokus liegt auf „Weiter“`, /^BUTTON\|(Weiter: .* ▶|Fertig ✓)$/.test(z), `Fokus: ${z}`);
          await rueckmeldungLive(pruefe, `${titel}: „Richtig“ steht in einer Live-Region`, page);
          await englischMitLang(pruefe, `${titel}: „Richtig“ – englische Wörter in lang="en"`, page);
          richtigGesehen = true;
          break;
        }
        const rest = frei.map((f, i) => f && i !== k);
        const danach = rest.indexOf(true, k + 1);
        const soll = danach >= 0 ? danach : rest.lastIndexOf(true, k);
        const ist = await page.evaluate((g) => {
          const knoepfe = [...document.querySelectorAll(`[role="group"][aria-label="${g}"] button`)];
          return knoepfe.indexOf(document.activeElement);
        }, gruppe);
        pruefe(`${titel}: falsche Wahl ${k + 1} – der Fokus liegt auf Wahl ${soll + 1}`, ist === soll, `Fokus auf Wahl ${ist + 1}`);
        await rueckmeldungLive(pruefe, `${titel}: der Hinweis nach einer falschen Wahl steht in einer Live-Region`, page);
        if (runde === 0) letzteFalsch = true;
      }
      await zurueck();
    }
    pruefe(`${titel}: die letzte Wahl war einmal falsch`, letzteFalsch);
    pruefe(`${titel}: die richtige Wahl wurde einmal gedrückt`, richtigGesehen);
  };
  await wahlGruppe('Fokus Zahlen', 'Zahlen zur Wahl', async () => {
    await oeffne('Zahlen und Preise · Rechnen');
    await levelKnopf('Level 1').catch(() => undefined);
    await level(5);
    await losTaste();
  });
  await wahlGruppe('Fokus Bilder', 'Bilder zur Wahl', async () => {
    await oeffne('Wörter in drei Schritten · Vokabeln');
    await level(1);
    await losTaste();
    for (let i = 0; i < 3; i += 1) await tippe(page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }));
  });

  // „Prüfen“ with Enter: a wrong amount keeps the focus on „Prüfen“; the right one disables it and the focus takes „Weiter“.
  // The task order is random, so a round may start with £1 (right at once): open rounds until both branches ran.
  let betragFalsch = false;
  let betragRichtig = false;
  for (let versuch = 0; versuch < 10 && !(betragFalsch && betragRichtig); versuch += 1) {
    await oeffne('Zahlen und Preise · Rechnen');
    await level(1);
    await losTaste();
    for (let i = 0; i < 11 && !(await page.getByText(/^Richtig! 🎉/).isVisible()); i += 1) {
      await tippe(page.getByRole('button', { name: '1 Pfund Münze' }));
      await tippe(page.getByRole('button', { name: 'Prüfen' }));
      if (await page.getByText(/^Richtig! 🎉/).isVisible()) {
        const z = await fokusZeichen();
        pruefe('Fokus: „Prüfen“ mit dem richtigen Betrag – der Fokus liegt auf „Weiter“', /^BUTTON\|(Weiter: .* ▶|Fertig ✓)$/.test(z), `Fokus: ${z}`);
        betragRichtig = true;
      } else {
        await fokusGenau('Fokus: „Prüfen“ mit falschem Betrag – der Fokus bleibt auf „Prüfen“', 'BUTTON|Prüfen');
        betragFalsch = true;
      }
    }
    await zurueck();
  }
  pruefe('Fokus: „Prüfen“ mit Enter – ein falscher und ein richtiger Betrag wurden beide geprüft', betragFalsch && betragRichtig, `falsch: ${betragFalsch}, richtig: ${betragRichtig}`);

  await oeffne('Wörter in drei Schritten · Vokabeln');
  await level(1);
  await losTaste();
  for (let i = 0; i < 3; i += 1) await tippe(page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }));
  await tippe(page.getByRole('group', { name: 'Bilder zur Wahl' }).getByRole('button', { name: /^Bild \d$/ }).first());
  await fokusNichtBody('Fokus: Bild gewählt (Bildknöpfe gesperrt oder umbenannt)');
  await zurueck();

  await oeffne('Schreiben · Lesen');
  await levelKnopf('Level 1').catch(() => undefined);
  await page.waitForTimeout(450); // „Los ▶“ asks the step guard: within 350 ms of a level choice it is ignored on purpose
  if ((await page.getByRole('button', { name: 'Los ▶' }).count()) > 0) {
    await losTaste();
    await fokusNichtBody('Fokus: „Los ▶“ (Schreiben)');
  }
  await page.getByRole('textbox').fill('Hello there');
  await tippe(page.getByRole('button', { name: /^Fertig ✓/ }));
  await tippe(page.getByRole('button', { name: /Letzten Teil/ }));
  await fokusNichtBody('Fokus: „Letzten Teil zurücknehmen“ (letzter Eintrag)');
  await page.getByRole('textbox').fill('Hello there');
  await tippe(page.getByRole('button', { name: /^Fertig ✓/ }));
  await tippe(page.getByRole('button', { name: /^Level \d/ }));
  await fokusNichtBody('Fokus: „Level N“ mit Einträgen');
  await tippe(page.getByRole('button', { name: /Weiterschreiben/ }));
  await fokusNichtBody('Fokus: „Weiterschreiben ▶“');
  await zurueck();
  // With a story begun the start page takes the focus like every other one: it stayed on „Zurück zu englisch“ (coming
  // from the exercise beside it) or outside the page (from the wheel), and the next Enter left the exercise.
  await oeffne('Schreiben · Lesen');
  await fokusGenau('Fokus: „Schreiben“ mit angefangener Geschichte vom Rad – der Fokus liegt auf „Weiterschreiben ▶“', 'BUTTON|Weiterschreiben ▶');
  await tippe(page.getByRole('button', { name: /^Nebenan: / }).first());
  await tippe(page.getByRole('button', { name: 'Nebenan: Schreiben' }));
  await fokusGenau('Fokus: „Schreiben“ mit angefangener Geschichte von nebenan – der Fokus liegt auf „Weiterschreiben ▶“', 'BUTTON|Weiterschreiben ▶');
  await zurueck();

  pruefe('Übungen: keine Fehler in der Konsole', fehler.length === 0, fehler.join(' | '));
  await browser.close();
}

/**
 * Before the page's own scripts: every RTCPeerConnection the app makes is kept in `window.__verbindungen`, so a
 * check can end one from outside, as iPadOS does with a page it suspends (the app itself is unchanged).
 */
function verbindungenMerken() {
  const Echt = window.RTCPeerConnection;
  if (typeof Echt !== 'function') return;
  const alle = [];
  window.__verbindungen = alle;
  window.RTCPeerConnection = class extends Echt {
    constructor(...args) {
      super(...args);
      alle.push(this);
    }
  };
}

/**
 * Sweep: on every exercise page (names page, start page of a round, first step of the round) no button, link,
 * summary or field is without an accessible name — first and last page of an area included (no empty
 * „Nebenan“ button there).
 */
/** The status line of the frame („Namen werden auf diesem Gerät nicht gespeichert“) shows its whole text on a phone. */
async function statusLesbar(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 384, height: 512 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  // Storage refuses the names: the app then says so in the frame's status line.
  await page.addInitScript(() => {
    const setze = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'englisch-namen') throw new Error('voll');
      return setze.call(this, k, v);
    };
  });
  await page.goto(SEITE);
  const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
  await rad.waitFor({ timeout: 10000 });
  const g = page.getByRole('button', { name: 'Gefühle · Sprechen', exact: true });
  await g.focus();
  await g.press('Enter');
  await rad.waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  await page.getByLabel('Name', { exact: true }).fill('Max');
  await page.getByRole('button', { name: 'Dazu' }).click();
  await page.waitForTimeout(300);
  const st = page.getByRole('status').filter({ hasText: 'nicht gespeichert' });
  pruefe('Status 384x512: „Namen werden auf diesem Gerät nicht gespeichert“ steht da', (await st.count()) === 1);
  const m = await st.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { abgeschnitten: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, links: r.left, rechts: r.right, b: document.documentElement.clientWidth, zeilen: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight)) };
  }).catch(() => undefined);
  pruefe('Status 384x512: der ganze Text ist lesbar (nicht abgeschnitten, im Fenster)',
    !!m && !m.abgeschnitten && m.links >= 0 && m.rechts <= m.b, JSON.stringify(m));
  await browser.close();
}

/** Storage blocked (Safari „Alle Cookies blockieren“): story, level and names live as long as the page. */
async function geschichteOhneSpeicher(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  await page.addInitScript(() => {
    for (const f of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) {
      Storage.prototype[f] = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
    }
  });
  await page.goto(SEITE);
  const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
  await rad.waitFor({ timeout: 10000 });
  const s = page.getByRole('button', { name: 'Schreiben · Lesen', exact: true });
  await s.focus();
  await s.press('Enter');
  await rad.waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  for (const n of ['Mia', 'Tom']) {
    await page.getByLabel('Name', { exact: true }).fill(n);
    await page.getByRole('button', { name: 'Dazu' }).click();
    await page.waitForTimeout(300);
  }
  await page.getByRole('button', { name: /^Los geht/ }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Los ▶' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('textbox', { name: /auf Englisch|weitererzählen/ }).fill('It is sunny.');
  await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Level 1', exact: true }).click();
  await page.waitForTimeout(450);
  const steht = () => page.getByText('Eure Geschichte hat schon 1 Teil.').isVisible();
  const hinweis = () => page.getByText('Die Geschichte wird auf diesem Gerät nicht gespeichert.').isVisible();
  const vorher = (await steht()) && (await hinweis());
  await page.getByRole('group', { name: 'Level wählen' }).getByRole('button', { name: /^Level 2/ }).click();
  await page.waitForTimeout(600);
  pruefe('Schreiben ohne Speicher: ein Level-Tipp behält die Geschichte und den Hinweis „nicht gespeichert“',
    vorher && (await steht()) && (await hinweis()), `vorher ${vorher}`);
  // Leaving the exercise and opening it again: the level chosen stays (regression: back to level 1), and so do the story
  // and the names (no „Wer macht mit?“).
  await page.getByRole('button', { name: /Zurück/ }).last().click();
  await rad.waitFor({ timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  await s.focus();
  await s.press('Enter');
  await rad.waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  const gewaehlt = await page.getByRole('group', { name: 'Level wählen' }).getByRole('button', { name: /^Level 2/ }).getAttribute('aria-pressed').catch(() => null);
  pruefe('Ohne Speicher: nach Verlassen und Wiederöffnen gilt noch Level 2, die Geschichte und die Namen sind noch da',
    gewaehlt === 'true' && (await steht()) && (await page.getByLabel('Name', { exact: true }).count()) === 0, `Level 2 gedrückt: ${gewaehlt}`);
  await browser.close();
}

/** Two tabs of one device (every link the camera app scans opens a new one): neither writes over the other. */
async function zweiTabs(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const tab = async () => {
    const { page } = await seiteMitTon(context);
    await page.goto(NETZ_SEITE);
    await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
    return page;
  };
  const oeffne = async (page, name) => {
    const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
    const s = page.getByRole('button', { name, exact: true });
    await s.focus();
    await s.press('Enter');
    await rad.waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(600);
  };
  const feld = (page) => page.getByRole('textbox', { name: 'Auf Englisch weitererzählen:' });
  const schreibe = async (page, text) => {
    await feld(page).fill(text);
    await page.getByRole('button', { name: /^Fertig ✓/ }).click();
  };
  const dazu = async (page, name) => {
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Dazu' }).click();
  };
  const lies = (page, k) => page.evaluate((s) => JSON.parse(localStorage.getItem(`englisch-${s}`) ?? 'null'), k);
  const zeilen = async (page) => ((await lies(page, 'geschichte'))?.eintraege ?? []).map((e) => e.text).join(' | ');
  const steht = (ort) => ort.waitFor({ timeout: 5000 }).then(() => true, () => false);
  const a = await tab();
  await oeffne(a, 'Schreiben · Lesen');
  await dazu(a, 'Mia');
  await dazu(a, 'Tom');
  await a.getByRole('button', { name: /^Los geht/ }).click();
  await a.waitForTimeout(450); // „Los ▶“ refuses a tap within 350 ms of a page change
  await a.getByRole('button', { name: 'Los ▶' }).click();
  await schreibe(a, 'One from A.');
  await feld(a).fill('Two from A.'); // half-typed while the other tab writes
  const b = await tab();
  await oeffne(b, 'Schreiben · Lesen');
  await b.getByRole('button', { name: 'Weiterschreiben ▶' }).click();
  await schreibe(b, 'Two from B.');
  await schreibe(b, 'Three from B.');
  await a.bringToFront();
  pruefe('Zwei Tabs: die Zeilen des anderen Tabs erscheinen, die angefangene Zeile bleibt',
    (await steht(a.getByText('Three from B.'))) && (await feld(a).inputValue()) === 'Two from A.');
  await a.getByRole('button', { name: /^Fertig ✓/ }).click();
  const zusammen = await zeilen(a);
  pruefe('Zwei Tabs: „Fertig ✓“ behält die Zeilen des anderen Tabs', zusammen === 'One from A. | Two from B. | Three from B. | Two from A.', zusammen);
  // The other tab swaps the children: they and their story do not come back.
  await b.bringToFront();
  await b.getByRole('button', { name: 'Namen ändern' }).click();
  await b.getByRole('button', { name: 'Mia entfernen' }).click();
  await b.getByRole('button', { name: 'Tom entfernen' }).click();
  await b.waitForTimeout(450); // „Ja“ refuses a tap within 350 ms of the ✕ (double tap)
  await b.getByRole('button', { name: 'Ja, Geschichte löschen' }).click();
  await dazu(b, 'Lea');
  await a.bringToFront();
  // A shows „Wer macht mit?“ again: the last name went for a moment.
  const neueKinder = (await steht(a.getByRole('button', { name: 'Lea entfernen' }))) && (await a.getByRole('button', { name: /^(Mia|Tom) entfernen$/ }).count()) === 0
    && (await a.getByText('from B.').count()) === 0;
  await dazu(a, 'Ben');
  await a.waitForTimeout(200);
  const namen = JSON.stringify(await lies(a, 'namen'));
  pruefe('Zwei Tabs: entfernte Kinder und ihre Geschichte kommen nicht zurück, ein neuer Name kommt dazu',
    neueKinder && namen === '["Lea","Ben"]' && (await zeilen(a)) === '', `${neueKinder} ${namen} ${await zeilen(a)}`);
  // Reports of both tabs stay.
  const melde = async (page) => {
    await page.bringToFront();
    await page.goto('about:blank');
    await page.goto(NETZ_SEITE);
    await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
    await oeffne(page, 'Plus · Rechnen');
    await page.getByRole('button', { name: 'Los ▶' }).click();
  };
  const klingt = async (page) => {
    await page.bringToFront();
    await page.getByRole('button', { name: /Weiter: / }).click();
    await page.getByRole('button', { name: /🔊/ }).first().click();
    await page.getByRole('button', { name: /^Klingt falsch\?/ }).click();
    await page.getByText(/^Gemeldet ✓/).waitFor({ timeout: 5000 });
  };
  await melde(a);
  await melde(b);
  await klingt(a);
  await klingt(b);
  await klingt(a);
  const meldungen = (await lies(a, 'meldungen')) ?? [];
  // The same task may come up twice: the count tells.
  const summe = meldungen.reduce((n, x) => n + x.anzahl, 0);
  pruefe('Zwei Tabs: „Klingt falsch?“ aus beiden Tabs steht in der Liste', summe === 3, `${summe} Meldungen`);
  await browser.close();
}

/**
 * R100: one iPad with several pages of the app. Two of them side by side (Split View; here every page counts as in
 * sight) do not take the lesson from each other: the second one waits, a tap moves the lesson once, and it comes back by
 * itself when the other one is closed. A page opened before the join comes as the same iPad.
 */
async function zweiFenster(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const seite = async (context) => (await seiteMitTon(context)).page;
  const neu = () => browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const gastgeber = await seite(await neu());
  await gastgeber.goto(NETZ_SEITE);
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close();
    return;
  }
  const steht = (ort, ms = 20000) => ort.waitFor({ timeout: ms }).then(() => true, () => false);
  const drin = (p) => p.getByText('Dieses Gerät heißt jetzt „iPad 1“.');
  const wartet = (p) => p.getByText(/Die Stunde läuft in einem anderen Fenster auf diesem iPad/);
  const verbinden = async (p) => {
    await gastgeber.getByTestId('antwort-eingabe').fill(await p.getByTestId('antwort-text').inputValue());
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
  };
  const einladung = async (nr) => {
    await gastgeber.getByText(`Einladung für das ${nr}. iPad`).waitFor({ timeout: 15000 });
    return gastgeber.getByTestId('einladung-link').inputValue();
  };
  try {
    await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).click();
    await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
    const ipad = await neu();
    const alt = await seite(ipad);
    await namenAufDemGeraet(alt, ['Mia', 'Lea']);
    await alt.goto(NETZ_SEITE);
    const a = await seite(ipad);
    await einladungOeffnen(a, await einladung(1));
    await verbinden(a);
    await steht(drin(a));
    await a.waitForFunction(() => localStorage.getItem('englisch-stunde-rueckweg') && localStorage.getItem('englisch-stunde-geraet'), null, { timeout: 15000 });
    const b = await seite(ipad);
    await b.goto(NETZ_SEITE);
    const sagtEs = await steht(wartet(b));
    await b.waitForTimeout(6000); // it looks again after 5 s
    pruefe('Zwei Fenster auf einem iPad: das zweite wartet und sagt es, das erste bleibt in der Stunde',
      sagtEs && (await wartet(b).isVisible()) && (await drin(a).isVisible()));
    await b.getByRole('button', { name: 'Noch einmal versuchen' }).click();
    const weg = await steht(wartet(a));
    await a.waitForTimeout(6000);
    // Out of the rejoin page b stands at the wheel; the host sees one iPad.
    pruefe('Zwei Fenster: ein Tipp holt die Stunde einmal herüber, das erste wartet dann',
      weg && (await wartet(a).isVisible()) && (await b.getByRole('button', { name: 'Per QR aufnehmen' }).isVisible()));
    await b.close();
    pruefe('Zwei Fenster: ist das andere zu, kommt das wartende von selbst zurück', await steht(drin(a)));
    await a.close();
    // The camera app's link in the tab that was open all the time: the app stays, no new start.
    const link = await einladung(2);
    await alt.evaluate((h) => { window.location.hash = h; }, new URL(link).hash);
    await alt.getByRole('button', { name: 'Beitreten ▶' }).click();
    await alt.getByRole('img', { name: 'Antwort' }).waitFor({ timeout: 10000 });
    await verbinden(alt);
    const wieder = await steht(drin(alt));
    const kinder = await gastgeber.evaluate(() => JSON.parse(localStorage.getItem('englisch-stunde-gastgeber')).stand.kinder.map((k) => k.name).join(','));
    pruefe('Ein Tab von vor dem Beitritt kommt als dasselbe iPad, ohne doppelte Kinder', wieder && kinder === 'Mia,Lea', kinder);
  } catch (e) {
    pruefe('Zwei Fenster ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

async function namenAllerSeiten(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  const daten = JSON.parse(await readFile(new URL('../../src/daten/uebungen.json', import.meta.url), 'utf8'));
  const stuecke = daten.bereiche.flatMap((b) => b.uebungen.map((u) => `${u.name} · ${b.name}`));
  pruefe('Alle Seiten: Übungen gefunden', stuecke.length >= 13, `${stuecke.length}`);
  const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
  const pruefeSeite = async (titel) => {
    const l = await ohneName(page);
    pruefe(`Alle Seiten: ${titel} – jedes Bedienelement hat einen Namen`, l.length === 0, l.join(' | '));
    await ohneDoppelteNamen(pruefe, `Alle Seiten: ${titel} – keine zwei gleich benannten Knöpfe außerhalb verschiedener benannter Gruppen`, page);
    await englischMitLang(pruefe, `Alle Seiten: ${titel} – englische Wörter stehen in lang="en"`, page);
    const ue = await ueberschriften(page);
    pruefe(`Alle Seiten: ${titel} – Überschriften ohne Sprung (h1 zuerst, nie mehr als eine Stufe tiefer)`, ue.mess.length === 0, ue.mess.join(' | ') || ue.stufen.join(','));
  };
  await page.goto(SEITE);
  await rad.waitFor({ timeout: 10000 });
  await pruefeSeite('Rad');
  for (const stueck of stuecke) {
    await page.goto(SEITE);
    // Stored names would skip the names page: start every exercise without them.
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* none */ } });
    await page.goto(SEITE);
    await rad.waitFor({ timeout: 10000 });
    const g = page.getByRole('button', { name: stueck, exact: true });
    await g.focus();
    await g.press('Enter');
    await rad.waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(600);
    await pruefeSeite(`${stueck}, Namen`);
    const feld = page.getByLabel('Name', { exact: true });
    if (await feld.isVisible().catch(() => false)) {
      await feld.fill('Max');
      await page.getByRole('button', { name: 'Dazu' }).click();
      await pruefeSeite(`${stueck}, mit Namen`);
      await page.getByRole('button', { name: /Los geht's mit/ }).click();
      await page.waitForTimeout(600);
      await pruefeSeite(`${stueck}, Start der Runde`);
      const los = page.getByRole('button', { name: 'Los ▶' });
      if (await los.isVisible().catch(() => false)) {
        await los.click();
        await page.waitForTimeout(700);
        await pruefeSeite(`${stueck}, in der Runde`);
      }
    }
  }
  await browser.close();
}

/**
 * WCAG 1.4.10 for every place that shows a child's name: with two names of 20 wide letters at 320 px (iPad Slide
 * Over), no element whose text holds a name is wider inside than its box, and the page (its <main>, else the
 * body) is not wider than the screen. On every exercise of one device (names page, start, round) and in a shared
 * round: the joined iPad's page, the teacher's „Aufgabe zuteilen“ in Reihum and Schnappen, the running round on
 * both sides.
 */
const LANGE_NAMEN = ['W'.repeat(20), 'V'.repeat(20)];

/** Everything on the page that holds one of `namen` and overflows its own box; and the page's width. */
const namenUeberstand = (seite, namen) => seite.evaluate((namen) => {
  const wurzel = document.querySelector('main') ?? document.body;
  const raus = [wurzel, ...wurzel.querySelectorAll('*')]
    // A <select> shows its chosen option cut to its box by design (the list opens in full), and its scrollWidth is the
    // widest option on some platforms (Chromium on Windows): it counts only when the box itself leaves the screen.
    .filter((e) => e.getClientRects().length > 0 && namen.some((n) => (e.textContent ?? '').includes(n))
      && (e.tagName === 'SELECT' ? e.getBoundingClientRect().right > innerWidth + 1 : e.scrollWidth > e.clientWidth + 1))
    .map((e) => `${e.tagName} ${e.clientWidth}/${e.scrollWidth} „${(e.textContent ?? '').slice(0, 24)}“`);
  return { raus, breite: Math.max(wurzel.scrollWidth, document.documentElement.scrollWidth) };
}, namen);

const ohneNamenUeberstand = async (pruefe, titel, seite) => {
  const { raus, breite } = await namenUeberstand(seite, LANGE_NAMEN);
  pruefe(`Lange Namen bei 320 px: ${titel} – nichts ragt hinaus`, raus.length === 0 && breite <= 320, `Breite ${breite}; ${raus.slice(0, 3).join(', ') || 'kein Element'}`);
};

async function langeNamen(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const neu = async (width = 820) => (await seiteMitTon(await browser.newContext({ viewport: { width, height: 1180 }, hasTouch: true }))).page;

  // One device: every exercise, names typed in on its names page.
  const page = await neu(320);
  const daten = JSON.parse(await readFile(new URL('../../src/daten/uebungen.json', import.meta.url), 'utf8'));
  const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
  for (const stueck of daten.bereiche.flatMap((b) => b.uebungen.map((u) => `${u.name} · ${b.name}`))) {
    await page.goto(SEITE);
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* none */ } });
    await page.goto(SEITE);
    await rad.waitFor({ timeout: 10000 });
    const g = page.getByRole('button', { name: stueck, exact: true });
    await g.focus();
    await g.press('Enter');
    const feld = page.getByLabel('Name', { exact: true });
    await feld.waitFor({ timeout: 10000 });
    for (const n of LANGE_NAMEN) {
      await feld.fill(n);
      await page.getByRole('button', { name: 'Dazu' }).click();
    }
    await ohneNamenUeberstand(pruefe, `${stueck}, Namen`, page);
    await page.getByRole('button', { name: /Los geht's mit/ }).click();
    await page.waitForTimeout(600);
    await ohneNamenUeberstand(pruefe, `${stueck}, Start der Runde`, page);
    const los = page.getByRole('button', { name: 'Los ▶' });
    if (await los.isVisible().catch(() => false)) {
      await los.click();
      await page.waitForTimeout(700);
      await ohneNamenUeberstand(pruefe, `${stueck}, in der Runde`, page);
    }
  }

  // A shared round: one iPad with both children.
  const ipad = await neu();
  await namenAufDemGeraet(ipad, LANGE_NAMEN);
  const gastgeber = await neu();
  await gastgeber.goto(NETZ_SEITE);
  // By role, not by a measured box: the wheel lays itself out again once its size is known (see „Beitreten (iPad)“).
  await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close();
    return;
  }
  try {
    await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
    await einladungOeffnen(ipad, await gastgeber.getByTestId('einladung-link').inputValue());
    await gastgeber.getByTestId('antwort-eingabe').fill(await ipad.getByTestId('antwort-text').inputValue());
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
    await ipad.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 20000 });
    await gastgeber.getByText(/Verbunden mit iPad 1 ✓/).waitFor({ timeout: 20000 });
    await ipad.getByRole('region', { name: 'Kinder an diesem Gerät' }).getByText(LANGE_NAMEN[1], { exact: false }).waitFor({ timeout: 10000 });
    for (const s of [ipad, gastgeber]) await s.setViewportSize({ width: 320, height: 1000 });
    for (const s of [ipad, gastgeber]) await s.locator('details').evaluateAll((els) => els.forEach((e) => (e.open = true)));
    await ohneNamenUeberstand(pruefe, 'iPad nach dem Beitritt (zwei Kinder)', ipad);
    for (const modus of ['Reihum', 'Schnappen']) {
      await gastgeber.getByLabel(new RegExp(`^${modus}`)).check();
      await ohneNamenUeberstand(pruefe, `Lehrergerät, „Aufgabe zuteilen“ (${modus})`, gastgeber);
      await gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ }).click();
      await ipad.getByRole('button', { name: modus === 'Reihum' ? 'Vorgelesen ✓' : /^Ich /, exact: false }).first().waitFor({ timeout: 10000 });
      await ohneNamenUeberstand(pruefe, `laufende Runde (${modus}), iPad`, ipad);
      await ohneNamenUeberstand(pruefe, `laufende Runde (${modus}), Lehrergerät`, gastgeber);
      await gastgeber.waitForTimeout(400); // „Aufgabe beenden“ within 350 ms of the start is ignored on purpose (double tap)
      await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).click();
    }
  } catch (e) {
    pruefe('Gemeinsame Runde mit langen Namen ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

/**
 * Runs in the page: while `window.__stau` is a list, incoming messages wait there; `window.__stauLos()` delivers them in one
 * go — like a hiccup of the WLAN, after which SCTP hands over everything it had to send again at once.
 */
function nachrichtenStauen() {
  const lauschen = RTCDataChannel.prototype.addEventListener;
  RTCDataChannel.prototype.addEventListener = function (art, f, ...rest) {
    if (art !== 'message') return lauschen.call(this, art, f, ...rest);
    return lauschen.call(this, art, (e) => (window.__stau ? window.__stau.push(() => f.call(this, e)) : f.call(this, e)), ...rest);
  };
  window.__stauLos = () => {
    const wartend = window.__stau ?? [];
    window.__stau = undefined;
    for (const zustellen of wartend) zustellen();
  };
}

async function verbindung(engine, pruefe) {
  const browser = await playwright[engine].launch();
  // With the sound hook (seiteMitTon): „🔊 Für alle“ is checked on every device of the lesson; and every peer
  // connection kept, so a check can end one from outside (verbindungenMerken).
  // `uhrVorgehen`: this device's clock runs that many ms ahead (with one clock for all pages
  // a wrong clock offset in „🔊 Für alle“ could not show).
  const neu = async (uhrVorgehen = 0) => {
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
    await context.addInitScript(verbindungenMerken);
    await context.addInitScript(nachrichtenStauen);
    if (uhrVorgehen) {
      await context.addInitScript((ms) => {
        const echt = Date.now;
        Date.now = () => echt() + ms;
      }, uhrVorgehen);
    }
    return (await seiteMitTon(context)).page;
  };
  const gastgeber = await neu();
  await gastgeber.goto(NETZ_SEITE);
  await gastgeber.waitForTimeout(500);
  const box = await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await gastgeber.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    // Playwright's WebKit on Windows has no WebRTC (Safari on the iPad has): the page must say so.
    // This very message: the reason why the camera is off is another alert beside it.
    await gastgeber.getByRole('alert').filter({ hasText: 'WebRTC fehlt' }).waitFor({ timeout: 5000 }).catch(() => undefined);
    const meldung = (await gastgeber.getByRole('alert').filter({ hasText: /\S/ }).allTextContents()).join(' ');
    pruefe('Ohne WebRTC: verständliche Meldung statt Absturz', meldung.includes('WebRTC fehlt'), meldung.slice(0, 80));
    await browser.close();
    return;
  }
  // Headless there is no camera: the page says so and takes the answer as text (the camera path: MT-30–33).
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
  // R105-T1: that reason stays, the same element untouched (a screen reader says it once), while invitations are
  // replaced, a wrong answer is refused and an iPad joins.
  const KAMERA_WEG = 'Die Antwort des iPads kann dann als Text eingefügt werden.';
  const kameraGrund = gastgeber.getByRole('alert').filter({ hasText: KAMERA_WEG });
  await kameraGrund.waitFor({ timeout: 5000 });
  await kameraGrund.evaluate((e) => {
    window.kameraGrundNeu = 0;
    new MutationObserver((m) => (window.kameraGrundNeu += m.length)).observe(e, { childList: true, characterData: true, subtree: true });
  });
  const kameraGrundSteht = async (wann) =>
    pruefe(`Lehrergerät ohne Kamera: der Grund steht noch da, nicht neu angesagt – ${wann}`,
      (await kameraGrund.count()) === 1 && (await gastgeber.evaluate(() => window.kameraGrundNeu)) === 0, `${await kameraGrund.count()}`);
  // R85-T1: the invitation is made anew without a press (back online, or after a sleep of 30 s and more): the sound
  // button keeps its focus, and a focus on the code text goes to the invitation's column, not to the top of the page.
  {
    const fokusNach = async (fokussieren) => {
      const vorher = await gastgeber.getByTestId('einladung-link').inputValue();
      await fokussieren();
      await gastgeber.waitForTimeout(1100); // past the focus rescue's second: no press of ours is in play
      await gastgeber.evaluate(() => window.dispatchEvent(new Event('online')));
      await gastgeber.waitForFunction((alt) => {
        const feld = document.querySelector('[data-testid="einladung-link"]');
        return feld instanceof HTMLTextAreaElement && feld.value !== '' && feld.value !== alt;
      }, vorher, { timeout: 10000 });
      await gastgeber.waitForTimeout(300);
      return gastgeber.evaluate(() => {
        const e = document.activeElement;
        return { tag: e?.tagName ?? '', name: (e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim().slice(0, 40) };
      });
    };
    const tonKnopf = gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' });
    const aufTon = await fokusNach(() => tonKnopf.focus());
    pruefe('Neue Einladung ohne Tippen (wieder online): der Fokus bleibt auf „🔊 Einladung als Ton senden“',
      aufTon.tag === 'BUTTON' && aufTon.name === '🔊 Einladung als Ton senden', JSON.stringify(aufTon));
    const aufText = await fokusNach(async () => {
      await gastgeber.getByRole('group', { name: 'Einladung' }).getByText('Code als Text').click();
      await gastgeber.getByTestId('einladung-link').focus();
    });
    pruefe('Neue Einladung ohne Tippen: ein Fokus auf dem Code als Text geht in die Einladung, nicht an den Seitenanfang',
      aufText.tag !== 'BODY' && aufText.name === 'Einladung', JSON.stringify(aufText));
    await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
  }
  await kameraGrundSteht('nach neuen Einladungen ohne Tippen');
  {
    const falsch = gastgeber.getByRole('alert').filter({ hasText: 'Das ist keine Antwort auf diese Einladung.' });
    await gastgeber.getByTestId('antwort-eingabe').fill('hallo');
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
    await falsch.waitFor({ timeout: 5000 });
    await kameraGrundSteht('neben „Das ist keine Antwort …“');
  }
  const link = await gastgeber.getByTestId('einladung-link').inputValue();
  pruefe('Einladung: kompakter Code', link.length < 200, `${link.length} Zeichen`);
  await gastgeber.locator('details').evaluateAll((els) => els.forEach((e) => (e.open = true)));
  await bedienbar(pruefe, 'Einladen: Knöpfe, Aufklapper und Felder mindestens 44 px hoch, Felder mindestens 16 px', gastgeber);
  const ipad = await neu();
  await namenAufDemGeraet(ipad, ['Mia', 'Lea']);
  await ipad.goto(link);
  // The camera app opens the host's code as a link; one tap then joins and turns the camera on
  // (headless there is none: the answer comes all the same, with a hint).
  await ipad.getByRole('button', { name: 'Beitreten ▶' }).waitFor({ timeout: 10000 });
  pruefe('Einladungs-Link: erst „Beitreten ▶“, noch keine Antwort', !(await ipad.getByRole('img', { name: 'Antwort' }).isVisible()));
  await ipad.getByRole('button', { name: 'Beitreten ▶' }).click();
  await ipad.getByRole('img', { name: 'Antwort' }).waitFor({ timeout: 10000 });
  await ipad.locator('details').evaluateAll((els) => els.forEach((e) => (e.open = true)));
  await bedienbar(pruefe, 'Beitreten: Knöpfe, Aufklapper und Felder mindestens 44 px hoch, Felder mindestens 16 px', ipad);
  pruefe('Nach „Beitreten ▶“ die Antwort', true,(await ipad.getByTestId('ohne-kamera').isVisible()) ? 'ohne Kamera, mit Hinweis' : 'mit Kamera');
  const antwort = await ipad.getByTestId('antwort-text').inputValue();
  pruefe('Antwort: kompakter Code', antwort.length < 130, `${antwort.length} Zeichen`);
  await gastgeber.getByTestId('antwort-eingabe').fill(antwort);
  // As the camera reads it (no press, the focus stays where it was): the teacher's focus rests on the sound button.
  await gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' }).focus();
  await gastgeber.getByRole('button', { name: 'Verbinden' }).dispatchEvent('click');
  try {
    await gastgeber.getByText(/Verbunden mit iPad 1 ✓/).waitFor({ timeout: 20000 });
    await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
    await gastgeber.waitForTimeout(300);
    const nachAntwort = await gastgeber.evaluate(() => `${document.activeElement?.tagName}|${(document.activeElement?.textContent ?? '').trim().slice(0, 40)}`);
    pruefe('Antwort ohne Tippen angenommen (wie von der Kamera): der Fokus bleibt auf „🔊 Einladung als Ton senden“, nicht auf der Seite',
      nachAntwort === 'BUTTON|🔊 Einladung als Ton senden', nachAntwort);
    await ipad.getByText(/Verbunden mit Lehrergerät ✓/).waitFor({ timeout: 20000 });
    await ipad.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 5000 });
    // Joining uses the invitation up (the #fragment goes) but must keep the page entry's state, else a reload
    // boots the wheel on that entry and the first system back does nothing.
    const beigetreten = await ipad.evaluate(() => ({ app: history.state?.app, hash: location.hash }));
    pruefe('Beitritt per Link: das Fragment ist weg, der Seiteneintrag behält seinen Zustand', beigetreten.hash === '' && beigetreten.app === 'seite', JSON.stringify(beigetreten));
    await bedienbar(pruefe, 'Verbunden (Lehrergerät): „Ping senden“ mindestens 44 px hoch', gastgeber);
    await bedienbar(pruefe, 'Verbunden (iPad): „Ping senden“ mindestens 44 px hoch', ipad);
    await gastgeber.getByRole('button', { name: 'Ping senden' }).click();
    await gastgeber.getByText(/Antwort auf Ping 1 nach \d+ ms/).waitFor({ timeout: 5000 });
    pruefe('Verbindung ohne Server: verbunden, Name vom Lehrergerät, Ping zurück', true, (await gastgeber.getByTestId('netz-log').textContent()) ?? '');
    await gastgeber.getByText('Einladung für das 2. iPad').waitFor({ timeout: 10000 });
    pruefe('Gleich die nächste Einladung', true);
    await kameraGrundSteht('nach dem ersten iPad');
    pruefe('Nach dem Beitritt ist „Das ist keine Antwort …“ weg',
      (await gastgeber.getByRole('alert').filter({ hasText: 'Das ist keine Antwort auf diese Einladung.' }).count()) === 0);
  } catch (e) {
    const meldung = await gastgeber.getByRole('alert').filter({ hasText: /\S/ }).allTextContents();
    pruefe('Verbindung ohne Server: verbunden, Name vom Lehrergerät, Ping zurück', false, meldung.join(' ') || String(e).slice(0, 120));
    await browser.close();
    return;
  }
  try {
    await gemeinsameRunde(gastgeber, ipad, neu, pruefe);
  } catch (e) {
    pruefe('Gemeinsame Runde ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

/**
 * A lesson on three devices (the teacher's device holds
 * the one record of who sits where, chooses children or whole iPads for a task, the turns alternate between
 * the iPads, „Vorgelesen ✓“ shows the text everywhere). Each iPad brings its stored names — „Mia“ twice —,
 * the teacher's device renames the second, unticks Lea and starts a story with „Erst zuhören“; then a story
 * with a choice for iPad 2 only, while iPad 1 works on as normal.
 */
/** iPad 2's clock runs ahead (see `neu`). */
const IPAD2_UHR_VOR_MS = 3000;

async function gemeinsameRunde(gastgeber, ipad1, neu, pruefe) {
  const link2 = await gastgeber.getByTestId('einladung-link').inputValue();
  const ipad2 = await neu(IPAD2_UHR_VOR_MS);
  await namenAufDemGeraet(ipad2, ['Tom', 'Mia']);
  await einladungOeffnen(ipad2, link2);
  await gastgeber.getByTestId('antwort-eingabe').fill(await ipad2.getByTestId('antwort-text').inputValue());
  await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
  await ipad2.getByText('Dieses Gerät heißt jetzt „iPad 2“.').waitFor({ timeout: 20000 });
  // The new card shows its live-region text a moment after it is mounted (Ansage).
  pruefe('Zweites iPad verbunden (iPad 2)', await gastgeber.getByText(/Verbunden mit iPad 2 ✓/).waitFor({ timeout: 2000 }).then(() => true, () => false));

  const doppelt = gastgeber.getByLabel('Name von Mia (iPad 2)', { exact: true });
  await doppelt.waitFor({ timeout: 5000 });
  pruefe('Die iPads bringen ihre Namen mit: Mia, Lea an iPad 1 – Tom und „Mia (iPad 2)“ an iPad 2',
    (await gastgeber.getByLabel('Gerät von Lea', { exact: true }).inputValue()) === 'ipad-1'
    && (await gastgeber.getByLabel('Gerät von Tom', { exact: true }).inputValue()) === 'ipad-2'
    && (await gastgeber.getByLabel('Gerät von Mia', { exact: true }).inputValue()) === 'ipad-1');
  await namenfelderOhneKorrektur(pruefe, 'Lehrergerät', gastgeber, 6);
  await doppelt.fill('Ben');
  await doppelt.press('Enter');
  await ipad2.getByText('Tom, Ben', { exact: true }).waitFor({ timeout: 5000 });
  const gespeichert = await ipad2.evaluate(() => localStorage.getItem('englisch-namen'));
  pruefe('Das Lehrergerät benennt um: iPad 2 zeigt und speichert Tom, Ben', gespeichert === JSON.stringify(['Tom', 'Ben']), gespeichert ?? 'nichts');

  // Ben has the highest child id and no task names him: untick, take out, add a new child — it gets the same id
  // and must not inherit the „unticked“ mark.
  await gastgeber.getByLabel('Ben macht mit', { exact: true }).uncheck();
  await gastgeber.getByRole('button', { name: 'Ben aus der Stunde nehmen' }).click();
  await gastgeber.getByLabel('Name von Ben', { exact: true }).waitFor({ state: 'detached', timeout: 5000 });
  const neuesKind = gastgeber.getByLabel('Neues Kind an iPad 2', { exact: true });
  await neuesKind.fill('Ben');
  await neuesKind.press('Enter');
  await gastgeber.getByLabel('Ben macht mit', { exact: true }).waitFor({ timeout: 5000 });
  pruefe('Kind nach dem Abwählen herausgenommen: das nächste Kind mit derselben Kennung ist angehakt',
    await gastgeber.getByLabel('Ben macht mit', { exact: true }).isChecked());
  await gastgeber.getByLabel('Lea macht mit', { exact: true }).uncheck();
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  pruefe('„Erst zuhören“ beim Lesen voreingestellt', await gastgeber.getByLabel(/Erst zuhören/).isChecked());
  await bedienbar(pruefe, 'Übung für alle: Kästchen und Auswahlknöpfe haben mindestens 44 px hohe Fläche, Knöpfe mindestens 44 px', gastgeber, 'section[aria-label="Übung für alle"]');
  await bedienbar(pruefe, 'Lehrergerät, Geräte und Kinder: Namen, Geräte, Kästchen (Fläche) und „aus der Stunde nehmen“ mindestens 44 px hoch, Felder mindestens 16 px', gastgeber, 'section[aria-label="Geräte und Kinder"]');
  const reihe = (await gastgeber.getByTestId('reihe').textContent()) ?? '';
  pruefe('Reihenfolge abwechselnd je Gerät, ohne Lea: Mia → Tom → Ben', reihe.includes('Mia → Tom → Ben'), reihe);
  await gastgeber.waitForTimeout(400); // a tap within 350 ms of the removal of Ben above is ignored on purpose (double tap)
  await gastgeber.getByRole('button', { name: /^Für 3 Kinder starten ▶$/ }).click();
  await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 });
  const satz = ipad1.getByRole('button', { name: /^hot/ }).first();
  pruefe('Leser: Karte zu sehen, MP3 zum Anhören, „Vorgelesen ✓“', (await satz.isVisible())
    && (await ipad1.getByRole('button', { name: '🔊 Anhören' }).count()) === 1
    && (await ipad1.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).isVisible()));
  await ipad2.getByText('Hör zu – Mia ist dran').waitFor({ timeout: 5000 });
  pruefe('Zuhörer: nur „Hör zu – Mia ist dran“, kein Text, kein Ton, kein „Aufdecken“',
    (await ipad2.getByRole('button', { name: /^hot/ }).count()) === 0
    && (await ipad2.getByRole('button', { name: '🔊 Anhören' }).count()) === 0
    && (await ipad2.getByRole('button', { name: /Aufdecken/ }).count()) === 0);
  pruefe('Leser kommt erst nach „Vorgelesen ✓“ weiter', await ipad1.getByRole('button', { name: 'Erst „Vorgelesen ✓“' }).isDisabled());
  await ipad1.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).click();
  await ipad1.waitForTimeout(450); // a „Weiter ▶“ within 350 ms of „Vorgelesen ✓“ is ignored on purpose (double tap)
  await fokusNichtAufSeite(pruefe, 'Nach „Vorgelesen ✓“ liegt der Fokus nicht auf der Seite', ipad1);
  const offen = await ipad2.getByRole('button', { name: /^hot/ }).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Nach „Vorgelesen ✓“ zeigen alle den Text – ohne Aufdecken',
    offen && (await ipad2.getByRole('button', { name: '🔊 Anhören' }).count()) === 1);
  await ipad1.getByRole('button', { name: 'Weiter ▶' }).click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });
  await fokusNichtAufSeite(pruefe, 'Nach „Weiter ▶“ liegt der Fokus nicht auf der Seite', ipad1);
  // The host sends the new turn to both iPads; iPad 2 may show it before iPad 1 — so wait for it on
  // iPad 1 too.
  pruefe('Dann ist Tom dran – Mia hört zu',
    await ipad1.getByText('Hör zu – Tom ist dran').waitFor({ timeout: 5000 }).then(() => true, () => false));
  // The teacher's device shares the reader's view and may tap „Vorgelesen ✓“ itself.
  await gastgeber.getByText('Tom liest').waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: 'iPad aufnehmen' }).waitFor({ timeout: 5000 });
  await bedienbar(pruefe, 'Lehrergerät in der Aufgabe (Reihenfolge, Leserwahl, Kopfzeile, Geräte und Kinder): alles mindestens 44 px hoch, Felder mindestens 16 px', gastgeber);
  for (const [wer, s] of [['Lehrergerät', gastgeber], ['iPad 1', ipad1], ['iPad 2', ipad2]]) {
    const ue = await ueberschriften(s);
    pruefe(`Gemeinsame Runde, ${wer}: genau eine h1 (Übungsname) und eine h2 „Karte N von M“, Stufen ohne Sprung`,
      ue.stufen.filter((x) => x === 1).length === 1 && ue.texte.some((t, i) => ue.stufen[i] === 2 && /^Karte \d+ von \d+$/.test(t)) && ue.mess.length === 0,
      `${ue.stufen.join(',')} | ${ue.texte.join(' | ')} | ${ue.mess.join(' | ')}`);
  }
  pruefe('Lehrergerät sieht die Karte des Vorlesers, mit „🔊 Anhören“ und „Vorgelesen ✓“',
    (await gastgeber.getByRole('button', { name: '🔊 Anhören' }).count()) === 1
    && (await gastgeber.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).isVisible())
    && (await gastgeber.getByText(/Hör zu – /).count()) === 0);
  await gastgeber.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).click();
  pruefe('„Vorgelesen ✓“ am Lehrergerät zeigt den Text auch beim Zuhörer',
    await ipad1.getByRole('button', { name: '🔊 Anhören' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  // Synchronous playback: „🔊 Für alle“ on the teacher's
  // device starts the clip on both iPads of the task and on itself at one moment (logic/stunde/uhr.ts).
  for (const s of [gastgeber, ipad1, ipad2]) await s.evaluate(() => (window.__beginn = []));
  await gastgeber.getByLabel(/Für alle/).check();
  await gastgeber.getByRole('button', { name: '🔊 Anhören' }).click();
  const beginn = (s) => s.waitForFunction(() => window.__beginn.length > 0, null, { timeout: 8000 })
    .then(() => s.evaluate(() => window.__beginn[0]), () => undefined);
  // iPad 2 counts in its own clock, 3 s ahead: it must have started at the same moment all the same.
  const zeiten = [await beginn(gastgeber), await beginn(ipad1), (await beginn(ipad2)) - IPAD2_UHR_VOR_MS];
  const spanne = zeiten.every(Number.isFinite) ? Math.max(...zeiten) - Math.min(...zeiten) : Infinity;
  pruefe('„🔊 Für alle“: der Satz beginnt am Lehrergerät und auf beiden iPads gleichzeitig (< 300 ms) – auch mit einer Uhr, die 3 s vorgeht', spanne < 300,
    zeiten.every(Number.isFinite) ? `Abstand ${spanne} ms` : `gestartet: ${zeiten.map((z) => (Number.isFinite(z) ? 'ja' : 'nein')).join(', ')}`);
  {
    // iPad 1 refuses the clip (as iPadOS before the first tap): the red hint shows there. The next clip for all sounds:
    // the hint goes with it, not only with the next card.
    const hinweis = ipad1.getByText('Vorlesen hat nicht geklappt', { exact: false });
    await ipad1.evaluate(() => {
      window.__playOrig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('blockiert', 'NotAllowedError'));
    });
    await gastgeber.getByRole('button', { name: '🔊 Anhören' }).click();
    const gezeigt = await hinweis.waitFor({ timeout: 5000 }).then(() => true, () => false);
    await ipad1.evaluate(() => {
      HTMLMediaElement.prototype.play = window.__playOrig;
      window.__beginn = [];
    });
    await gastgeber.getByRole('button', { name: '🔊 Anhören' }).click();
    const klingt = Number.isFinite(await beginn(ipad1));
    const weg = await hinweis.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
    pruefe('„🔊 Für alle“: der Hinweis „nicht geklappt“ am iPad verschwindet, sobald dort der nächste Clip klingt', gezeigt && klingt && weg,
      `Hinweis gezeigt: ${gezeigt}, Clip klingt: ${klingt}, Hinweis weg: ${weg}`);
  }
  // A wrong pronunciation can be reported to the teacher's device.
  await ipad1.getByRole('button', { name: /Klingt falsch\? Aussprache von/ }).click();
  pruefe('„Klingt falsch?“ am iPad kommt beim Lehrergerät an – unter „iPad 1“, mit der Übung der Aufgabe', await gastgeber
    .waitForFunction(() => JSON.parse(localStorage.getItem('englisch-meldungen') ?? '[]')
      .some((m) => m.von === 'iPad 1' && m.wo.startsWith('Geschichten · Level ')), null, { timeout: 5000 })
    .then(() => true, () => false));
  // The new card and its „🔊 Für alle“ reach iPad 1 in one go (a hiccup of the WLAN): the clip sounds there all the same.
  await ipad1.evaluate(() => {
    window.__stau = [];
    window.__beginn = [];
  });
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
  await ipad2.getByText('Du bist dran, Ben!').waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: '🔊 Anhören' }).click();
  await ipad1.waitForFunction(() => window.__stau.length >= 2, null, { timeout: 5000 });
  await ipad1.evaluate(() => window.__stauLos());
  pruefe('„🔊 Für alle“: neue Karte und Satz kommen am iPad auf einmal an – der Satz klingt trotzdem', Number.isFinite(await beginn(ipad1)));
  await gastgeber.getByLabel(/Für alle/).uncheck();
  // Card 3 (Ben on iPad 2): „◀ Zurück“ is enabled. With a slow answer from the host (250 ms) the keyboard focus must not drift to
  // „◀ Zurück“ while „Vorgelesen ✓“ waits; it ends on „Weiter ▶“ (the bar's own focus handling).
  const vorgelesen = ipad2.getByRole('button', { name: 'Vorgelesen ✓', exact: true });
  await vorgelesen.waitFor({ timeout: 5000 });
  // The host does not answer at all: the button must keep the focus while it waits and after „bitte noch einmal tippen“ appears.
  await ipad2.evaluate(() => {
    window.__sendEcht = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function () {};
  });
  await vorgelesen.focus();
  await vorgelesen.press('Enter');
  await ipad2.waitForTimeout(500);
  const wartend = await ipad2.evaluate(() => document.activeElement?.getAttribute('data-fuss') ?? document.activeElement?.tagName);
  pruefe('Karte 3: während „Vorgelesen ✓“ wartet, bleibt der Fokus auf dem Knopf', wartend === 'vorgelesen', `Fokus: ${wartend}`);
  await ipad2.getByText(/Das Lehrergerät hat nicht geantwortet/).waitFor({ timeout: 8000 });
  await ipad2.waitForTimeout(100);
  const ohneAntwort = await ipad2.evaluate(() => document.activeElement?.getAttribute('data-fuss') ?? document.activeElement?.tagName);
  pruefe('Karte 3: ohne Antwort des Lehrergeräts liegt der Fokus weiter auf „Vorgelesen ✓“', ohneAntwort === 'vorgelesen', `Fokus: ${ohneAntwort}`);
  await ipad2.evaluate(() => { RTCDataChannel.prototype.send = window.__sendEcht; });
  await ipad2.evaluate(() => {
    const echt = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (d) { window.setTimeout(() => echt.call(this, d), 250); };
    window.__sendEcht = echt;
  });
  await vorgelesen.focus();
  await vorgelesen.press('Enter');
  await ipad2.waitForTimeout(150);
  const waehrend = await ipad2.evaluate(() => document.activeElement?.getAttribute('data-fuss') ?? document.activeElement?.tagName);
  pruefe('Karte 3: während das Lehrergerät antwortet, liegt der Fokus nicht auf „◀ Zurück“', waehrend !== 'zurueck', `Fokus: ${waehrend}`);
  await ipad2.getByRole('button', { name: 'Weiter ▶' }).waitFor({ timeout: 5000 });
  await ipad2.waitForTimeout(600);
  const danach = await ipad2.evaluate(() => document.activeElement?.getAttribute('data-fuss') ?? document.activeElement?.tagName);
  pruefe('Karte 3: nach der Antwort liegt der Fokus auf „Weiter ▶“, nicht auf „◀ Zurück“', danach === 'weiter', `Fokus: ${danach}`);
  await ipad2.evaluate(() => { RTCDataChannel.prototype.send = window.__sendEcht; });
  // A double tap on the host's „Weiter ▶“ moves exactly one card: the host applies its own request at once, the bar is
  // remounted for the new card and its „Weiter ▶“ sits at the same place, already enabled (the stamp lives above the bar).
  const kartenZaehler = (seite) => seite.evaluate(() => /· (\d+ von \d+)/.exec(document.body.innerText)?.[1]);
  const vorDoppel = await kartenZaehler(gastgeber);
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).dblclick();
  await gastgeber.waitForTimeout(700);
  const nachDoppel = await kartenZaehler(gastgeber);
  pruefe('Doppeltipp auf „Weiter ▶“ am Lehrergerät (gemeinsame Runde): genau eine Karte weiter, „4 von N“',
    /^4 von \d+$/.test(nachDoppel ?? '') && /^3 von \d+$/.test(vorDoppel ?? ''), `vorher: ${vorDoppel}, nachher: ${nachDoppel}`);
  pruefe('Abwechselnd je Gerät: Mia (iPad 1), Tom (iPad 2), Ben (iPad 2), dann wieder Mia',
    await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 }).then(() => true, () => false));
  // R102-U1: iPad 2 had the focus on „Weiter ▶“ of its card (checked above) and the host turned it: the focus goes to the
  // bar, not to the top of the page and not to a button of the next child's card.
  await ipad2.getByText('Hör zu – Mia ist dran').waitFor({ timeout: 5000 });
  await ipad2.waitForTimeout(300);
  const fremdGeblaettert = await ipad2.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName);
  pruefe('Das Lehrergerät blättert weiter: der Fokus auf „Weiter ▶“ an iPad 2 geht auf die untere Leiste, nicht an den Seitenanfang',
    fremdGeblaettert === 'fuss', `Fokus: ${fremdGeblaettert}`);
  // „Vorgelesen ✓“ of the host: once it is applied the row of buttons moves up under the finger — a double tap
  // must not land on „◀ Zurück“.
  await gastgeber.waitForTimeout(450);
  // Two separate taps 150 ms apart at the same spot (not dblclick: its two clicks come within ms, which the old button's
  // own „gesendet“ flag refuses anyway). The second one lands on „◀ Zurück“ once the row has moved up; only the step stamp refuses it.
  const vorgelesenKante = await gastgeber.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).boundingBox();
  await gastgeber.mouse.click(vorgelesenKante.x + vorgelesenKante.width / 2, vorgelesenKante.y + vorgelesenKante.height / 2);
  await gastgeber.waitForTimeout(150);
  // The finger stays where it was; if „◀ Zurück“ does not sit exactly there, aim at it (the stamp is what is pinned).
  const zurueckKante = await gastgeber.getByRole('button', { name: '◀ Zurück' }).boundingBox();
  const unterFinger = vorgelesenKante.x + vorgelesenKante.width / 2 >= zurueckKante.x && vorgelesenKante.x + vorgelesenKante.width / 2 <= zurueckKante.x + zurueckKante.width
    && vorgelesenKante.y + vorgelesenKante.height / 2 >= zurueckKante.y && vorgelesenKante.y + vorgelesenKante.height / 2 <= zurueckKante.y + zurueckKante.height;
  await gastgeber.mouse.click(unterFinger ? vorgelesenKante.x + vorgelesenKante.width / 2 : zurueckKante.x + zurueckKante.width / 2,
    unterFinger ? vorgelesenKante.y + vorgelesenKante.height / 2 : zurueckKante.y + zurueckKante.height / 2);
  await gastgeber.waitForTimeout(700);
  const nachVorgelesen = await kartenZaehler(gastgeber);
  pruefe('Doppeltipp auf „Vorgelesen ✓“ am Lehrergerät: die Karte bleibt („4 von N“), „◀ Zurück“ wird nicht mitgetroffen',
    /^4 von \d+$/.test(nachVorgelesen ?? '') && (await gastgeber.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).count()) === 0, `Zähler: ${nachVorgelesen}`);
  {
    // A held Enter on the host's „Weiter ▶“ (key repeat) moves exactly one card: the repeats are dropped, not only slowed to one per 350 ms.
    await gastgeber.waitForTimeout(450);
    const vorHalten = await kartenZaehler(gastgeber);
    await gastgeber.getByRole('button', { name: 'Weiter ▶' }).focus();
    // Playwright keeps Enter marked as held after an earlier press on this page; release it so the first press is a fresh one.
    await gastgeber.keyboard.up('Enter');
    await gastgeber.keyboard.down('Enter');
    for (let i = 0; i < 45; i += 1) {
      await gastgeber.keyboard.down('Enter');
      await gastgeber.waitForTimeout(33);
    }
    await gastgeber.keyboard.up('Enter');
    await gastgeber.waitForTimeout(500);
    const nachHalten = await kartenZaehler(gastgeber);
    pruefe('Enter gehalten auf „Weiter ▶“ am Lehrergerät (gemeinsame Runde): genau eine Karte weiter',
      /^4 von \d+$/.test(vorHalten ?? '') && /^5 von \d+$/.test(nachHalten ?? ''), `vorher: ${vorHalten}, nachher: ${nachHalten}`);
    // The „＋ Weitere Aufgabe“ toggle has no step lock: only the root's key guard keeps a held Enter from toggling it again and again.
    const weitere = gastgeber.getByRole('button', { name: /Weitere Aufgabe/ });
    const offen = () => weitere.getAttribute('aria-expanded');
    const vorWeitere = await offen();
    await weitere.focus();
    await gastgeber.keyboard.up('Enter');
    for (let i = 0; i < 10; i += 1) {
      await gastgeber.keyboard.down('Enter');
      await gastgeber.waitForTimeout(33);
    }
    await gastgeber.keyboard.up('Enter');
    await gastgeber.waitForTimeout(200);
    const nachWeitere = await offen();
    pruefe('Enter gehalten auf „＋ Weitere Aufgabe“ am Lehrergerät: das Feld wechselt genau einmal',
      vorWeitere === 'false' && nachWeitere === 'true', `vorher: ${vorWeitere}, nachher: ${nachWeitere}`);
    if (nachWeitere === 'true') await weitere.click();
  }
  // Another app version on iPad 2: the host's state names a card this device has no step for (here: the host's
  // outgoing states are rewritten to card 40 of 60). iPad 2 must say so and offer „Neu laden“ instead of a blank page.
  await gastgeber.evaluate(() => {
    window.__sendOrig = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (d) {
      try {
        const m = JSON.parse(d);
        if (m?.typ === 'stand') {
          for (const a of m.stand.aufgaben) { a.karten = 60; a.karte = 40; a.rundeAb = 0; a.vergeben = {}; }
          return window.__sendOrig.call(this, JSON.stringify(m));
        }
      } catch { /* not JSON: send as it is */ }
      return window.__sendOrig.call(this, d);
    };
  });
  await gastgeber.getByRole('button', { name: 'Zurück', exact: false }).first().waitFor({ timeout: 5000 });
  await gastgeber.waitForTimeout(450);
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click(); // any change makes the host send its state
  const hinweis = ipad2.getByRole('alert').filter({ hasText: 'App-Version' });
  const hinweisDa = await hinweis.waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Karte fehlt auf diesem iPad (andere App-Version): Hinweis „bitte neu laden“ mit dem Knopf „Neu laden“ statt einer leeren Seite',
    hinweisDa && (await ipad2.getByRole('button', { name: 'Neu laden' }).isVisible()));
  await gastgeber.evaluate(() => { RTCDataChannel.prototype.send = window.__sendOrig; });

  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);
  await gastgeber.getByLabel('iPad 1 macht mit', { exact: true }).uncheck();
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  await gastgeber.getByLabel('Level', { exact: true }).selectOption({ index: 3 });
  await gastgeber.getByLabel(/Erst zuhören/).uncheck();
  await gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ }).click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });
  pruefe('Aufgabe nur für iPad 2: iPad 1 arbeitet normal weiter',
    (await ipad1.getByText(/Du bist dran|liest$/).count()) === 0 && (await ipad1.getByText('Dieses Gerät heißt jetzt „iPad 1“.').isVisible()));
  for (let i = 0; i < 20 && (await gastgeber.getByRole('button', { name: /^A wählen$/ }).count()) === 0; i += 1) {
    await gastgeber.getByRole('button', { name: /^(Weiter ▶|Fertig ✓)$/ }).click();
    await gastgeber.waitForTimeout(400);
  }
  await ipad2.getByRole('button', { name: /^A wählen$/ }).waitFor({ timeout: 5000 });
  pruefe('Wahl: das iPad des Kindes, das dran ist, und das Lehrergerät können wählen',
    (await gastgeber.getByRole('button', { name: /^A wählen$/ }).count()) === 1);
  // At a choice the child chooses: „wählt“ as in the single round, not the level's „liest“ (R71-D1).
  {
    const status = (await gastgeber.getByRole('status').allTextContents()).map((t) => t.trim()).filter(Boolean);
    const unten = (await werDranImBild(gastgeber)).text;
    pruefe('Wahl: das Lehrergerät zeigt oben „… wählt“ und unten „Jetzt wählt:“, nicht „liest“',
      status.some((t) => /^(Tom|Ben) wählt$/.test(t)) && unten.startsWith('Jetzt wählt:') && !status.some((t) => / liest$/.test(t)),
      `${status.join(' | ')} || ${unten.slice(0, 60)}`);
  }
  // With the KEYBOARD (focus + Enter, as MT-FR): the choice must not remount the step, so the focus never falls to the page
  // (iPad of the reader) nor lands on „Tom später“ of the steering (teacher's device).
  const fokusText = (seite) => seite.evaluate(() => {
    const e = document.activeElement;
    return `${e?.tagName}|${e?.getAttribute('data-fuss') ?? ''}|${(e?.textContent ?? '').trim().slice(0, 30)}`;
  });
  // A choice made on ANOTHER device must not remount the bar of this one (the focus inside it would fall to the page):
  // the teacher's focus rests on „◀ Zurück“ while iPad 2 chooses.
  await gastgeber.getByRole('button', { name: /^◀ Zurück$/ }).focus();
  await ipad2.getByRole('button', { name: /^A wählen$/ }).focus();
  await ipad2.keyboard.press('Enter');
  await gastgeber.getByRole('button', { name: 'A gewählt ✓' }).waitFor({ timeout: 5000 });
  await gastgeber.waitForTimeout(500);
  for (const [wer, seite] of [['Lehrergerät', gastgeber], ['iPad 2', ipad2]]) {
    const doppelt = await zustandDoppelt(seite);
    pruefe(`Wahl: der Zustand „gewählt“ steht nur im Namen, nicht auch als „gedrückt“ (${wer})`, doppelt.length === 0, doppelt.join(', '));
  }
  const fremdFokus = await fokusText(gastgeber);
  pruefe('Wahl am anderen Gerät: der Fokus des Lehrergeräts in der Leiste bleibt auf „◀ Zurück“ (die Leiste wird nicht neu aufgebaut)',
    fremdFokus === 'BUTTON|zurueck|◀ Zurück', `Fokus: ${fremdFokus}`);
  await ipad2.waitForTimeout(500);
  const leserFokus = await fokusText(ipad2);
  pruefe('Wahl mit Tastatur: auf dem iPad des Lesers bleibt der Fokus auf dem Knopf oder geht auf „Weiter ▶“ (nicht auf die Seite)',
    leserFokus === 'BUTTON||A gewählt ✓' || leserFokus === 'BUTTON|weiter|Weiter ▶', `Fokus: ${leserFokus}`);
  await gastgeber.getByRole('button', { name: /^B wählen$/ }).focus();
  await gastgeber.keyboard.press('Enter');
  await gastgeber.getByRole('button', { name: 'B gewählt ✓' }).waitFor({ timeout: 5000 });
  await gastgeber.waitForTimeout(500);
  const lehrerFokus = await fokusText(gastgeber);
  pruefe('Wahl mit Tastatur: auf dem Lehrergerät bleibt der Fokus auf dem gewählten Knopf oder geht auf „Weiter ▶“ (nie auf „später“ der Steuerung)',
    lehrerFokus === 'BUTTON||B gewählt ✓' || lehrerFokus === 'BUTTON|weiter|Weiter ▶', `Fokus: ${lehrerFokus}`);
  await gastgeber.getByRole('button', { name: /^A wählen$/ }).focus();
  await gastgeber.keyboard.press('Enter');
  await gastgeber.getByRole('button', { name: 'A gewählt ✓' }).waitFor({ timeout: 5000 });
  pruefe('Wahl: der eigene Knopf des Lehrergeräts zeigt „A gewählt ✓“', true);
  // The device that taps the last „Fertig ✓“ (the iPad of the child on turn, else the teacher's) gets the focus on „Geschafft!“.
  let tipper = gastgeber;
  let anderer = ipad2;
  for (let i = 0; i < 30 && (await gastgeber.getByRole('heading', { name: 'Geschafft! 🎉' }).count()) === 0; i += 1) {
    const ipadFertig = ipad2.getByRole('button', { name: 'Fertig ✓' });
    if ((await ipadFertig.count()) > 0 && (await ipadFertig.isEnabled())) {
      tipper = ipad2;
      anderer = gastgeber;
      await ipadFertig.click();
    } else {
      await gastgeber.getByRole('button', { name: /^(Weiter ▶|Fertig ✓)$/ }).click();
    }
    await gastgeber.waitForTimeout(400);
  }
  await ipad2.getByRole('heading', { name: 'Geschafft! 🎉' }).waitFor({ timeout: 5000 });
  await gastgeber.waitForTimeout(300);
  const aktiv = (seite) => seite.evaluate(() => `${document.activeElement?.tagName}|${document.activeElement?.textContent?.slice(0, 12)}`);
  const hostFokus = await aktiv(tipper);
  const ipadFokus = await aktiv(anderer);
  pruefe('Ende der gemeinsamen Runde: das Gerät mit dem eigenen „Fertig ✓“ (' + (tipper === ipad2 ? 'iPad 2' : 'Lehrergerät') + ') hat den Fokus auf „Geschafft!“', hostFokus.startsWith('H2|Geschafft'), hostFokus);
  pruefe('Ende der gemeinsamen Runde: das andere Gerät (Fremdänderung) bekommt keinen Fokus geschenkt', !ipadFokus.startsWith('H2|'), ipadFokus);
  await ipad2.getByRole('button', { name: 'Zurück zu den Übungen' }).click();
  pruefe('Nach „Geschafft!“: iPad 2 geht zurück und arbeitet normal weiter',
    await ipad2.getByText('Dieses Gerät heißt jetzt „iPad 2“.').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);
  await gastgeber.getByLabel('iPad 1 macht mit', { exact: true }).check();
  pruefe('Aufgabe beendet: das Lehrergerät teilt wieder zu', await gastgeber.getByLabel('Level', { exact: true }).isVisible());
  await fussVerdeckt(gastgeber, ipad1, ipad2, pruefe);
  await rollenBeimBlaettern(gastgeber, ipad1, ipad2, pruefe);
  await paralleleAufgaben(gastgeber, ipad1, ipad2, pruefe);
  await wiederverbinden(gastgeber, ipad1, ipad2, pruefe);
  await neuLaden(gastgeber, ipad1, ipad2, pruefe);
}

/**
 * Keyboard Tab walk on a short screen (1024×480) in a conversation: the sticky bottom bar must never cover the control
 * that holds the focus (WCAG 2.4.11) — the card controls scroll above the bar.
 */
async function fussVerdeckt(gastgeber, ipad1, ipad2, pruefe) {
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Sprechen › Gespräche' });
  await gastgeber.getByLabel('Level', { exact: true }).selectOption({ index: 0 });
  await gastgeber.getByRole('button', { name: /^Für \d+ Kinder starten ▶$/ }).click();
  const geraete = [ipad1, ipad2];
  await gastgeber.waitForTimeout(1500);
  const dran = async () => {
    for (const p of geraete) if ((await p.getByText(/Du bist dran/).count()) > 0) return p;
    return gastgeber;
  };
  for (let i = 0; i < 3; i += 1) {
    const d = await dran();
    const sagen = d.getByRole('button', { name: /^A (wählen|sagen)$/ });
    await sagen.focus();
    await d.keyboard.press('Enter');
    await d.waitForTimeout(450);
    const weiter = d.getByRole('button', { name: /^Weiter ▶$/ });
    await weiter.focus();
    await d.keyboard.press('Enter');
    await d.waitForTimeout(450);
  }
  const d = await dran();
  await d.setViewportSize({ width: 1024, height: 480 });
  await d.evaluate(() => {
    const m = document.querySelector('main');
    m.scrollTop = 0;
    m.querySelector('button, a, input, select, [tabindex="0"]')?.focus();
  });
  const verdeckt = [];
  let tiefster = 0;
  for (let i = 0; i < 30; i += 1) {
    if (i > 0) await d.keyboard.press('Tab');
    await d.waitForTimeout(80);
    const v = await d.evaluate(() => {
      const e = document.activeElement;
      const f = document.querySelector('[data-testid=fuss]');
      if (!e || e === document.body || !f || f.contains(e)) return { v: '', y: 0 };
      const r = e.getBoundingClientRect();
      const fr = f.getBoundingClientRect();
      return { v: r.bottom > fr.top && r.top < fr.bottom ? (e.textContent ?? '').trim().slice(0, 20) : '', y: document.querySelector('main').scrollTop };
    });
    tiefster = Math.max(tiefster, v.y);
    if (v.v) verdeckt.push(v.v);
  }
  pruefe('Gemeinsame Runde (Gespräch), 1024×480: beim Tab-Gang liegt kein Steuerelement hinter der unteren Leiste', verdeckt.length === 0 && tiefster > 0, `verdeckt: ${verdeckt.join(' | ')}, tiefster Scroll: ${tiefster}`);
  await d.setViewportSize({ width: 820, height: 1180 });
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);
}

/**
 * Where the pages scroll when a card turns, on iPads held across. A step of an iPad takes nothing away from the teacher
 * („Weitere Aufgabe“, the order: regression, the page jumped to the top), yet shows the new card to one who only
 * watches; a conversation brings the answers of each turn into view above the bar (regression: they lay below it).
 */
async function rollenBeimBlaettern(gastgeber, ipad1, ipad2, pruefe) {
  const quer = (hoehe) => Promise.all([gastgeber, ipad1, ipad2].map((s) => s.setViewportSize({ width: 1080, height: hoehe })));
  const rollstand = () => gastgeber.evaluate(() => Math.round(document.querySelector('main').scrollTop));
  const rollen = async (y) => {
    await gastgeber.evaluate((n) => document.querySelector('main').scrollTo(0, n), y);
    await gastgeber.waitForTimeout(100);
    return rollstand();
  };
  const oben = (knopf) => knopf.evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const blaettern = async (seite) => {
    await seite.getByRole('button', { name: 'Weiter ▶' }).click();
    await gastgeber.waitForTimeout(800); // the state travels, a smooth scroll ends
  };
  const reiter = (n) => gastgeber.getByRole('group', { name: 'Aufgaben' }).getByRole('button', { name: new RegExp(`^Aufgabe ${n}:`) });
  await quer(736);
  await gastgeber.getByLabel('iPad 2 macht mit', { exact: true }).uncheck();
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Zeitformen' });
  const zuhoeren = gastgeber.getByLabel(/Erst zuhören/);
  if (await zuhoeren.isChecked()) await zuhoeren.uncheck();
  await gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ }).click();
  await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 });

  await gastgeber.getByRole('button', { name: '＋ Weitere Aufgabe' }).click();
  const starten = gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ });
  await starten.scrollIntoViewIfNeeded();
  await gastgeber.getByLabel('Übung', { exact: true }).focus();
  await gastgeber.waitForTimeout(200);
  const feld = [await rollstand(), await oben(starten)];
  await blaettern(ipad1);
  const feldNachher = [await rollstand(), await oben(starten)];
  pruefe('iPad blättert, während das Lehrergerät eine weitere Aufgabe zuteilt: der Knopf bleibt, wo er war',
    feld[0] > 100 && feld[1] === feldNachher[1] && (await gastgeber.evaluate(() => document.activeElement?.tagName)) === 'SELECT', `${feld} → ${feldNachher}`);
  await blaettern(gastgeber);
  const karte = await gastgeber.getByText(/· 3 von \d+/).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  pruefe('Eigenes „Weiter ▶“ bei offenem „Weitere Aufgabe“: die Karte steht oben im Bild', karte >= 0 && karte < 80, `y ${karte}`);
  await gastgeber.getByRole('button', { name: '＋ Weitere Aufgabe' }).click();

  const spaeter = gastgeber.getByRole('button', { name: / später$/ }).first();
  await rollen(9999);
  const pfeil = [await rollstand(), await oben(spaeter)];
  await blaettern(ipad1);
  const pfeilNachher = [await rollstand(), await oben(spaeter)];
  pruefe('iPad blättert, während das Lehrergerät bei „Reihenfolge ab der nächsten Karte“ ist: ↓ bleibt unter dem Finger',
    pfeil[0] > 0 && Math.abs(pfeil[1] - pfeilNachher[1]) <= 1, `${pfeil} → ${pfeilNachher}`);
  await blaettern(gastgeber);
  pruefe('Eigenes „Weiter ▶“ von dort: die neue Karte beginnt oben', (await rollstand()) === 0, `${await rollstand()}`);
  await quer(480);
  const gelesen = await rollen(110);
  await blaettern(ipad1);
  pruefe('Das Lehrergerät schaut nur zu (Karte angerollt), das iPad blättert: die neue Karte beginnt oben',
    gelesen > 0 && (await rollstand()) === 0, `${gelesen} → ${await rollstand()}`);
  await quer(736);

  // Task 2, a conversation on iPad 2.
  await gastgeber.getByRole('button', { name: '＋ Weitere Aufgabe' }).click();
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Sprechen › Gespräche' });
  await gastgeber.getByLabel('Level', { exact: true }).selectOption({ index: 1 });
  await starten.click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });
  /** The answers not wholly in view above the bar; at least two are asked for. */
  const verdeckt = (seite) => seite.evaluate(() => {
    const leiste = document.querySelector('[data-testid=fuss]').getBoundingClientRect().top;
    const antworten = [...document.querySelectorAll('main [role=group][aria-label^="Antwort "]')];
    const fehlt = antworten.filter((e) => e.getBoundingClientRect().top < 0 || e.getBoundingClientRect().bottom > leiste).map((e) => e.getAttribute('aria-label'));
    return antworten.length < 2 ? ['zu wenige Antworten'] : fehlt;
  });
  const fehlt = [];
  for (let i = 0; i < 5; i += 1) {
    await ipad2.waitForTimeout(500);
    fehlt.push(...(await verdeckt(ipad2)).map((x) => `iPad 2, Zeile ${i + 1}: ${x}`), ...(await verdeckt(gastgeber)).map((x) => `Lehrergerät, Zeile ${i + 1}: ${x}`));
    if (i === 4) break;
    await ipad2.getByRole('button', { name: /^A sagen$/ }).click();
    await blaettern(ipad2);
  }
  pruefe('Gespräch quer (1080×736), 5 Zeilen: die Antworten stehen jedes Mal ganz über der unteren Leiste – iPad und Lehrergerät', fehlt.length === 0, fehlt.join(' | '));
  const gelesenOben = await rollen(0);
  await blaettern(ipad1);
  pruefe('Eine Aufgabe, deren Reiter nicht offen ist, blättert: die Seite des Lehrergeräts rollt nicht', gelesenOben === 0 && (await rollstand()) === 0, `${await rollstand()}`);
  await reiter(1).click();
  await rollen(9999);
  await reiter(2).evaluate((e) => e.click()); // no scrolling by the click itself
  await gastgeber.waitForTimeout(800);
  const nachReiter = await verdeckt(gastgeber);
  pruefe('Reiter gewechselt zum Gespräch: die Antworten der jetzigen Zeile sind im Bild', nachReiter.length === 0, nachReiter.join(' | '));
  await Promise.all([gastgeber, ipad1, ipad2].map((s) => s.setViewportSize({ width: 820, height: 1180 })));
  for (let i = 0; i < 2; i += 1) {
    await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
    await gastgeber.waitForTimeout(1000); // the button rests for a moment after a task ended
  }
  await zuteilenBereit(gastgeber);
  await gastgeber.getByLabel('iPad 2 macht mit', { exact: true }).check();
}

/**
 * After „Aufgabe beenden“ the teacher's device shows „Einladen“ again: the page is mounted anew, starts the camera
 * (or is refused it) and makes a fresh invitation — gathering its addresses takes up to 4 s (SAMMELN_MS, io/netz.ts).
 * Each of these moves „Geräte und Kinder“ and „Aufgabe zuteilen“ below them, the QR code by several hundred pixels,
 * while „Level“ is already there. A click whose target moves between Playwright's hit check and its mousedown/mouseup
 * lands on whatever lies there now: the box keeps its state („Clicking the checkbox did not change its state“, WebKit).
 * Waits for the invitation, then until the section stands still.
 */
async function zuteilenBereit(gastgeber) {
  await gastgeber.getByLabel('Level', { exact: true }).waitFor({ timeout: 5000 });
  await gastgeber.getByText(/^Einladung für das \d+\. iPad$/).waitFor({ timeout: 10000 });
  await stehtStill(gastgeber.getByRole('region', { name: 'Übung für alle' }));
}

/** The app's newest peer connection on this page is connected — and it is not the one before `seit`. */
const neuVerbunden = (seite, seit, timeout = 20000) =>
  seite
    .waitForFunction(
      (n) => window.__verbindungen.length > n && window.__verbindungen.at(-1).connectionState === 'connected',
      seit,
      { timeout },
    )
    .then(() => true, () => false);

/**
 * Back without the two codes after a lost connection: (a) iPad 1's connection ends as when iPadOS suspends
 * the page — it is back by itself; (b) iPad 2 reloads — back without a scan; (c) the teacher's device reloads —
 * the iPads' stored places are dead, they say so within seconds, the teacher's „Einladen“ shows „iPad 1 wieder
 * aufnehmen“ and each iPad opens its code (as the camera app does) and is back without showing an answer.
 */
async function wiederverbinden(gastgeber, ipad1, ipad2, pruefe) {
  const zustimmen = (d) => void d.accept().catch(() => undefined);
  for (const seite of [gastgeber, ipad1, ipad2]) seite.on('dialog', zustimmen);
  const rueckweg = (seite) => seite.evaluate(() => localStorage.getItem('englisch-stunde-rueckweg'));
  const geraetVon = (kind) => gastgeber.getByLabel(`Gerät von ${kind}`, { exact: true }).inputValue();

  // (a) The connection drops: the test closes iPad 1's peer connection; the page notices on its own events or,
  // as after a suspended page, when it is visible again.
  const wegVorher = await rueckweg(ipad1);
  pruefe('Verbunden heißt: das iPad hat seinen Rückweg (Platz vom Lehrergerät)', wegVorher !== null);
  const zahl1 = await ipad1.evaluate(() => window.__verbindungen.length);
  // R86-T2: the teacher's focus rests on „Ping senden“ of iPad 1's card; the connection ends and comes back without a
  // press (the button is disabled, the card's controls change): the focus must not fall to the top of the page.
  const ping1 = gastgeber.getByRole('group', { name: 'Verbindung: iPad 1' }).getByRole('button', { name: 'Ping senden' });
  await ping1.focus();
  await gastgeber.waitForTimeout(1100); // past the focus rescue's second: no press of ours is in play
  await ipad1.evaluate(() => {
    for (const pc of window.__verbindungen) pc.close();
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const zurueck1 = await neuVerbunden(ipad1, zahl1);
  const gemeldet1 = zurueck1 && (await gastgeber.getByText(/Verbunden mit iPad 1 ✓/).waitFor({ timeout: 10000 }).then(() => true, () => false));
  await gastgeber.waitForTimeout(400);
  const kartenFokus = await fokusOrt(gastgeber);
  pruefe('Verbindung weg und von selbst zurück: der Fokus des Lehrergeräts bleibt bei iPad 1 (Karte oder „Ping senden“), nicht auf der Seite',
    kartenFokus === 'DIV|Verbindung: iPad 1' || kartenFokus === 'BUTTON|Ping senden', kartenFokus);
  pruefe('Verbindung weg: iPad 1 ist von selbst zurück, ohne Code',
    gemeldet1
    && (await ipad1.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 5000 }).then(() => true, () => false))
    && (await ipad1.getByRole('img', { name: 'Antwort' }).count()) === 0);
  pruefe('… derselbe Platz: kein iPad 3, Mia und Lea sitzen weiter an iPad 1',
    (await gastgeber.getByText(/iPad 3/).count()) === 0 && (await geraetVon('Mia')) === 'ipad-1' && (await geraetVon('Lea')) === 'ipad-1');
  const wegNeu = await ipad1.waitForFunction((alt) => {
    const jetzt = localStorage.getItem('englisch-stunde-rueckweg');
    return jetzt !== null && jetzt !== alt;
  }, wegVorher, { timeout: 10000 }).then(() => true, () => false);
  pruefe('… und gleich einen neuen Rückweg (ein Platz gilt nur einmal)', wegNeu);

  // (b) iPad 2 reloads: it takes its stored place by itself — „Wieder in die Stunde?“ at most for a moment.
  pruefe('iPad 2 hat seinen Rückweg', (await rueckweg(ipad2)) !== null);
  await ipad2.reload();
  const zurueck2 = await neuVerbunden(ipad2, 0);
  const gemeldet2 = zurueck2 && (await gastgeber.getByText(/Verbunden mit iPad 2 ✓/).waitFor({ timeout: 10000 }).then(() => true, () => false));
  const frei2 = await ipad2.getByRole('heading', { name: 'Wieder in die Stunde?' }).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false);
  pruefe('iPad 2 lädt neu: ohne Scan wieder in der Stunde (die Räder, kein „Wieder in die Stunde?“)',
    gemeldet2 && frei2 && (await ipad2.getByRole('button', { name: 'Per QR aufnehmen' }).count()) === 1);
  pruefe('… wieder „iPad 2“, Tom und Ben sitzen weiter dort, kein iPad 3',
    (await ipad2.evaluate(() => JSON.parse(localStorage.getItem('englisch-stunde-geraet') ?? '{}').name)) === 'iPad 2'
    && (await geraetVon('Tom')) === 'ipad-2' && (await geraetVon('Ben')) === 'ipad-2'
    && (await gastgeber.getByText(/iPad 3/).count()) === 0);

  // (b2) The host renames a child while iPad 2 is away: coming back, the host's state is right — the iPad's stored
  // names must not bring the old name back and unseat the renamed child (regression).
  await ipad2.waitForFunction(() => localStorage.getItem('englisch-stunde-rueckweg') !== null, null, { timeout: 10000 });
  const adresse2 = ipad2.url();
  await ipad2.goto('about:blank');
  const benennen = async (alt, neu) => {
    const feld = gastgeber.getByLabel(`Name von ${alt}`, { exact: true });
    await feld.fill(neu);
    await feld.press('Enter');
    await gastgeber.getByLabel(`Name von ${neu}`, { exact: true }).waitFor({ timeout: 5000 });
  };
  await benennen('Ben', 'Benno');
  await ipad2.goto(adresse2);
  const uebernommen = (await neuVerbunden(ipad2, 0))
    && (await ipad2.waitForFunction(() => (localStorage.getItem('englisch-namen') ?? '').includes('Benno'), null, { timeout: 10000 }).then(() => true, () => false));
  await gastgeber.waitForTimeout(1000);
  pruefe('Umbenannt, während iPad 2 weg war: es kommt mit dem neuen Namen zurück, der alte entsteht nicht neu',
    uebernommen && (await geraetVon('Benno')) === 'ipad-2' && (await gastgeber.getByLabel('Name von Ben', { exact: true }).count()) === 0);
  if (uebernommen) await benennen('Benno', 'Ben');

  // (b3) An iPad swaps the name of its child with the highest id (the teacher just added „Zed“) in „Namen ändern“:
  // the teacher's field shows the new name and a Tab through it sends nothing back (the field once kept the old
  // name when the child's id came back; the pure rule is tested in stunde.test.ts, this checks what the teacher sees).
  const neuesKind3 = gastgeber.getByLabel('Neues Kind an iPad 2', { exact: true });
  await neuesKind3.fill('Zed');
  await neuesKind3.press('Enter');
  await gastgeber.getByLabel('Name von Zed', { exact: true }).waitFor({ timeout: 5000 });
  await ipad2.getByText(/Zed/).first().waitFor({ timeout: 5000 }).catch(() => {});
  await ipad2.getByRole('button', { name: 'Schreiben · Lesen' }).click();
  await ipad2.getByRole('button', { name: 'Namen ändern' }).click();
  await ipad2.waitForTimeout(450); // ✕ refuses a tap within 350 ms of „Namen ändern“ (double tap)
  await ipad2.getByRole('button', { name: 'Zed entfernen' }).click();
  await ipad2.getByLabel('Name', { exact: true }).fill('Zoe');
  await ipad2.getByRole('button', { name: 'Dazu' }).click();
  await ipad2.getByRole('button', { name: /Los geht's/ }).click();
  await ipad2.waitForTimeout(450);
  await ipad2.getByRole('button', { name: /Zurück/ }).last().click();
  const zoe = gastgeber.getByLabel('Name von Zoe', { exact: true });
  const zoeDa = await zoe.waitFor({ timeout: 10000 }).then(() => true, () => false);
  const zoeWert = zoeDa ? await zoe.inputValue() : '';
  if (zoeDa) {
    await zoe.focus();
    await gastgeber.keyboard.press('Tab');
    await gastgeber.waitForTimeout(1000);
  }
  pruefe('iPad tauscht den Namen seines jüngsten Kindes: das Namensfeld des Lehrergeräts zeigt ihn, ein Tab darüber benennt nicht zurück',
    zoeDa && zoeWert === 'Zoe' && (await zoe.inputValue()) === 'Zoe' && (await gastgeber.getByLabel('Name von Zed', { exact: true }).count()) === 0
    && (await ipad2.evaluate(() => localStorage.getItem('englisch-namen') ?? '')).includes('Zoe'),
    `da=${zoeDa} wert=${zoeWert}`);
  if (zoeDa) {
    await gastgeber.getByRole('button', { name: 'Zoe aus der Stunde nehmen' }).click();
    await gastgeber.getByLabel('Name von Zoe', { exact: true }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  }

  // (b4) A committed rename keeps the row mounted: focus stays where the teacher put it (the row was once keyed by
  // id and name, so Enter dropped focus to the body and a tap on the Gerät select after typing was lost).
  {
    const neuesKind4 = gastgeber.getByLabel('Neues Kind an iPad 2', { exact: true });
    await neuesKind4.fill('Kai');
    await neuesKind4.press('Enter');
    const kai = gastgeber.getByLabel('Name von Kai', { exact: true });
    await kai.waitFor({ timeout: 5000 });
    const fokus = () => gastgeber.evaluate(() => ({ tag: document.activeElement?.tagName ?? '', label: document.activeElement?.getAttribute('aria-label') ?? '' }));
    await kai.fill('Karl');
    await kai.press('Enter');
    await gastgeber.getByLabel('Name von Karl', { exact: true }).waitFor({ timeout: 5000 });
    const nachEnter = await fokus();
    pruefe('Enter im Namensfeld: der Fokus bleibt im Feld, das nun den neuen Namen trägt', nachEnter.tag === 'INPUT' && nachEnter.label === 'Name von Karl', JSON.stringify(nachEnter));
    const karl = gastgeber.getByLabel('Name von Karl', { exact: true });
    await karl.fill('Kim');
    await gastgeber.keyboard.press('Tab');
    await gastgeber.getByLabel('Name von Kim', { exact: true }).waitFor({ timeout: 5000 });
    const nachTab = await fokus();
    pruefe('Tab aus dem Namensfeld: der Fokus liegt auf dem nächsten Bedienelement (dem Gerät), nicht auf der Seite', nachTab.tag === 'SELECT' && nachTab.label === 'Gerät von Kim', JSON.stringify(nachTab));
    const kim = gastgeber.getByLabel('Name von Kim', { exact: true });
    await kim.fill('Kurt');
    await gastgeber.getByLabel('Gerät von Kim', { exact: true }).click();
    await gastgeber.getByLabel('Name von Kurt', { exact: true }).waitFor({ timeout: 5000 });
    const nachTipp = await fokus();
    pruefe('Tippen auf das Gerät nach dem Tippen eines Namens: der Name gilt und das Gerät hat den Fokus (kein zweites Tippen nötig)',
      nachTipp.tag === 'SELECT' && nachTipp.label === 'Gerät von Kurt', JSON.stringify(nachTipp));
    await gastgeber.keyboard.press('Escape');
    // Moving a child to another iPad or to "kein Gerät" moves its row to another container: focus stays on its select.
    const geraetKurt = gastgeber.getByLabel('Gerät von Kurt', { exact: true });
    for (const [ziel, text] of [['ipad-1', 'anderes iPad'], ['', 'kein Gerät'], ['ipad-2', 'zurück ans iPad']]) {
      await geraetKurt.selectOption(ziel);
      await gastgeber.waitForTimeout(300);
      const f = await fokus();
      pruefe(`Kind auf ${text} gesetzt: der Fokus bleibt auf dem Gerät-Feld des Kindes`, f.tag === 'SELECT' && f.label === 'Gerät von Kurt', JSON.stringify(f));
    }
    // A name with a trailing space is stored without it: the field shows the stored name and keeps focus.
    const kurtFeld = gastgeber.getByLabel('Name von Kurt', { exact: true });
    await kurtFeld.fill('Kurt ');
    await kurtFeld.press('Enter');
    await gastgeber.waitForTimeout(300);
    pruefe('Name mit Leerzeichen am Ende: das Feld zeigt den gespeicherten Namen und behält den Fokus',
      (await kurtFeld.inputValue()) === 'Kurt' && (await fokus()).label === 'Name von Kurt');
    // The name changes from elsewhere (an iPad swaps it): the field shows it and a blur sends nothing back.
    await ipad2.getByRole('button', { name: 'Schreiben · Lesen' }).click();
    await ipad2.getByRole('button', { name: 'Namen ändern' }).click();
    await ipad2.waitForTimeout(450); // ✕ refuses a tap within 350 ms of „Namen ändern“ (double tap)
    await ipad2.getByRole('button', { name: 'Kurt entfernen' }).click();
    await ipad2.getByLabel('Name', { exact: true }).fill('Udo');
    await ipad2.getByRole('button', { name: 'Dazu' }).click();
    await ipad2.getByRole('button', { name: /Los geht's/ }).click();
    await ipad2.waitForTimeout(450);
    await ipad2.getByRole('button', { name: /Zurück/ }).last().click();
    const udo = gastgeber.getByLabel('Name von Udo', { exact: true });
    const udoDa = await udo.waitFor({ timeout: 10000 }).then(() => true, () => false);
    if (udoDa) {
      await udo.focus();
      await gastgeber.keyboard.press('Tab');
      await gastgeber.waitForTimeout(1000);
    }
    pruefe('Name von außen geändert: das Feld zeigt den neuen Namen und ein Tab darüber benennt nicht zurück',
      udoDa && (await udo.inputValue()) === 'Udo' && (await gastgeber.getByLabel('Name von Kurt', { exact: true }).count()) === 0);
    if (udoDa) {
      await gastgeber.getByRole('button', { name: 'Udo aus der Stunde nehmen' }).click();
      await udo.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    }
  }

  // (b5) „✕ aus der Stunde nehmen“ sends at once: Enter on it must not move the focus to the next child's ✕
  // (a second Enter would remove that child too) nor drop it to the page.
  {
    const neuesKind5 = gastgeber.getByLabel('Neues Kind an iPad 2', { exact: true });
    for (const n of ['Ada', 'Bo', 'Cy']) {
      await neuesKind5.fill(n);
      await neuesKind5.press('Enter');
      await gastgeber.getByLabel(`Name von ${n}`, { exact: true }).waitFor({ timeout: 5000 });
    }
    await ohneDoppelteNamen(pruefe, 'Geräte und Kinder: „Dazu“ sitzt je iPad in einer benannten Gruppe', gastgeber, 'section[aria-label="Geräte und Kinder"]');
    await gastgeber.waitForTimeout(450); // a removal within 350 ms of the one before (Udo) is taken for a double tap
    await gastgeber.getByRole('button', { name: 'Ada aus der Stunde nehmen' }).focus();
    await gastgeber.keyboard.press('Enter');
    await gastgeber.getByLabel('Name von Ada', { exact: true }).waitFor({ state: 'detached', timeout: 5000 });
    await gastgeber.waitForTimeout(500);
    const f5 = await gastgeber.evaluate(() => ({ tag: document.activeElement?.tagName ?? '', label: document.activeElement?.getAttribute('aria-label') ?? '', text: document.activeElement?.textContent ?? '' }));
    pruefe('Enter auf „✕ aus der Stunde nehmen“: der Fokus liegt weder auf dem ✕ des nächsten Kindes noch auf der Seite (sondern auf „Dazu“ desselben iPads)',
      !/aus der Stunde nehmen/.test(f5.label) && f5.tag !== 'BODY' && f5.text === 'Dazu', JSON.stringify(f5));
    // After a removal the next child's ✕ moves under the finger: a double tap removes one child, not two.
    await gastgeber.waitForTimeout(450);
    await gastgeber.getByRole('button', { name: 'Bo aus der Stunde nehmen' }).dblclick();
    await gastgeber.getByLabel('Name von Bo', { exact: true }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    await gastgeber.waitForTimeout(450);
    pruefe('Doppeltipp auf „✕ aus der Stunde nehmen“ nimmt genau ein Kind heraus',
      (await gastgeber.getByLabel('Name von Bo', { exact: true }).count()) === 0 && (await gastgeber.getByLabel('Name von Cy', { exact: true }).count()) === 1);
    const cy = gastgeber.getByRole('button', { name: 'Cy aus der Stunde nehmen' });
    if (await cy.count()) await cy.click();
    await gastgeber.getByLabel('Name von Cy', { exact: true }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    // A child without a device has no „Dazu“ beside it: the focus went on to „Für … starten ▶“, and the next Enter
    // started a task on the iPads.
    for (const n of ['Uli', 'Vera']) {
      await neuesKind5.fill(n);
      await neuesKind5.press('Enter');
      await gastgeber.getByLabel(`Gerät von ${n}`, { exact: true }).selectOption('');
    }
    await gastgeber.getByText('Ohne Gerät', { exact: true }).waitFor({ timeout: 5000 });
    for (const n of ['Uli', 'Vera']) {
      await gastgeber.waitForTimeout(450);
      await gastgeber.getByRole('button', { name: `${n} aus der Stunde nehmen` }).focus();
      await gastgeber.keyboard.press('Enter');
      await gastgeber.getByLabel(`Name von ${n}`, { exact: true }).waitFor({ state: 'detached', timeout: 5000 });
      await gastgeber.waitForTimeout(500);
      const im = await gastgeber.evaluate(() => [!!document.activeElement?.closest('[aria-label="Geräte und Kinder"]'), document.activeElement?.textContent ?? '']);
      await gastgeber.keyboard.press('Enter');
      await gastgeber.waitForTimeout(500);
      pruefe(`„✕“ an einem Kind ohne Gerät (${n}): der Fokus bleibt in „Geräte und Kinder“, das nächste Enter startet keine Aufgabe`,
        im[0] === true && (await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).count()) === 0, im[1]);
    }
  }

  // (c) The teacher's device reloads: the places the iPads keep are gone with its page.
  const vorher1 = await ipad1.evaluate(() => window.__verbindungen.length);
  await gastgeber.reload();
  const beginn = Date.now();
  // It really tries (a new peer connection on iPad 1) before it says „Wieder beitreten“ (the
  // button alone shows whenever the iPad is out, tried or not).
  const versucht = await ipad1.waitForFunction((n) => window.__verbindungen.length > n, vorher1, { timeout: 20000 }).then(() => true, () => false);
  const gemerkt = await ipad1.getByRole('button', { name: 'Wieder beitreten' }).waitFor({ timeout: 20000 }).then(() => true, () => false);
  pruefe('Lehrergerät neu geladen: iPad 1 versucht es von selbst, sagt dann „Wieder beitreten“', versucht && gemerkt, `${Math.round((Date.now() - beginn) / 1000)} s`);
  await ipad2.getByRole('heading', { name: 'Wieder in die Stunde?' }).waitFor({ timeout: 10000 });
  {
    const taFehl = await ohneDoppeltipp(ipad2);
    pruefe('„Wieder in die Stunde?“: Doppeltipp-Zoom aus bis zum Scroll-Container', taFehl.length === 0, taFehl.join(' | '));
  }
  const schritte = await ipad2.getByRole('button', { name: 'Code scannen' }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  pruefe('… iPad 2: „Wieder in die Stunde?“ mit „Code scannen“ und dem Hinweis auf „iPad 2 wieder aufnehmen“',
    schritte && (await ipad2.getByText('„iPad 2 wieder aufnehmen“', { exact: false }).count()) > 0);
  if (schritte) {
    // R86-T3: back online, the iPad tries its way back by itself: its buttons go while it tries and come back when the
    // try fails. A focus on „Code scannen“ must stay on the page's content, not fall to the top.
    await ipad2.getByRole('button', { name: 'Code scannen' }).focus();
    await ipad2.waitForTimeout(2500); // an event starts a try at most every 2 s, and the rescue of a press is over
    await ipad2.evaluate(() => window.dispatchEvent(new Event('online')));
    const versuchtWieder = await ipad2.getByText('Verbinde wieder mit dem Lehrergerät …').waitFor({ timeout: 5000 }).then(() => true, () => false);
    await ipad2.waitForTimeout(300);
    const waehrend = await fokusOrt(ipad2);
    await ipad2.getByRole('button', { name: 'Code scannen' }).waitFor({ timeout: 30000 }).catch(() => {});
    await ipad2.waitForTimeout(300);
    const danach = await fokusOrt(ipad2);
    pruefe('„Wieder in die Stunde?“: ein Versuch von selbst (wieder online) – der Fokus fällt weder währenddessen noch danach an den Seitenanfang',
      versuchtWieder && !waehrend.startsWith('BODY|') && !danach.startsWith('BODY|'), `versucht: ${versuchtWieder}, währenddessen: ${waehrend}, danach: ${danach}`);
  }
  // Its connection ended without a reload (its entry is kept as ended): „Code scannen“ still opens the camera at
  // once, not the „Wieder beitreten“ panel of the join page. A runner without a camera device (Windows) refuses it
  // at once: then the camera's own error stands there instead of the hint — the camera was tried either way.
  if (schritte) {
    await ipad2.getByRole('button', { name: 'Code scannen' }).click();
    const hinweis = ipad2.getByText('Die Kamera auf den Code des Lehrergeräts halten.');
    const kameraFehler = ipad2.getByText('Alternativ den Code mit der Kamera-App des iPads scannen.', { exact: false });
    const panel = ipad2.getByRole('button', { name: 'Wieder beitreten' });
    await hinweis.or(kameraFehler).or(panel).first().waitFor({ timeout: 5000 }).catch(() => {});
    const gesehen = {
      hinweis: await hinweis.count(),
      kameraFehler: await kameraFehler.count(),
      wiederBeitreten: await panel.count(),
      h1: (await ipad2.locator('h1').allTextContents()).join('|'),
    };
    pruefe('… iPad 2 (Verbindung ohne Neuladen beendet): „Code scannen“ öffnet gleich die Kamera, kein „Wieder beitreten“',
      gesehen.hinweis + gesehen.kameraFehler > 0 && gesehen.wiederBeitreten === 0, JSON.stringify(gesehen));
  }
  await gastgeber.waitForTimeout(500);
  const nabe = await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await gastgeber.mouse.click(nabe.x + nabe.width / 2, nabe.y + nabe.height / 2);
  const links = {};
  for (const [id, name] of [['ipad-1', 'iPad 1'], ['ipad-2', 'iPad 2']]) {
    const feld = gastgeber.getByTestId(`wieder-link-${id}`);
    const da = await feld.waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false);
    pruefe(`Lehrergerät: „${name} wieder aufnehmen“ als Code`, da && (await gastgeber.getByRole('img', { name: `${name} wieder aufnehmen` }).count()) === 1);
    if (da) links[id] = await feld.inputValue();
  }
  if (!links['ipad-1'] || !links['ipad-2']) return;
  // The text fields of the rejoin codes (inside „Code als Text“) have a name too.
  await gastgeber.locator('details').evaluateAll((els) => els.forEach((e) => (e.open = true)));
  const wiederNamenlos = await ohneName(gastgeber);
  pruefe('Wieder aufnehmen: jedes Bedienelement hat einen Namen, auch die Textfelder der Codes', wiederNamenlos.length === 0, wiederNamenlos.join(' | '));
  // A code for the other iPad says so at once — before any network, so that iPad's place stays unspent.
  await ipad1.goto('about:blank');
  await ipad1.goto(links['ipad-2']);
  const fremd = await ipad1.getByText('Dieser Code ist für ein anderes iPad', { exact: false }).waitFor({ timeout: 10000 }).then(() => true, () => false);
  pruefe('Der Code von iPad 2 auf iPad 1: „Dieser Code ist für ein anderes iPad …“, keine Verbindung',
    fremd && (await ipad1.evaluate(() => window.__verbindungen.length)) === 0);
  for (const [ipad, id, name] of [[ipad1, 'ipad-1', 'iPad 1'], [ipad2, 'ipad-2', 'iPad 2']]) {
    await ipad.goto('about:blank');
    await ipad.goto(links[id]); // as the camera app opens it: no tap, no answer
    const zurueck = await neuVerbunden(ipad, 0);
    pruefe(`${name} öffnet seinen Code: wieder verbunden, ohne Antwort-Code`,
      zurueck
      && (await gastgeber.getByText(new RegExp(`Verbunden mit ${name} ✓`)).waitFor({ timeout: 10000 }).then(() => true, () => false))
      && (await ipad.getByText(`Dieses Gerät heißt jetzt „${name}“.`).waitFor({ timeout: 5000 }).then(() => true, () => false))
      && (await ipad.getByTestId('antwort-text').count()) === 0);
  }
  pruefe('Nach dem Neuladen des Lehrergeräts: jedes iPad auf seinem Platz, kein iPad 3',
    (await geraetVon('Mia')) === 'ipad-1' && (await geraetVon('Tom')) === 'ipad-2' && (await gastgeber.getByText(/iPad 3/).count()) === 0);
  for (const seite of [gastgeber, ipad1, ipad2]) seite.off('dialog', zustimmen);
}

/** Where the focus is: tag and name (aria-label, else text), e.g. „DIV|Verbindung: iPad 1“ or „BODY|…“. */
const fokusOrt = (seite) => seite.evaluate(() => {
  const e = document.activeElement;
  return `${e?.tagName ?? ''}|${(e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim().slice(0, 40)}`;
});

/** Whether the line „Jetzt liest: Mia“ at the bottom of a shared round is inside the screen, without scrolling. */
const werDranImBild = (seite) =>
  seite.getByTestId('wer-dran').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { imBild: r.top >= 0 && r.bottom <= window.innerHeight, text: el.textContent ?? '', hoch: document.querySelector('main')?.scrollHeight ?? 0 };
  });

/**
 * Two tasks side by side — a story on iPad 1, a conversation on
 * iPad 2 — with the name of who is dran always at the bottom; then the teacher moves a child up in the order and gives a
 * card to another child; then a task in which the children grab the text („Ich lese!“). Before: Mia and Lea at
 * iPad 1, Tom and Ben at iPad 2, the host on „Aufgabe zuteilen“ with every child ticked.
 */
async function paralleleAufgaben(gastgeber, ipad1, ipad2, pruefe) {
  // Task 1 for iPad 1: a story, without „Erst zuhören“.
  await gastgeber.getByLabel('iPad 2 macht mit', { exact: true }).uncheck();
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  await gastgeber.getByLabel(/Erst zuhören/).uncheck();
  await gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ }).click();
  await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 });
  // Task 2 for iPad 2, from the running round: a conversation.
  await gastgeber.getByRole('button', { name: '＋ Weitere Aufgabe' }).click();
  await gastgeber.getByText('macht Aufgabe 1').waitFor({ timeout: 5000 });
  pruefe('Weitere Aufgabe: iPad 1 „macht Aufgabe 1“, seine Kinder nicht wählbar',
    await gastgeber.getByLabel('Mia macht mit', { exact: true }).isDisabled());
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Sprechen › Gespräche' });
  await gastgeber.getByRole('button', { name: /^Für 2 Kinder starten ▶$/ }).click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });
  const reiter = gastgeber.getByRole('group', { name: 'Aufgaben' });
  pruefe('Zwei Aufgaben parallel: iPad 1 liest die Geschichte, iPad 2 spricht das Gespräch, zwei Reiter am Lehrergerät',
    (await ipad1.getByText('Du bist dran, Mia!').isVisible())
    && (await reiter.getByRole('button', { name: 'Aufgabe 1: Geschichten · iPad 1' }).isVisible())
    && (await reiter.getByRole('button', { name: 'Aufgabe 2: Gespräche · iPad 2' }).getAttribute('aria-pressed')) === 'true'
    && (await gastgeber.getByText('Tom spricht').isVisible()));
  // A few lines of the conversation on a lower screen (a phone, an iPad held across): the bubbles grow past the
  // bottom, the name of who is dran stays there, in sight.
  for (const seite of [ipad2, gastgeber]) await seite.setViewportSize({ width: 820, height: 640 });
  await ipad2.getByRole('button', { name: '📖 Text zeigen' }).click();
  const sprung = [];
  for (let i = 0; i < 5 && (await ipad2.getByRole('button', { name: /^A sagen$/ }).count()) > 0; i += 1) {
    await ipad2.getByRole('button', { name: /^A sagen$/ }).click();
    await ipad2.getByRole('button', { name: /^(Weiter ▶|Fertig ✓)$/ }).click();
    await ipad2.getByRole('button', { name: /^A sagen$/ }).or(ipad2.getByText('Geschafft! 🎉')).first().waitFor({ timeout: 5000 });
    await ipad2.waitForTimeout(400);
    sprung.push(await ipad2.evaluate(() => ({
      fuss: document.activeElement?.getAttribute('data-fuss') ?? document.activeElement?.tagName,
      weiterGesperrt: document.querySelector('button[data-fuss="weiter"]')?.disabled ?? null,
    })));
  }
  // After „Weiter ▶“ onto a card with a choice („Erst wählen“) the focus never lands on „◀ Zurück“: the next Enter would go back.
  pruefe('Gespräch: nach „Weiter ▶“ auf eine Wahl-Karte liegt der Fokus nie auf „◀ Zurück“ (je Durchgang)',
    sprung.length >= 2 && sprung.every((x) => x.fuss !== 'zurueck') && sprung.some((x) => x.weiterGesperrt === true), JSON.stringify(sprung));
  pruefe('Gespräch (gemeinsame Runde): „Text zeigen“ gilt auf diesem iPad auch für die nächsten Schritte',
    (await ipad2.getByRole('button', { name: 'Text zeigen', exact: true }).count()) === 0
    && (await ipad2.getByRole('button', { name: '👂 Nur hören' }).count()) === 1);
  const unten = await werDranImBild(ipad2);
  const untenHost = await werDranImBild(gastgeber);
  pruefe('Gespräch: „Jetzt spricht: …“ steht unten im Bild, auch wenn die Seite länger ist – auf dem iPad und am Lehrergerät',
    unten.imBild && unten.hoch > 640 && /^Jetzt spricht: (Tom|Ben)/.test(unten.text) && untenHost.imBild && untenHost.text.startsWith('Jetzt spricht:'),
    `iPad: „${unten.text}“, Seite ${unten.hoch} px auf 640 px`);
  for (const seite of [ipad2, gastgeber]) await seite.setViewportSize({ width: 820, height: 1180 });
  // The host turns task 1 from its tab; task 2 stays where it is.
  await reiter.getByRole('button', { name: 'Aufgabe 1: Geschichten · iPad 1' }).click();
  await gastgeber.getByText('Mia liest').waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
  await ipad1.getByText('Du bist dran, Lea!').waitFor({ timeout: 5000 });
  pruefe('Lehrergerät blättert Aufgabe 1 – Aufgabe 2 bleibt, wo sie war', (await ipad2.getByText(/Du bist dran, (Tom|Ben)!/).count()) === 1);
  // „Aufgabe beenden“ ends only the task in view.
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await ipad1.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 5000 });
  pruefe('Aufgabe 1 beendet: iPad 1 arbeitet normal weiter, Aufgabe 2 läuft auf iPad 2',
    (await ipad2.getByText(/Du bist dran, (Tom|Ben)!/).count()) === 1
    && (await reiter.getByRole('button').filter({ hasText: /^Aufgabe \d/ }).count()) === 1);
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);
  await ipad2.getByText('Dieses Gerät heißt jetzt „iPad 2“.').waitFor({ timeout: 5000 });

  // Order and giving a card: Mia (iPad 1), Tom (iPad 2), Lea (iPad 1), Ben (iPad 2).
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  await gastgeber.getByLabel(/Erst zuhören/).uncheck();
  await gastgeber.getByRole('button', { name: /^Für 4 Kinder starten ▶$/ }).click();
  await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 });
  const reihe = async () => (await gastgeber.getByTestId('reihe').textContent()) ?? '';
  const vorher = await reihe();
  {
    // Keyboard: a button that turns disabled (the child reached an end of the list) hands the focus to the SAME
    // child's other arrow, never to another child's arrow that woke up at the same time. The order is restored.
    const eigener = (name) => gastgeber.evaluate((n) => (document.activeElement?.getAttribute('aria-label') ?? '').startsWith(`${n} `), name);
    const schritt = async (name, richtung, erwartet) => {
      const k = gastgeber.getByRole('button', { name: `${name} ${richtung}`, exact: true });
      await k.focus();
      await gastgeber.keyboard.press('Enter');
      await gastgeber.getByTestId('reihe').filter({ hasText: erwartet }).waitFor({ timeout: 5000 });
      await gastgeber.waitForTimeout(250);
      pruefe(`Reihenfolge mit Tastatur: „${name} ${richtung}“ – der Fokus bleibt bei ${name}`, await eigener(name), await gastgeber.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName));
    };
    await schritt('Ben', 'später', /^Tom.*Lea.*Mia.*Ben/);
    await schritt('Ben', 'früher', /^Tom.*Lea.*Ben.*Mia/);
    await schritt('Lea', 'früher', /^Lea.*Tom.*Ben.*Mia/);
    await schritt('Lea', 'später', /^Tom.*Lea.*Ben.*Mia/);
  }
  await gastgeber.getByRole('button', { name: 'Ben früher', exact: true }).click();
  await gastgeber.getByTestId('reihe').filter({ hasText: /Tom.*Ben.*Lea/ }).waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: 'Ben früher', exact: true }).click();
  await gastgeber.getByTestId('reihe').filter({ hasText: /^Ben.*Tom.*Lea.*Mia/ }).waitFor({ timeout: 5000 });
  pruefe('Reihenfolge: zweimal „Ben ↑“ – Mia liest weiter, Ben ist als Nächster dran',
    (await ipad1.getByText('Du bist dran, Mia!').isVisible()) && vorher.startsWith('Tom'), `${vorher} → ${await reihe()}`);
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
  pruefe('Nach „Weiter“: Ben (iPad 2) ist dran',
    await ipad2.getByText('Du bist dran, Ben!').waitFor({ timeout: 5000 }).then(() => true, () => false));
  // Card 2 (Ben's) to Lea, at the bottom of the teacher's device: „Jetzt liest: [Lea ▾]“.
  await gastgeber.getByLabel(/^Jetzt liest:/).selectOption({ label: 'Lea (iPad 1)' });
  const lea = await ipad1.getByText('Du bist dran, Lea!').waitFor({ timeout: 5000 }).then(() => true, () => false);
  // The host sends the new state to both iPads; iPad 2 may show it a little after iPad 1 — so wait for it
  // there too.
  const hoert = await ipad2.getByText('Lea liest').waitFor({ timeout: 5000 }).then(() => true, () => false);
  const leaUnten = await ipad2.getByTestId('wer-dran').filter({ hasText: /^Jetzt liest: Lea \(iPad 1\)$/ })
    .waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Karte an ein anderes Kind gegeben: Lea liest jetzt, iPad 2 hört zu',
    lea && hoert && leaUnten && (await werDranImBild(ipad2)).text === 'Jetzt liest: Lea (iPad 1)');
  // Changing the reader of the card in view must not drop the focus of the chooser itself (the bar is not remounted).
  const kartenWahl = gastgeber.getByLabel(/^Jetzt liest:/);
  const wahlFokus = [];
  for (const wert of ['', 'Lea (iPad 1)', '', 'Lea (iPad 1)']) {
    await kartenWahl.focus();
    await kartenWahl.selectOption(wert === '' ? { index: 0 } : { label: wert });
    await gastgeber.waitForTimeout(500);
    wahlFokus.push(await gastgeber.evaluate(() => document.activeElement?.tagName));
  }
  pruefe('Leserwahl am Lehrergerät: nach jedem Wechsel bleibt der Fokus auf der Auswahl „Jetzt liest:“ (vier Wechsel)',
    wahlFokus.every((f) => f === 'SELECT'), wahlFokus.join(' | '));
  await ipad1.getByText('Du bist dran, Lea!').waitFor({ timeout: 5000 });
  // A later card: card 3 to Mia.
  await gastgeber.getByLabel(/^Karte 3:/).selectOption({ label: 'Mia (iPad 1)' });
  await gastgeber.getByLabel(/^Karte 3:/).filter({ has: gastgeber.locator('option:checked', { hasText: 'Mia (iPad 1)' }) }).waitFor({ timeout: 5000 });
  await ipad1.getByRole('button', { name: 'Weiter ▶' }).click();
  pruefe('Eine spätere Karte vergeben: Karte 3 liest Mia',
    await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);

  // „Schnappen“ with „Erst zuhören“ (preset for reading): both iPads see the text and offer „Ich lese!“.
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  await gastgeber.getByLabel(/^Schnappen/).check();
  await gastgeber.getByRole('button', { name: /^Für 4 Kinder starten ▶$/ }).click();
  await ipad2.getByRole('button', { name: 'Ich lese! (Tom)' }).waitFor({ timeout: 5000 });
  pruefe('Schnappen: alle sehen den Text, jedes Kind hat „Ich lese!“, unten „Noch offen“',
    (await ipad1.getByRole('button', { name: /^hot/ }).count()) > 0 && (await ipad2.getByRole('button', { name: /^hot/ }).count()) > 0
    && (await ipad1.getByRole('button', { name: 'Ich lese! (Mia)' }).isVisible()) && (await ipad1.getByRole('button', { name: 'Ich lese! (Lea)' }).isVisible())
    && (await werDranImBild(ipad1)).text.startsWith('Noch offen'));
  // Only a device with „Ich lese!“ is told to grab; the teacher's device has none (regression).
  pruefe('Schnappen: oben „Schnapp dir den Text!“ nur an den iPads, das Lehrergerät „Noch offen – die Kinder schnappen.“',
    (await ipad1.getByText('Wer liest? Schnapp dir den Text!', { exact: true }).isVisible())
    && (await gastgeber.getByText('Wer liest? Noch offen – die Kinder schnappen.', { exact: true }).isVisible())
    && (await gastgeber.getByText('Schnapp dir den Text!').count()) === 0);
  await ipad2.getByRole('button', { name: 'Ich lese! (Tom)' }).click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });
  await fokusNichtAufSeite(pruefe, 'Nach „Ich lese!“ liegt der Fokus nicht auf der Seite', ipad2);
  await ipad2.waitForTimeout(450); // „Ich lese!“ stamps the step guard: „Vorgelesen ✓“ within 350 ms is a double tap
  pruefe('Tom schnappt: iPad 2 liest vor, iPad 1 hört zu, das Lehrergerät sieht Tom',
    (await ipad1.getByText('Hör zu – Tom ist dran').waitFor({ timeout: 5000 }).then(() => true, () => false))
    && (await ipad1.getByRole('button', { name: /^Ich lese!/ }).count()) === 0
    && (await gastgeber.getByText('Tom liest').isVisible()));
  await ipad2.getByRole('button', { name: 'Vorgelesen ✓', exact: true }).click();
  await ipad2.waitForTimeout(450); // see above: „Weiter ▶“ right after „Vorgelesen ✓“ would be taken for a double tap
  await ipad2.getByRole('button', { name: 'Weiter ▶' }).click();
  await ipad2.getByRole('button', { name: 'Ich lese! (Ben)' }).waitFor({ timeout: 5000 });
  await fokusNichtAufSeite(pruefe, 'Nach „Weiter ▶“ (Schnappen) liegt der Fokus nicht auf der Seite', ipad2);
  pruefe('Nächste Karte: Tom wartet, bis alle dran waren – Ben, Mia, Lea dürfen schnappen',
    (await ipad2.getByRole('button', { name: 'Ich lese! (Tom)' }).count()) === 0
    && (await ipad2.getByText('Tom war in dieser Runde schon dran – erst die anderen.').isVisible())
    && (await ipad1.getByRole('button', { name: 'Ich lese! (Mia)' }).isVisible()));
  {
    // Card 2: once Mia's grab is won the bar gains „◀ Zurück“ under the finger. The second tap of a double tap (made on
    // „◀ Zurück“ itself, at once) must not send every device a card back.
    await ipad1.getByRole('button', { name: 'Ich lese! (Mia)' }).click();
    await klickSofort(ipad1.getByRole('button', { name: '◀ Zurück' })); // at once: the second tap, not paced
    await ipad1.waitForTimeout(450);
    pruefe('Schnappen: Doppeltipp auf „Ich lese!“ – der zweite Tipp auf „◀ Zurück“ blättert nicht zurück',
      (await ipad1.getByText(/· 2 von \d+ ·/).count()) === 1 && (await ipad1.getByText('Du bist dran, Mia!').count()) === 1);
  }
  {
    // MT-64 step 6: the teacher skips open card 3 with „Weiter ▶“, Lea grabs card 4. A double tap on „◀ Zurück“ goes
    // back to the open card 3, whose „Ich lese! (Lea)“ the second tap then hit: the card must stay open.
    await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
    await ipad1.getByText(/· 3 von \d+ ·/).waitFor({ timeout: 5000 });
    await gastgeber.waitForTimeout(450);
    await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
    await ipad1.getByText(/· 4 von \d+ ·/).waitFor({ timeout: 5000 });
    await ipad1.getByRole('button', { name: 'Ich lese! (Lea)' }).click();
    await ipad1.getByText('Du bist dran, Lea!').waitFor({ timeout: 5000 });
    await ipad1.waitForTimeout(450);
    await ipad1.getByRole('button', { name: '◀ Zurück' }).click();
    await klickSofort(ipad1.getByRole('button', { name: 'Ich lese! (Lea)' })); // at once: the second tap, not paced
    await ipad1.waitForTimeout(450);
    pruefe('Schnappen: Doppeltipp auf „◀ Zurück“ zu einer offenen Karte – der zweite Tipp schnappt sie nicht',
      (await ipad1.getByText(/· 3 von \d+ ·/).count()) === 1 && (await werDranImBild(ipad1)).text.startsWith('Noch offen'));
    await ipad1.getByRole('button', { name: 'Ich lese! (Lea)' }).click();
    pruefe('Schnappen: ein eigener Tipp danach schnappt die offene Karte',
      await ipad1.getByText('Du bist dran, Lea!').waitFor({ timeout: 5000 }).then(() => true, () => false));
  }
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
  await zuteilenBereit(gastgeber);
  await ipad1.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 5000 });

  {
    // R78-S1 (MT-80 step 3 with the keyboard): Enter on the reader's „✕ … aus der Stunde nehmen“ under „＋ Weitere
    // Aufgabe“ rotates the order, and the first child's ↑ wakes up. The focus must not land there (a second Enter would
    // reorder the children), nor anywhere in „Reihenfolge und nächste Karten“. A fifth child, Zed, reads and is removed.
    const neuesKind = gastgeber.getByLabel('Neues Kind an iPad 2', { exact: true });
    await neuesKind.fill('Zed');
    await neuesKind.press('Enter');
    await gastgeber.getByLabel('Name von Zed', { exact: true }).waitFor({ timeout: 5000 });
    await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
    for (const feld of [gastgeber.getByLabel(/^Schnappen/), gastgeber.getByLabel(/Erst zuhören/)]) if (await feld.isChecked()) await feld.uncheck();
    await gastgeber.getByRole('button', { name: /^Für 5 Kinder starten ▶$/ }).click();
    await gastgeber.getByTestId('reihe').waitFor({ timeout: 5000 });
    for (let i = 0; i < 6 && (await gastgeber.getByText('Zed liest', { exact: true }).count()) === 0; i += 1) {
      await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
      await gastgeber.waitForTimeout(300);
    }
    await gastgeber.getByText('Zed liest', { exact: true }).waitFor({ timeout: 5000 });
    await gastgeber.getByRole('button', { name: '＋ Weitere Aufgabe' }).click();
    const zedWeg = gastgeber.getByRole('button', { name: 'Zed aus der Stunde nehmen' });
    await zedWeg.waitFor({ timeout: 5000 });
    await stehtStill(zedWeg);
    await gastgeber.waitForTimeout(450); // keyboard presses are not paced by klickTakt: a step within 350 ms is a double tap
    const reiheVorher = await gastgeber.getByTestId('reihe').textContent();
    await zedWeg.focus();
    await gastgeber.keyboard.press('Enter');
    await gastgeber.getByLabel('Name von Zed', { exact: true }).waitFor({ state: 'detached', timeout: 5000 });
    await gastgeber.waitForTimeout(500);
    const f = await gastgeber.evaluate(() => ({
      tag: document.activeElement?.tagName ?? '',
      label: document.activeElement?.getAttribute('aria-label') ?? '',
      bereich: document.activeElement?.closest('section')?.getAttribute('aria-label') ?? '',
    }));
    pruefe('Enter auf „✕ … aus der Stunde nehmen“ des Lesers unter „Weitere Aufgabe“: der Fokus liegt nicht in „Reihenfolge und nächste Karten“ (nicht auf „… früher“) und nicht auf der Seite',
      f.bereich !== 'Reihenfolge und nächste Karten' && !/ (früher|später)$/.test(f.label) && f.tag !== 'BODY',
      `${JSON.stringify(f)} · ${reiheVorher} → ${await gastgeber.getByTestId('reihe').textContent()}`);
    await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().click();
    await zuteilenBereit(gastgeber);
    await ipad1.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 5000 });
  }
}

/** An iPad opens the host's invitation link as the camera app does and taps „Beitreten ▶“. */
async function einladungOeffnen(seite, link) {
  await seite.goto(link);
  await seite.getByRole('button', { name: 'Beitreten ▶' }).click();
  await seite.getByRole('img', { name: 'Antwort' }).waitFor({ timeout: 10000 });
}

/** Names stored on an iPad before it joins, as „Wer macht mit?“ leaves them. */
async function namenAufDemGeraet(seite, namen) {
  await seite.goto(NETZ_SEITE);
  await seite.evaluate((n) => localStorage.setItem('englisch-namen', JSON.stringify(n)), namen);
  await seite.goto('about:blank');
}

/** The host's next invitation, answered by `ipad` (a page that opens the link — as after a reload). */
async function wiederAufnehmen(gastgeber, ipad) {
  await gastgeber.getByRole('button', { name: 'iPad aufnehmen' }).click();
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
  const link = await gastgeber.getByTestId('einladung-link').inputValue();
  // A fresh page, as the camera app opens it: only the #fragment differs, so a plain goto would not load anew.
  await ipad.goto('about:blank');
  await einladungOeffnen(ipad, link);
  await gastgeber.getByTestId('antwort-eingabe').fill(await ipad.getByTestId('antwort-text').inputValue());
  await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
}

/**
 * Reloading must not lose the lesson: an
 * iPad that reloads mid-exercise asks „Wieder in die Stunde?“, joins with the host's next invitation and is
 * „iPad 2“ again with Tom still at it; a host that reloads keeps exercise, card and children and takes the
 * iPads on again; „Stunde beenden“ makes every device forget the lesson.
 */
async function neuLaden(gastgeber, ipad1, ipad2, pruefe) {
  const nachfragen = [];
  for (const seite of [gastgeber, ipad1, ipad2]) {
    seite.on('dialog', (d) => {
      nachfragen.push(d.type());
      void d.accept();
    });
  }
  // The rejoins above change the connection cards above „Aufgabe zuteilen“.
  await zuteilenBereit(gastgeber);
  await gastgeber.getByLabel('Übung', { exact: true }).selectOption({ label: 'Lesen › Geschichten' });
  await gastgeber.getByLabel(/Erst zuhören/).uncheck();
  // „iPad 1 macht mit“ ticked Lea again: Mia (iPad 1), Tom (iPad 2), Lea (iPad 1), Ben (iPad 2).
  await gastgeber.getByRole('button', { name: /^Für 4 Kinder starten ▶$/ }).click();
  await ipad1.getByText('Du bist dran, Mia!').waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: 'Weiter ▶' }).click();
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 5000 });

  // The way with the two codes stays for an iPad without a way back (else it would come back by itself).
  await ipad2.evaluate(() => localStorage.removeItem('englisch-stunde-rueckweg'));
  await ipad2.reload();
  await ipad2.getByRole('heading', { name: 'Wieder in die Stunde?' }).waitFor({ timeout: 10000 });
  pruefe('iPad neu geladen: „Wieder in die Stunde?“ als „iPad 2“', await ipad2.getByText('Dieses iPad war eben „iPad 2“ in der Stunde.', { exact: false }).isVisible());
  pruefe('Vor dem Neuladen fragt die Seite nach', nachfragen.includes('beforeunload'), nachfragen.join(',') || 'keine Nachfrage');
  const getrennt = await gastgeber.getByText(/Getrennt: iPad 2/).waitFor({ timeout: 15000 }).then(() => true, () => false);
  pruefe('Lehrergerät: „Getrennt: iPad 2“, Tom bleibt dran', getrennt && (await gastgeber.getByText('Tom liest').isVisible()));

  await wiederAufnehmen(gastgeber, ipad2);
  await ipad2.getByText('Du bist dran, Tom!').waitFor({ timeout: 20000 });
  pruefe('iPad tritt wieder bei: wieder „iPad 2“, Tom ist gleich wieder dran',
    (await ipad2.getByText(/· iPad 2$/).isVisible())
      && (await gastgeber.getByText(/Verbunden mit iPad 2 ✓/).waitFor({ timeout: 2000 }).then(() => true, () => false)));
  const dritte = await gastgeber.getByText('Einladung für das 3. iPad').waitFor({ timeout: 10000 }).then(() => true, () => false);
  pruefe('Kein drittes iPad, Tom sitzt noch an iPad 2',
    dritte && (await gastgeber.getByText(/iPad 3/).count()) === 0
    && (await gastgeber.getByLabel('Gerät von Tom', { exact: true }).inputValue()) === 'ipad-2');
  await gastgeber.getByRole('button', { name: '← Zurück zum Rad' }).click();
  await gastgeber.getByRole('button', { name: 'iPad aufnehmen' }).waitFor({ timeout: 5000 });

  await gastgeber.reload();
  await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).first().waitFor({ timeout: 10000 });
  pruefe('Lehrergerät neu geladen: die Übung läuft weiter, Tom ist dran', await gastgeber.getByText('Tom liest').isVisible());
  await ipad1.getByRole('button', { name: 'Wieder beitreten' }).waitFor({ timeout: 15000 });
  pruefe('iPad merkt, dass das Lehrergerät weg ist: „Wieder beitreten“', true);
  await wiederAufnehmen(gastgeber, ipad1);
  await ipad1.getByText('Tom liest').waitFor({ timeout: 20000 });
  pruefe('Nach dem Neuladen des Lehrergeräts: wieder „iPad 1“, Mia sitzt noch dort',
    (await ipad1.getByText(/· iPad 1$/).isVisible())
    && (await gastgeber.getByLabel('Gerät von Mia', { exact: true }).inputValue()) === 'ipad-1'
    && (await gastgeber.getByText(/iPad 3/).count()) === 0);

  // The question „Stunde beenden?“ by keyboard: focus lands on „Nein“, the question is announced, „Nein“ returns focus.
  const aktivName = () => gastgeber.evaluate(() => `${document.activeElement?.tagName}|${(document.activeElement?.textContent ?? '').trim()}`);
  await gastgeber.getByRole('button', { name: 'Stunde beenden' }).focus();
  await gastgeber.keyboard.press('Enter');
  await gastgeber.getByRole('button', { name: 'Nein', exact: true }).waitFor({ timeout: 3000 });
  pruefe('„Stunde beenden“ per Tastatur: Fokus liegt auf „Nein“', (await aktivName()) === 'BUTTON|Nein', await aktivName());
  pruefe('„Stunde beenden“: die Rückfrage wird angesagt (role=alert)',
    (await gastgeber.getByRole('alert').filter({ hasText: 'Die Stunde auf allen Geräten beenden?' }).count()) === 1);
  await gastgeber.keyboard.press('Enter');
  await gastgeber.getByRole('button', { name: 'Stunde beenden' }).waitFor({ timeout: 3000 });
  pruefe('„Nein“ gibt den Fokus an „Stunde beenden“ zurück', (await aktivName()) === 'BUTTON|Stunde beenden', await aktivName());
  await gastgeber.getByRole('button', { name: 'Stunde beenden' }).click();
  await gastgeber.getByRole('button', { name: 'Ja, Stunde beenden' }).click();
  await ipad1.getByText('Das Lehrergerät hat die Stunde beendet.').waitFor({ timeout: 5000 });
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).waitFor({ timeout: 5000 });
  // iPad 1 came back by the camera app's link and sat in the task: the Netz page mounts anew, and the link's
  // invitation was used up by the join — it must not offer „Beitreten ▶“ for the ended lesson (R69-S1).
  pruefe('Nach „Stunde beenden“ in der Aufgabe: das iPad bietet die alte Einladung nicht wieder an',
    (await ipad1.getByRole('button', { name: 'Beitreten ▶' }).count()) === 0
    && (await ipad1.getByText('Das Lehrergerät lädt dieses iPad in die Stunde ein.').count()) === 0);
  // The lesson is over and no place is kept: the page (here open again, then its join page from the wheel, no
  // reload) is a fresh one — no „Wieder beitreten“, no hint at a rejoin code that does not exist any more.
  const frischBeitreten = async () =>
    (await ipad1.getByText(/wieder aufnehmen/).count()) === 0 && (await ipad1.getByRole('button', { name: 'Wieder beitreten' }).count()) === 0;
  const geoffnet = await frischBeitreten();
  await ipad1.getByRole('button', { name: '← Zurück zum Rad' }).click();
  // A locator click waits until the hub stops moving: right after the wheel mounts it is laid out at the default
  // 390x700 until the ResizeObserver reports the real size, and a raw click at a box read then can miss the hub.
  await ipad1.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await ipad1.getByRole('button', { name: 'Beitreten (iPad)' }).click();
  await ipad1.waitForTimeout(500);
  pruefe('Nach „Stunde beenden“: die Beitreten-Seite des iPads ist neu – kein „Wieder beitreten“, kein „wieder aufnehmen“',
    geoffnet && (await frischBeitreten()));
  // The same iPad now leads a lesson of its own: what its last lesson told it (red under „Geräte und Kinder“)
  // is no word of the new one (R70-S1).
  await ipad1.getByRole('button', { name: '← Zurück zum Rad' }).click();
  await ipad1.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await ipad1.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  const eigeneStunde = await ipad1.getByRole('group', { name: 'Geräte und Kinder' }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  pruefe('Ein iPad nach „Stunde beendet“ lädt selbst ein: die neue Stunde zeigt die alte Meldung nicht',
    eigeneStunde && (await ipad1.getByText('Das Lehrergerät hat die Stunde beendet.').count()) === 0);
  // Nor does its ended connection as an iPad stand there as a device of the new lesson (R71-S1).
  pruefe('Ein iPad nach „Stunde beendet“ lädt selbst ein: kein Kasten „Verbindung zu Lehrergerät beendet“',
    eigeneStunde && (await ipad1.getByText('Verbindung zu Lehrergerät beendet').count()) === 0
    && (await ipad1.getByRole('button', { name: 'Lehrergerät entfernen' }).count()) === 0);
  await ipad1.goto(NETZ_SEITE);
  await gastgeber.reload();
  await gastgeber.waitForTimeout(500);
  pruefe('„Stunde beenden“: nichts bleibt gespeichert – kein „Wieder in die Stunde?“, keine Übung nach dem Neuladen',
    (await ipad1.getByRole('heading', { name: 'Wieder in die Stunde?' }).count()) === 0
    && (await gastgeber.getByRole('button', { name: 'Aufgabe beenden' }).count()) === 0
    && (await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).count()) === 1);
}

/**
 * R86-S1: the sound is on, then the invitation is made anew (back online) and that fails. Nothing plays then, so the
 * line under the button must not say that the sound runs; it says the sound waits for an invitation, and the next
 * invitation („Noch einmal“) plays again.
 */
async function tonOhneEinladung(engine, pruefe) {
  const browser = await playwright[engine].launch({ args: engine === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });
  const gastgeber = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true })).newPage();
  await gastgeber.addInitScript(() => {
    window.__starts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.__starts += 1;
      return start.apply(this, args);
    };
    if (typeof RTCPeerConnection !== 'function') return;
    const angebot = RTCPeerConnection.prototype.createOffer;
    RTCPeerConnection.prototype.createOffer = function (...args) {
      return window.__ohneAngebot ? Promise.reject(new DOMException('kein Angebot', 'OperationError')) : angebot.apply(this, args);
    };
  });
  await gastgeber.goto(NETZ_SEITE);
  await gastgeber.waitForTimeout(500);
  const box = await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await gastgeber.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close(); // no WebRTC here (WebKit on Windows): no invitation at all
    return;
  }
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 15000 });
  const laeuft = gastgeber.getByText('Der Ton läuft in Schleife', { exact: false });
  // R99-T1: a start that fails says so in red; the next tap that starts the sound takes it back.
  const scheiterte = gastgeber.getByText('Der Ton ließ sich nicht starten', { exact: false });
  await gastgeber.evaluate(() => {
    const echt = window.AudioContext;
    window.AudioContext = function () {
      window.AudioContext = echt;
      throw new Error('kein Ton');
    };
  });
  await gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' }).click();
  const gemeldet = await scheiterte.waitFor({ timeout: 5000 }).then(() => true, () => false);
  await gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' }).click();
  const danach = await laeuft.waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Der Ton startet erst beim zweiten Tipp: „… ließ sich nicht starten“ geht, wenn er läuft', gemeldet && danach && (await scheiterte.count()) === 0);
  await gastgeber.getByRole('button', { name: '🔇 Ton aus' }).click();
  await gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' }).click();
  const lief = await laeuft.waitFor({ timeout: 5000 }).then(() => true, () => false);
  await gastgeber.evaluate(() => {
    window.__ohneAngebot = true;
    window.dispatchEvent(new Event('online'));
  });
  await gastgeber.getByRole('button', { name: 'Noch einmal' }).waitFor({ timeout: 15000 });
  await gastgeber.waitForTimeout(1200); // a live region shows its text a moment after it changes
  const starts = await gastgeber.evaluate(() => window.__starts);
  pruefe('Ton an, die neue Einladung scheitert: kein „Der Ton läuft in Schleife“, sondern „Noch kein Ton …“, und der Knopf bleibt „🔇 Ton aus“',
    lief && (await laeuft.count()) === 0 && (await gastgeber.getByText('Noch kein Ton: Er startet', { exact: false }).count()) === 1
      && (await gastgeber.getByRole('button', { name: '🔇 Ton aus' }).count()) === 1,
    `lief vorher: ${lief}, „läuft“ jetzt: ${await laeuft.count()}`);
  await gastgeber.evaluate(() => { window.__ohneAngebot = false; });
  await gastgeber.getByRole('button', { name: 'Noch einmal' }).click();
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 15000 });
  const wieder = await laeuft.waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Nach „Noch einmal“ spielt der Ton die neue Einladung und sagt es wieder',
    wieder && (await gastgeber.evaluate(() => window.__starts)) > starts && (await gastgeber.getByText('Noch kein Ton: Er startet', { exact: false }).count()) === 0);
  await browser.close();
}

/**
 * The invitation as sound: the teacher's device plays it in a loop, an iPad listens with its
 * microphone instead of the camera. There is no microphone here: the iPad's getUserMedia gets a stream that
 * plays exactly the samples the teacher's page started — both sides of the app run unchanged. The air in
 * between (speaker, room, microphone) is checked only by hand (MT-76).
 */
async function tonBeitritt(engine, pruefe) {
  const browser = await playwright[engine].launch({ args: engine === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });
  const neu = async () => (await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true })).newPage();
  const gastgeber = await neu();
  await gastgeber.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer) window.__ton = { rate: this.buffer.sampleRate, samples: Array.from(this.buffer.getChannelData(0)) };
      return start.apply(this, args);
    };
  });
  await gastgeber.goto(NETZ_SEITE);
  await gastgeber.waitForTimeout(500);
  const box = await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await gastgeber.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close(); // no WebRTC here (WebKit on Windows): nothing to join
    return;
  }
  await gastgeber.getByRole('button', { name: '🔊 Einladung als Ton senden' }).click({ timeout: 15000 });
  pruefe('Ton-Einladung: „Ton aus“ meldet seinen Zustand nur im Namen, nicht auch als „gedrückt“', (await gastgeber.getByRole('button', { name: '🔇 Ton aus' }).getAttribute('aria-pressed')) === null);
  await gastgeber.waitForFunction(() => window.__ton, null, { timeout: 10000 });
  const ton = await gastgeber.evaluate(() => window.__ton);

  const ipad = await neu();
  await ipad.addInitScript(({ rate, samples }) => {
    const stattdessen = async (wunsch) => {
      if (!wunsch.audio) throw new DOMException('no camera here', 'NotFoundError');
      const ctx = new AudioContext();
      await ctx.resume();
      const buffer = ctx.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      const quelle = ctx.createBufferSource();
      quelle.buffer = buffer;
      quelle.loop = true;
      const ziel = ctx.createMediaStreamDestination();
      quelle.connect(ziel);
      quelle.start(0, 1.3); // listening starts somewhere in the loop
      window.__mikrofon = ziel.stream;
      return ziel.stream;
    };
    // A plain assignment does not stick in WebKit: the real (missing) microphone would be asked.
    Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true, value: stattdessen });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, writable: true, value: stattdessen });
  }, ton);
  await ipad.goto(NETZ_SEITE);
  await ipad.waitForTimeout(500);
  const nabe = await ipad.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await ipad.mouse.click(nabe.x + nabe.width / 2, nabe.y + nabe.height / 2);
  await ipad.getByRole('button', { name: 'Beitreten (iPad)' }).click();
  await ipad.getByRole('button', { name: '🎤 Mit dem Mikrofon hören' }).click({ timeout: 10000 });
  // R86-T1: the iPad's focus rests on „Abbrechen – lieber mit der Kamera“ while it listens; once the invitation is heard
  // the page goes on by itself (no press) and that button goes: the focus must stay in „Beitreten“.
  await ipad.getByRole('button', { name: 'Abbrechen – lieber mit der Kamera' }).focus();
  const beginn = Date.now();
  const gehoert = await ipad.getByRole('img', { name: 'Antwort' }).waitFor({ timeout: 30000 }).then(() => true, () => false);
  // On failure say what the page showed (nothing heard, noise only, some parts, an error) and what the
  // recording graph did — WebKit on Linux has no way to be tried at a desk.
  const gezeigt = gehoert ? '' : ` – ${(await ipad.locator('[role=status], [role=alert]').allTextContents()).join(' | ').slice(0, 300)}`
    + ` – Mikrofon-Spuren: ${await ipad.evaluate(() => window.__mikrofon?.getTracks().map((t) => t.readyState).join(',') ?? 'keine')}`;
  pruefe('Ton: das iPad hört die Einladung vom Lehrergerät und zeigt seine Antwort', gehoert, `${Math.round((Date.now() - beginn) / 100) / 10} s${gezeigt}`);
  if (gehoert) {
    await ipad.waitForTimeout(300);
    const hoerFokus = await fokusOrt(ipad);
    pruefe('Ton gehört: der Fokus des iPads bleibt in „Beitreten“ (nicht am Seitenanfang), obwohl „Abbrechen“ wegging',
      hoerFokus === 'DIV|Beitreten' || (!hoerFokus.startsWith('BODY|') && !hoerFokus.startsWith('HTML|') && !hoerFokus.startsWith('MAIN|')), hoerFokus);
  }
  if (gehoert) {
    await gastgeber.getByTestId('antwort-eingabe').fill(await ipad.getByTestId('antwort-text').inputValue());
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
    const verbunden = await gastgeber.getByText(/Verbunden mit iPad 1 ✓/).waitFor({ timeout: 20000 }).then(() => true, () => false);
    pruefe('Ton: verbunden', verbunden);
    pruefe('Ton: danach ist das Mikrofon aus', await ipad.evaluate(() => window.__mikrofon.getTracks().every((t) => t.readyState === 'ended')));
  }
  await browser.close();
}

/**
 * An answer whose iPad is gone (no connection comes about): the teacher must see the reason together with the
 * fresh invitation, not only the new code (the new invitation used to clear the hint again).
 */
async function antwortOhneVerbindung(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const gContext = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const iContext = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const gastgeber = (await seiteMitTon(gContext)).page;
  const ipad = (await seiteMitTon(iContext)).page;
  await gastgeber.goto(NETZ_SEITE);
  await gastgeber.waitForTimeout(500);
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close();
    return;
  }
  const box = await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).boundingBox();
  await gastgeber.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
  const alt = await gastgeber.getByTestId('einladung-link').inputValue();
  await einladungOeffnen(ipad, alt);
  const antwort = await ipad.getByTestId('antwort-text').inputValue();
  await ipad.close(); // the iPad vanishes before the host reads its answer
  await iContext.close();
  await gastgeber.getByTestId('antwort-eingabe').fill(antwort);
  await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
  const grund = await gastgeber.getByRole('alert').filter({ hasText: 'Noch einmal scannen' }).waitFor({ timeout: 40000 }).then(() => true, () => false);
  pruefe('Antwort ohne Verbindung: der Grund bleibt neben der neuen Einladung stehen', grund);
  await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
  const neu = await gastgeber.getByTestId('einladung-link').inputValue();
  pruefe('Antwort ohne Verbindung: die Einladung ist neu', neu !== alt);
  await browser.close();
}

/**
 * An iPad in a lesson with no names: a name typed (not added with „Dazu“) and one tap on „Los geht's“ starts the
 * round. The name is only asked of the teacher's device, so the list stays empty a moment; that was once taken for
 * „the teacher emptied the list“ and kept „Wer macht mit?“ open until a second tap (regression).
 */
async function losOhneNamenImVerbund(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const neu = async () => (await seiteMitTon(await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true }))).page;
  const ipad = await neu();
  const gastgeber = await neu();
  await gastgeber.goto(NETZ_SEITE);
  await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close();
    return;
  }
  try {
    await gastgeber.getByRole('img', { name: 'Einladung' }).waitFor({ timeout: 10000 });
    await einladungOeffnen(ipad, await gastgeber.getByTestId('einladung-link').inputValue());
    await gastgeber.getByTestId('antwort-eingabe').fill(await ipad.getByTestId('antwort-text').inputValue());
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
    await ipad.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 20000 });
    await ipad.getByRole('button', { name: '← Zurück zum Rad' }).click();
    await ipad.getByRole('button', { name: 'Geschichten · Lesen', exact: true }).click();
    await ipad.getByLabel('Name', { exact: true }).fill('Ida');
    await ipad.getByRole('button', { name: "Los geht's mit 1 Person ▶" }).click();
    const gestartet = await ipad.getByText('Es fängt an:').waitFor({ timeout: 10000 }).then(() => true, () => false);
    pruefe('iPad in der Stunde ohne Namen: ein getippter Name und ein Tipp auf „Los geht\'s“ starten die Runde',
      gestartet && (await ipad.getByText('Wer macht mit?').count()) === 0
      && (await gastgeber.getByLabel('Name von Ida', { exact: true }).waitFor({ timeout: 5000 }).then(() => true, () => false)));
    // The teacher takes Ida off the iPad and seats her again: her story waited. For Ben, or after the lesson, it is gone
    // (regression R103-U1: it was wiped the moment she was seated elsewhere).
    const wer = (texte) => ipad.waitForFunction((t) => (localStorage.getItem('englisch-namen') ?? '') === t, texte, { timeout: 5000 });
    const geschichte = () => ipad.evaluate(() => localStorage.getItem('englisch-geschichte') ?? '');
    await ipad.waitForTimeout(450); // „Zurück“ refuses a tap within 350 ms of „Los geht's“
    await ipad.getByRole('button', { name: /Zurück/ }).last().click();
    await ipad.getByRole('button', { name: 'Schreiben · Lesen', exact: true }).click();
    await ipad.waitForTimeout(600);
    await ipad.getByRole('button', { name: 'Los ▶' }).click();
    await ipad.getByRole('textbox', { name: 'Auf Englisch weitererzählen:' }).fill('Line by Ida.');
    await ipad.getByRole('button', { name: /^Fertig ✓/ }).click();
    const platz = gastgeber.getByLabel('Gerät von Ida', { exact: true });
    const umsetzen = async (ziel, namen) => {
      await platz.selectOption(ziel);
      await wer(namen);
    };
    await umsetzen({ index: 0 }, '');
    await umsetzen({ label: 'iPad 1' }, '["Ida"]');
    pruefe('Kind abgesetzt und zurückgesetzt: seine Geschichte ist noch da', (await geschichte()).includes('Line by Ida.'));
    await umsetzen({ index: 0 }, '');
    await gastgeber.getByRole('textbox', { name: 'Neues Kind an iPad 1', exact: true }).fill('Ben');
    await gastgeber.keyboard.press('Enter');
    await wer('["Ben"]');
    pruefe('… für ein anderes Kind nicht, auch nicht auf der offenen Seite',
      (await geschichte()) === '' && (await ipad.getByText('Line by Ida.').count()) === 0 && (await ipad.getByText('Eure Geschichte hat schon').count()) === 0);
    await ipad.evaluate(() => localStorage.setItem('englisch-geschichte', JSON.stringify({ figuren: [], eintraege: [{ art: 'beschreibung', text: 'Line by Ben.', von: 'Ben' }] })));
    await gastgeber.getByLabel('Gerät von Ben', { exact: true }).selectOption({ index: 0 });
    await wer('');
    const wartet = (await geschichte()).includes('Line by Ben.');
    await gastgeber.getByRole('button', { name: 'Stunde beenden' }).click();
    await gastgeber.getByRole('button', { name: 'Ja, Stunde beenden' }).click();
    const weg = await ipad.waitForFunction(() => localStorage.getItem('englisch-geschichte') === null, undefined, { timeout: 10000 }).then(() => true, () => false);
    pruefe('Stunde vorbei, kein Kind am iPad: die Geschichte ist gelöscht', wartet && weg, `vorher da: ${wartet}`);
  } catch (e) {
    pruefe('iPad in der Stunde ohne Namen: „Los geht\'s“ ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

/**
 * R98-S1: the lesson ends while an iPad shows its join page. That page starts anew with the camera on; it must read the
 * next lesson's invitation (it showed a live camera and ignored every code). The camera is a canvas showing `__code`.
 */
async function scannenNachEnde(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const neu = async () => (await seiteMitTon(await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true }))).page;
  const gastgeber = await neu();
  const ipad = await neu();
  await ipad.addInitScript(() => {
    const kamera = async (wunsch) => {
      if (!wunsch.video) throw new DOMException('no microphone here', 'NotFoundError');
      const flaeche = document.createElement('canvas');
      flaeche.width = flaeche.height = 480;
      const stift = flaeche.getContext('2d');
      const malen = () => {
        stift.fillStyle = '#fff';
        stift.fillRect(0, 0, 480, 480);
        if (!window.__code) return;
        stift.save();
        stift.translate(10, 10);
        stift.scale(460 / window.__code.seite, 460 / window.__code.seite);
        stift.fillStyle = '#000';
        stift.fill(new Path2D(window.__code.pfad));
        stift.restore();
      };
      malen();
      setInterval(malen, 100);
      return flaeche.captureStream(10);
    };
    // A plain assignment does not stick in WebKit: the real (missing) camera would be asked.
    Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true, value: kamera });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, writable: true, value: kamera });
  });
  await gastgeber.goto(NETZ_SEITE);
  if (!(await gastgeber.evaluate(() => typeof RTCPeerConnection === 'function'))) {
    await browser.close();
    return;
  }
  /** The invitation the teacher's device shows, held in front of the iPad's camera; true when the iPad answers it. */
  const scannen = async () => {
    const bild = gastgeber.getByRole('img', { name: 'Einladung', exact: true });
    await bild.waitFor({ timeout: 15000 });
    const code = await bild.evaluate((e) => ({ seite: Number(e.getAttribute('viewBox').split(' ')[2]), pfad: e.querySelector('path').getAttribute('d') }));
    await ipad.evaluate((c) => { window.__code = c; }, code);
    const ok = await ipad.getByRole('img', { name: 'Antwort' }).waitFor({ timeout: 15000 }).then(() => true, () => false);
    await ipad.evaluate(() => { window.__code = undefined; });
    return ok;
  };
  const verbinden = async () => {
    await gastgeber.getByTestId('antwort-eingabe').fill(await ipad.getByTestId('antwort-text').inputValue());
    await gastgeber.getByRole('button', { name: 'Verbinden' }).click();
    return ipad.getByText('Dieses Gerät heißt jetzt „iPad 1“.').waitFor({ timeout: 20000 }).then(() => true, () => false);
  };
  try {
    await gastgeber.getByRole('button', { name: 'Per QR aufnehmen' }).click();
    await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
    await ipad.goto(NETZ_SEITE);
    await ipad.getByRole('button', { name: 'Per QR aufnehmen' }).click();
    await ipad.getByRole('button', { name: 'Beitreten (iPad)' }).click();
    pruefe('Einladung in der App gescannt: das iPad antwortet und ist in der Stunde', (await scannen()) && (await verbinden()));
    await gastgeber.getByRole('button', { name: 'Stunde beenden' }).click();
    await gastgeber.getByRole('button', { name: 'Ja, Stunde beenden' }).click();
    await ipad.getByText('Die Kamera auf den Code des Lehrergeräts halten.').waitFor({ timeout: 10000 });
    await gastgeber.waitForTimeout(1000); // past the step guard
    await gastgeber.getByRole('button', { name: 'Einladen (Lehrergerät)' }).click();
    const gelesen = await scannen();
    pruefe('Stunde beendet, das iPad blieb auf „Beitreten“: seine Kamera liest die nächste Einladung', gelesen);
    pruefe('… und das iPad ist in der neuen Stunde', gelesen && (await verbinden()));
  } catch (e) {
    pruefe('Scannen nach dem Ende der Stunde ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

/**
 * An invitation link used up by „Zurück zum Rad“ must leave no #fragment on the entry the user ends on (a
 * reload would open the used-up invitation again), and opening and closing must not grow the history.
 */
async function einladungVerbraucht(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  await page.goto(`${NETZ_SEITE}#s=AAAAAAAA`);
  const zurueck = page.getByRole('button', { name: /Zurück zum Rad/ });
  await zurueck.waitFor({ timeout: 10000 });
  const laenge = await page.evaluate(() => history.length);
  await zurueck.click();
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  const hash = await page.evaluate(() => location.hash);
  pruefe('Einladungslink verbraucht: nach „Zurück zum Rad“ steht kein #s=… mehr in der Adresse', hash === '', hash);
  await page.reload();
  const rad = await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 }).then(() => true, () => false);
  pruefe('Einladungslink verbraucht: nach dem Neuladen zeigt die Seite das Rad', rad);
  for (let i = 0; i < 5; i += 1) {
    await page.getByRole('button', { name: 'Per QR aufnehmen' }).click();
    await page.getByRole('button', { name: /Zurück zum Rad/ }).click();
    await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
  }
  const danach = await page.evaluate(() => history.length);
  pruefe('Fünfmal Netz-Seite öffnen und schließen: der Verlauf wächst nicht', danach <= laenge, `${laenge} → ${danach}`);
  await browser.close();
}

/**
 * A page open before a reload leaves its history entry (state {app:'seite'}) behind while the app boots at the
 * wheel: the state must be gone, so one system back leaves the app instead of doing nothing.
 */
async function neuladenVerlauf(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  await page.goto('about:blank');
  await page.goto(NETZ_SEITE);
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await page.getByRole('button', { name: /Zurück zum Rad/ }).waitFor({ timeout: 10000 });
  const offen = await page.evaluate(() => history.state?.app);
  pruefe('Verlauf: eine offene Seite legt einen Eintrag an', offen === 'seite', String(offen));
  await page.reload();
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1500); // the app steps back onto the entry below
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
  const nachher = await page.evaluate(() => history.state);
  pruefe('Verlauf: nach dem Neuladen trägt der Eintrag keinen Seitenzustand mehr', nachher === null, JSON.stringify(nachher));
  await page.goBack({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(500);
  pruefe('Verlauf: nach dem Neuladen verlässt ein einziges Zurück die App', page.url() === 'about:blank', page.url());
  await browser.close();
}

/**
 * The teacher's device restores a lesson with three iPads, all disconnected („iPad N entfernen“ on each card). After
 * one removal the next card's „entfernen“ moves under the finger: a double tap removes one iPad, not two.
 */
/**
 * Waits until `knopf` has not moved for `ms` (checked every frame). Playwright's own „stable“ is two frames, and a click
 * is a mousedown and a mouseup: when the page above moves the button in between, the mouseup lands on what lies there
 * now and the browser sends the click to the common ancestor — the button never hears it.
 */
async function stehtStill(knopf, ms = 300) {
  await knopf.evaluate(
    (el, ruhe) =>
      new Promise((fertig) => {
        let oben = el.getBoundingClientRect().top;
        let seit = performance.now();
        const schauen = () => {
          const jetzt = el.getBoundingClientRect().top;
          if (jetzt !== oben) {
            oben = jetzt;
            seit = performance.now();
          }
          if (performance.now() - seit >= ruhe) fertig();
          else requestAnimationFrame(schauen);
        };
        requestAnimationFrame(schauen);
      }),
    ms,
  );
}

/**
 * A lesson stored by an older version with a task this version's data do not have (regression R88-T1): after the
 * reload the task has ended and the teacher is told, instead of „Bitte die Seite neu laden“ coming back on every reload.
 */
async function alteAufgabeNachVeroeffentlichung(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  const page = await context.newPage();
  const stand = {
    kennung: 'salt1', version: 3,
    geraete: [{ id: 'haupt', name: 'Lehrergerät' }, { id: 'ipad-1', name: 'iPad 1' }],
    kinder: [{ id: 'k1', name: 'Mia' }],
    sitzt: { k1: 'ipad-1' },
    aufgaben: [{
      aufgabe: 'a1', id: 'gibt-es-nicht', level: 0, karten: 26, seed: 7, karte: 3, reihe: ['k1'], wahlen: [],
      zuhoeren: false, vorgelesen: false, modus: 'reihum', vergeben: {}, rundeAb: 0,
    }],
  };
  try {
    // Stored before the page's own script runs: set after a first load, that load could restore it itself (React
    // renders after the load event) and the reload would find nothing to tell.
    await page.addInitScript((s) => localStorage.setItem('englisch-stunde-gastgeber', JSON.stringify({ stand: s, zaehler: 1, zeit: Date.now() })), stand);
    await page.goto(NETZ_SEITE);
    const gesagt = await page.getByText('Aufgabe 1 ist beendet: Die Übung hat sich mit einer neuen App-Version geändert.').first()
      .waitFor({ timeout: 10000 }).then(() => true, () => false);
    const hinweis = await page.getByText('bitte die Seite neu laden', { exact: false }).count();
    const { aufgaben, kinder } = await page.evaluate(() => JSON.parse(localStorage.getItem('englisch-stunde-gastgeber') ?? '{}').stand ?? {});
    const namen = (kinder ?? []).map((k) => k.name).join(',');
    pruefe(
      'Lehrergerät: eine gespeicherte Aufgabe, die es in dieser Version nicht gibt, ist nach dem Neuladen beendet (Kinder bleiben)',
      gesagt && hinweis === 0 && namen === 'Mia' && Array.isArray(aufgaben) && aufgaben.length === 0,
      `gesagt=${gesagt} hinweis=${hinweis} kinder=${namen} aufgaben=${JSON.stringify(aufgaben)}`,
    );
  } catch (e) {
    pruefe('Alte Aufgabe nach Veröffentlichung ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

async function geraetEntfernenDoppeltipp(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const page = await context.newPage();
  const stand = {
    kennung: 'sdtip', version: 3,
    geraete: [{ id: 'haupt', name: 'Lehrergerät' }, { id: 'ipad-1', name: 'iPad 1' }, { id: 'ipad-2', name: 'iPad 2' }, { id: 'ipad-3', name: 'iPad 3' }],
    kinder: [{ id: 'k1', name: 'Mia' }, { id: 'k2', name: 'Lea' }, { id: 'k3', name: 'Tom' }],
    sitzt: { k1: 'ipad-1', k2: 'ipad-2', k3: 'ipad-3' }, aufgaben: [],
  };
  await page.goto(NETZ_SEITE);
  await page.evaluate((s) => localStorage.setItem('englisch-stunde-gastgeber', JSON.stringify({ stand: s, zaehler: 3, zeit: Date.now() })), stand);
  await page.reload();
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  const ipads = () => page.getByRole('group', { name: 'Geräte und Kinder' }).locator('strong').allInnerTexts();
  try {
    // The page settles first: the camera's failure opens „Antwort als Text einfügen“ and shows its reason, then the
    // invitation (some seconds later, WebRTC) takes the place of „Einladung wird vorbereitet …“ and clears the reason.
    // Each moves the cards below by 30 to 540 px; a click while they move hit the card, not „iPad 1 entfernen“.
    await page.getByTestId('einladung-link').waitFor({ state: 'attached', timeout: 15000 });
    await stehtStill(page.getByRole('button', { name: 'iPad 1 entfernen' }));
    await page.getByRole('button', { name: 'iPad 1 entfernen' }).click();
    await page.getByRole('button', { name: 'iPad 1 entfernen' }).waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForTimeout(450);
    // The status line „iPad 1 entfernt.“ now stands: the next removal moves iPad 3's card exactly into iPad 2's place.
    const k = page.getByRole('button', { name: 'iPad 2 entfernen' });
    await k.scrollIntoViewIfNeeded();
    const b = await k.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(150);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(450);
    const rest = await ipads();
    pruefe('Lehrergerät: Doppeltipp auf „iPad 2 entfernen“ entfernt genau ein iPad', rest.join(',') === 'iPad 3', rest.join(','));
  } catch (e) {
    pruefe('iPads entfernen ohne Abbruch', false, abbruch(e));
  }
  await browser.close();
}

/**
 * Reloading on the invitation-link page must not push a new history entry each time, and a forward onto the entry
 * of a closed page must not leave a page state behind that makes the next back do nothing.
 */
/**
 * Double taps at 320 × 568 (Slide Over, a small iPad window): the second tap of a double tap on a step button lands on
 * whatever the new view shows there — a level button of the next start page (it chose and saved Level 11 instead of
 * Level 2), a coin, an answer, a covered word, a figure. Each check taps a button twice 80–150 ms apart at the same spot
 * and compares the page (text and storage) right after the first tap with the page after the second: they must be
 * equal. A clip that starts to sound may add „⚑ Klingt falsch?“; that line is left out (sound is no step).
 */
async function doppeltippSchmal(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(String(e).slice(0, 160)));
  const zustand = () => page.evaluate(() => [
    ...document.body.innerText.split('\n').filter((z) => z.trim() !== '⚑ Klingt falsch?'),
    JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort())),
  ]);
  const oeffne = async (stueck) => {
    await page.goto(NETZ_SEITE);
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('englisch-namen', JSON.stringify(['Mia', 'Tom']));
    });
    await page.reload();
    const g = page.getByRole('button', { name: stueck, exact: true });
    await g.waitFor({ timeout: 10000 });
    await g.focus();
    await g.press('Enter');
    await page.getByRole('button', { name: /^(Los ▶|Weiterschreiben ▶)$/ }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(450); // opening the page stamps the step guard: a tap within 350 ms is ignored on purpose
  };
  // One tap; then wait out the guard.
  const tippe = async (knopf) => {
    await knopf.scrollIntoViewIfNeeded();
    const b = await knopf.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(450);
  };
  const doppelt = async (titel, knopf, dx = 'mitte') => {
    if ((await knopf.count()) === 0 || (await knopf.first().isDisabled())) {
      pruefe(titel, false, 'Knopf nicht gefunden');
      return;
    }
    await knopf.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(450);
    const b = await knopf.first().boundingBox();
    const x = dx === 'links' ? b.x + 20 : b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(80);
    const nachEinem = await zustand();
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(700);
    const nachZwei = await zustand();
    const neu = nachZwei.filter((z) => !nachEinem.includes(z));
    const weg = nachEinem.filter((z) => !nachZwei.includes(z));
    pruefe(titel, neu.length === 0 && weg.length === 0, neu.length + weg.length ? `neu: ${neu.slice(0, 3).join(' / ')} | weg: ${weg.slice(0, 3).join(' / ')}` : '');
  };
  const los = () => page.getByRole('button', { name: /^(Los ▶|Weiterschreiben ▶)$/ });
  try {
    for (const stueck of ['Geschichten · Lesen', 'Gespräche · Sprechen', 'Plus · Rechnen', 'Zahlen und Preise · Rechnen', 'Schreiben · Lesen',
      'Basiswortschatz · Vokabeln', 'Wörter in drei Schritten · Vokabeln']) {
      await oeffne(stueck);
      await doppelt(`Doppeltipp 320 px, ${stueck}: „Los ▶“ macht genau einen Schritt`, los());
      const weiter = page.getByRole('button', { name: /^Weiter/ });
      if ((await weiter.count()) && (await weiter.first().isEnabled())) {
        await doppelt(`Doppeltipp 320 px, ${stueck}: „Weiter“ macht genau einen Schritt`, page.getByRole('button', { name: /^Weiter/ }));
      }
      await oeffne(stueck);
      await doppelt(`Doppeltipp 320 px, ${stueck}: ein Level-Knopf wählt genau ein Level`, page.getByRole('button', { name: /^Level 2:/ }), 'links');
      await doppelt(`Doppeltipp 320 px, ${stueck}: „Namen ändern“ öffnet nur „Wer macht mit?“`, page.getByRole('button', { name: 'Namen ändern' }));
      await doppelt(`Doppeltipp 320 px, ${stueck}: „Los geht's“ schließt nur „Wer macht mit?“`, page.getByRole('button', { name: /^Los geht's/ }));
    }
    // The end page: „Nächstes Level ▶“ (once at its left edge, where Level 10 of the next start page lies, once in its
    // middle) and „Neue Karten ▶“.
    const zumEnde = async () => {
      await oeffne('Basiswortschatz · Vokabeln');
      await tippe(los());
      for (let i = 0; i < 60 && !(await page.getByText('Geschafft! 🎉').isVisible()); i += 1) {
        await tippe(page.getByRole('button', { name: /^(Weiter: .* ▶|Fertig ✓)$/ }));
      }
      return page.getByText('Geschafft! 🎉').isVisible();
    };
    if (await zumEnde()) {
      const naechstes = page.getByRole('button', { name: 'Nächstes Level ▶' });
      await doppelt('Doppeltipp 320 px auf „Nächstes Level ▶“ (links): der zweite Tipp wählt kein Level der neuen Startseite', naechstes, 'links');
      const gespeichert = await page.evaluate(() => localStorage.getItem('englisch-level'));
      const gewaehlt = await page.getByRole('group', { name: 'Level wählen' }).locator('[aria-pressed="true"]').allInnerTexts();
      pruefe('Doppeltipp 320 px auf „Nächstes Level ▶“: Level 2 ist gewählt und gespeichert', gespeichert === '{"basis":1}' && gewaehlt.join() === '2',
        `gespeichert ${gespeichert}, gewählt ${gewaehlt.join()}`);
    } else pruefe('Doppeltipp 320 px: Basiswortschatz bis „Geschafft!“', false);
    if (await zumEnde()) await doppelt('Doppeltipp 320 px auf „Nächstes Level ▶“ (Mitte)', page.getByRole('button', { name: 'Nächstes Level ▶' }));
    if (await zumEnde()) await doppelt('Doppeltipp 320 px auf „Neue Karten ▶“', page.getByRole('button', { name: /^(Neue Karten|Noch einmal) ▶$/ }));
    pruefe('Doppeltipp 320 px: keine Fehler auf der Seite', fehler.length === 0, fehler.join(' | '));
  } finally {
    await browser.close();
  }
}

async function verlaufErweitert(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  await page.goto('about:blank');
  await page.goto(`${NETZ_SEITE}#s=AAAAAAAA`);
  const zurueck = page.getByRole('button', { name: /Zurück zum Rad/ });
  await zurueck.waitFor({ timeout: 10000 });
  const laenge = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i += 1) {
    await page.reload();
    await zurueck.waitFor({ timeout: 10000 });
    await page.waitForTimeout(500);
  }
  const danach = await page.evaluate(() => history.length);
  pruefe('Verlauf: dreimal Neuladen auf der Einladungsseite lässt den Verlauf nicht wachsen', danach === laenge, `${laenge} → ${danach}`);
  await page.goBack({ timeout: 5000 }).catch(() => undefined);
  const rad = await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe('Verlauf: nach dem Neuladen schließt ein Zurück die Einladungsseite', rad);
  await page.goto('about:blank');
  await page.goto(NETZ_SEITE);
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).click();
  await zurueck.waitFor({ timeout: 10000 });
  await page.goBack();
  await page.getByRole('button', { name: 'Per QR aufnehmen' }).waitFor({ timeout: 10000 });
  await page.goForward({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  const zustand = await page.evaluate(() => history.state);
  pruefe('Verlauf: nach Zurück und Vorwärts trägt der Eintrag keinen Seitenzustand', zustand === null, JSON.stringify(zustand));
  await page.goBack({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(500);
  pruefe('Verlauf: nach Zurück und Vorwärts verlässt ein einziges Zurück die App', page.url() === 'about:blank', page.url());
  await browser.close();
}

/**
 * Closing a page with the system's back must leave the focus where closing it with the page's own „Zurück“
 * leaves it (the area of the page below), not on the page (BODY): a keyboard or VoiceOver user keeps their place.
 */
async function fokusNachSystemZurueck(engine, pruefe) {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const { page } = await seiteMitTon(context);
  const aktiv = () => page.evaluate(() => `${document.activeElement?.tagName}|${document.activeElement?.getAttribute('aria-label') ?? ''}`);
  const rad = page.getByRole('button', { name: 'Per QR aufnehmen' });
  const faelle = [
    {
      name: 'eine Übung',
      oeffnen: async () => {
        const k = page.getByRole('button', { name: 'Geschichten · Lesen' });
        await k.focus();
        await k.press('Enter');
        await page.getByRole('button', { name: /Zurück/ }).first().waitFor({ timeout: 10000 });
      },
      knopf: () => page.getByRole('button', { name: /Zurück/ }).first(),
      unten: () => rad.waitFor({ timeout: 10000 }),
    },
    {
      name: 'die Netz-Seite',
      oeffnen: async () => {
        await rad.focus();
        await rad.press('Enter');
        await page.getByRole('button', { name: /Zurück zum Rad/ }).waitFor({ timeout: 10000 });
      },
      knopf: () => page.getByRole('button', { name: /Zurück zum Rad/ }),
      unten: () => rad.waitFor({ timeout: 10000 }),
    },
    {
      name: 'die Meldungen-Seite',
      oeffnen: async () => {
        await rad.click();
        const m = page.getByRole('button', { name: '⚑ Gemeldete Aussprachen' });
        await m.focus();
        await m.press('Enter');
        await page.getByRole('heading', { name: 'Gemeldete Aussprachen' }).waitFor({ timeout: 10000 });
      },
      knopf: () => page.getByRole('button', { name: /Zurück/ }).last(),
      unten: () => page.getByRole('button', { name: /Zurück zum Rad/ }).waitFor({ timeout: 10000 }),
    },
  ];
  for (const f of faelle) {
    await page.goto('about:blank');
    await page.goto(NETZ_SEITE);
    await rad.waitFor({ timeout: 10000 });
    await f.oeffnen();
    await page.waitForTimeout(1500); // past the focus rescue's window after the opening key press
    const k = f.knopf();
    await k.focus();
    await k.press('Enter');
    await f.unten();
    await page.waitForTimeout(400);
    const ueberKnopf = await aktiv();
    await page.goto('about:blank');
    await page.goto(NETZ_SEITE);
    await rad.waitFor({ timeout: 10000 });
    await f.oeffnen();
    await page.waitForTimeout(1500);
    await page.goBack();
    await f.unten();
    await page.waitForTimeout(400);
    const ueberGeste = await aktiv();
    pruefe(`Fokus: „Zurück“ des Systems schließt ${f.name} wie der Knopf, nicht auf der Seite`,
      !ueberGeste.startsWith('BODY|') && ueberGeste === ueberKnopf, `Knopf: ${ueberKnopf}, System: ${ueberGeste}`);
  }
  // A focus the page set itself within the rescue's 60 ms window stays: the rescue moves the focus only when it fell
  // to the page. The page below takes the focus on a real control at 25 ms (as a page with a focus effect would).
  await page.goto('about:blank');
  await page.goto(NETZ_SEITE);
  await rad.waitFor({ timeout: 10000 });
  await faelle[0].oeffnen();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.addEventListener('popstate', () => {
      window.setTimeout(() => {
        const k = [...document.querySelectorAll('[role="button"]')].find((b) => b.getAttribute('aria-label')?.includes('Per QR aufnehmen'));
        k?.focus();
      }, 25);
    }, { once: true });
  });
  await page.goBack();
  await faelle[0].unten();
  await page.waitForTimeout(400);
  const eigener = await aktiv();
  pruefe('Fokus: ein Fokus, den die Seite nach „Zurück“ des Systems selbst gesetzt hat, bleibt', eigener.includes('Per QR aufnehmen'), eigener);
  await browser.close();
}

const alleZeilen = [];
for (const engine of engines) {
  const zeilen = [];
  const pruefe = (titel, ok, info = '') => {
    geprueft += 1;
    if (!ok) fehlgeschlagen += 1;
    zeilen.push(`${ok ? '✓' : '✗'} ${titel}${info ? ` – ${info}` : ''}`);
  };
  try {
    await uebungen(engine, pruefe);
    await namenAllerSeiten(engine, pruefe);
    await statusLesbar(engine, pruefe);
    await geschichteOhneSpeicher(engine, pruefe);
    await zweiTabs(engine, pruefe);
    await zweiFenster(engine, pruefe);
    await verbindung(engine, pruefe);
    await langeNamen(engine, pruefe);
    await tonBeitritt(engine, pruefe);
    await tonOhneEinladung(engine, pruefe);
    await antwortOhneVerbindung(engine, pruefe);
    await scannenNachEnde(engine, pruefe);
    await einladungVerbraucht(engine, pruefe);
    await losOhneNamenImVerbund(engine, pruefe);
    await neuladenVerlauf(engine, pruefe);
    await geraetEntfernenDoppeltipp(engine, pruefe);
    await alteAufgabeNachVeroeffentlichung(engine, pruefe);
    await doppeltippSchmal(engine, pruefe);
    await verlaufErweitert(engine, pruefe);
    await fokusNachSystemZurueck(engine, pruefe);
  } catch (e) {
    pruefe('Lauf ohne Abbruch', false, abbruch(e));
  }
  await ausgeben(`== ${engine}\n${zeilen.join('\n')}`);
  alleZeilen.push(...zeilen);
}
netz.server.close();
if (geprueft === 0) {
  console.error('Keine einzige Prüfung ist gelaufen.');
  await beenden(1);
}
await ausgeben(zusammenfassung(alleZeilen));
await beenden(fehlgeschlagen === 0 ? 0 : 1);
