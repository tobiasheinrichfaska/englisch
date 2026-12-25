# englisch

Eine Web-App mit Englisch-Übungen: Geschichten reihum lesen (mit Wort-für-Wort-Übersetzung),
Zeitformen, Schreiben, Gefühle, Gespräche, Erklären, Rechnen auf Englisch, Wortschatz und unregelmäßige
Verben. Alles, was vorgelesen wird, liegt als MP3 vor (Sprachausgabe mit [Piper](https://github.com/OHF-Voice/piper1-gpl)).

Mehrere iPads können eine Runde teilen, ohne Server: Das Lehrergerät lädt per QR-Code (oder Ton) ein, die
Geräte verbinden sich direkt im selben WLAN. Namen bleiben auf den Geräten.

Die App ist eine einzige HTML-Datei (React, Vite). Die Inhalte stehen als Daten in `data/`; ein kleiner
Python-Generator prüft sie, schreibt die App-Daten und druckbare Blätter.

> Die Oberfläche ist Deutsch, die Übungen sind Englisch. Der Code ist teils deutsch benannt.

## Loslegen

Mindestens: iPadOS 15.4 / Safari 15.4 (ältere Geräte zeigen nur eine leere Seite; ein Test prüft das, `app/tests/build/browser.test.ts`).
Ein Beitrittscode, der gepackt ist (Kompression), lässt sich erst ab Safari 16.4 lesen; Bildschirm-wach-halten (Wake Lock) gibt es ab 16.4, in der installierten App (Home-Bildschirm) erst ab iPadOS 18.4; davor fehlt nur es. Es greift ab dem ersten Tipp in der Stunde.

Voraussetzungen: Node.js ab Version 22.18 (steht auch in `app/package.json`), für den Generator Python 3.

```bash
npm --prefix app ci
npm --prefix app run build      # app/dist/ (index.html + MP3)
npm --prefix app run preview    # lokal ansehen
```

Inhalte ändern:

```bash
python build.py                 # prüfen und erzeugen
# MP3 für neue Texte, mit dem Python aus dem Piper-venv (einrichten: siehe CLAUDE.md)
.tmp/piper/venv/bin/python -I tools/vorlesen.py                # Linux
# .tmp\piper\venv\Scripts\python.exe -I tools\vorlesen.py      # Windows (PowerShell)
npm --prefix app test
```

## Prüfen

```bash
python -m pip install -r requirements-dev.txt && python -m pytest
npm --prefix app run lint
npm --prefix app test
npm --prefix app run pruefen    # Browserprüfung, einmalig: npx --prefix app playwright install chromium webkit (auf frischem Linux mit `--with-deps`)
```

Handtests für Menschen: [`manual_tests/`](manual_tests/README.md).

Fehler und Wünsche bitte als [Issue](https://github.com/tobiasheinrichfaska/englisch/issues) melden —
ohne Namen oder andere Angaben zu Personen.

## License

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)

This project is licensed under the **GNU Affero General Public License v3.0** (AGPLv3).
You are free to use, modify, and distribute this software under the terms of the AGPLv3.
If you use this software to provide a network service, you must make the full source code
of your modifications available to users of that service.

**Commercial License:** If you wish to use this software in a closed-source or proprietary
product, a commercial license is available. Contact: tobias.a.w.heinrich@gmail.com

See [LICENSE](LICENSE) for the full AGPLv3 text.
See [LICENSE_COMMERCIAL.md](LICENSE_COMMERCIAL.md) for commercial licensing terms.

Third-party parts of the built app: React, React DOM and scheduler (MIT), qrcode-generator (MIT), jsQR (Apache-2.0).
Voice: Piper with the voice `en_GB-cori-high` (public domain).
