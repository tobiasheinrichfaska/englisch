# CLAUDE.md — englisch

## Overview

Web app „englisch“ with English exercises, plus a small Python generator for its data and
printable sheets. One HTML file (React 19, Vite singlefile, strict CSP), UI German, exercises English.
Several iPads can share a round without a server (WebRTC, joined by QR code or sound). Names stay on the
devices.
Minimum: iPadOS 15.4 / Safari 15.4 (`build.target` `safari15.4`; no regex lookbehind, no API newer than that —
`app/tests/build/browser.test.ts` scans the built bundle). Wake Lock (installed app: iPadOS 18.4) and reading a
packed join code need 16.4.

## Branches and releases (binding)

| Branch | What it is | Published to |
|---|---|---|
| `main` | the released app | live (automatically after a merge) |
| `test` | the state being tried out | test area (automatically after a merge) |
| `feature/…`, `fix/…` | work | nowhere |

1. Start every change on a **new branch from `test`**. Never commit or push to `test` or `main` directly.
2. Open a pull request **into `test`**. It is merged only with green checks; then the test area updates.
3. The maintainer tries it in the test area (devices, sound, camera — `manual_tests/`).
4. Only after the maintainer's approval a pull request **`test` → `main`** is opened. **Only the maintainer
   merges into `main`** — a session never does, even with green checks.
5. After a release `main` and `test` hold the same state; a fix goes the same way.

Publishing is part of the workflow `.github/workflows/tests.yml`: after all checks of a push to `test` or
`main`, job `paket` builds (no secret) and job `veroeffentlichen` uploads with the password of that one
storage zone (environment `test` or `live`: secrets `BUNNY_STORAGE_PASSWORT` and `BUNNY_ADRESSE`, variable
`BUNNY_ZONE`; job runs no dependencies). Only changed files go up, `sw.js` and then `index.html` last,
nothing is deleted, and the result is read back. To publish again: run the workflow by hand on that branch.
A re-run of an old workflow run refuses to publish when the branch has moved on since.
The test area has no login.

## Rules

- **Public repository.** No real names, no personal data, no addresses, no names of private projects, no
  textbook material (copyright), no credentials. One exception, decided by the maintainer: the owner's name
  (copyright holder, `app/package.json`, `CONTRIBUTING.md`) and the contact e-mail address for commercial
  licences (`README.md`, `LICENSE_COMMERCIAL.md`) stay public.
- Product text German; code comments and commit messages English (identifiers are German).
- Data and logic stay apart from the UI (`app/src/logic/` is UI-free and unit-tested).
- Every fixed bug gets a test that failed before the fix.
- A new or changed text that is read aloud needs its MP3 (`python build.py`, then `tools/vorlesen.py` with the
  Python of the Piper venv, see „Piper einrichten“, then the tests); commit them together.
- Run the whole suite before a pull request: `python -m pytest`, `python build.py` (no changes left),
  `npm --prefix app run lint`, `npm --prefix app test`, `npm --prefix app run pruefen`.

## Piper einrichten

Once per machine or session, everything in `.tmp/piper/` (gitignored, about 325 MB). Linux:
`python3 -m venv .tmp/piper/venv`, then
`.tmp/piper/venv/bin/python -m pip install --only-binary=:all: -r tools/requirements-vorlesen.txt`.
Windows: `py -3.13 -m venv .tmp\piper\venv`, then the same with `.tmp\piper\venv\Scripts\python.exe`.
Voice from `https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/high/` into
`.tmp/piper/stimme/`: `en_GB-cori-high.onnx` (md5 `3474a80133d9a03e6870d2ac42c18806`),
`en_GB-cori-high.onnx.json` (md5 `0f7d42e77a99193006aa34a34442f5e0`), `MODEL_CARD`
(md5 `12db31ecedf1d6458a215d3012339a20`). The voice is public domain. Use another voice only after reading
its MODEL_CARD (some need a credit, some are non-commercial).

Make the MP3 files with the venv's Python (any other lacks Piper): Linux
`.tmp/piper/venv/bin/python -I tools/vorlesen.py`, Windows
`.tmp\piper\venv\Scripts\python.exe -I tools\vorlesen.py`.

## Project Directory

| File/Folder | Purpose |
|---|---|
| `build.py` | Validates the data, writes `stunden/` (printable pages) and `app/src/daten/` |
| `src/logic/`, `src/render/` | Generator rules (pure) and HTML rendering |
| `data/app.json`, `data/app/` | Exercises, levels and their contents |
| `data/vocab/`, `data/lessons/` | Word lists and two reading texts |
| `stunden/` | Generated printable pages |
| `tools/` | MP3 generation (Piper + LAME), PDF printing (Windows, Edge) |
| `tests/` | pytest for generator and tools |
| `app/src/logic/` | Exercises, writing, words, coins, messages, shared round, navigation, focus rescue, network codes, sound modem (pure) |
| `app/src/io/` | Storage, WebRTC, camera, microphone, audio, the browser's history (`seitenVerlauf.ts`) |
| `app/src/build/`, `app/scripts/` | Build steps (CSP, licence notices), icons, publishing (`veroeffentlichen.ts`) |
| `app/src/ui/` | React |
| `app/public/vorlesen/` | One MP3 per text read aloud |
| `app/tests/` | vitest and the browser checks (`tests/e2e/pruefen.mjs`) |
| `manual_tests/` | Instructions for a human tester |

## Licence notices

The build appends the licence texts of the app's dependencies (and theirs) to `index.html` as one HTML comment
(`app/src/build/lizenzen.ts`, called in `app/vite.config.ts`). It fails when a package has no licence text;
for a package that ships no `LICENSE` file the text is kept in `lizenzen.ts`.

## Data model

No server data. The exercise data come from `data/` through `build.py`; the lesson state of a shared round
lives on the teacher's device (`app/src/logic/stunde/typen.ts`). `docs/data-model.html` is not written yet.

## Known Limitations

- Below Safari 16.4 the screen may go dark in a round (no Wake Lock), and a packed join code made by a newer iPad
  cannot be read (no DecompressionStream); everything else works from 15.4. In the installed app below iPadOS 18.4 the
  lock is granted but does nothing (WebKit bug 254545).
- Safari grants the Wake Lock only after a tap: a joined, rejoined or reloaded iPad is protected from its first tap in
  the lesson on (below Safari 17 again after every return to the page).
- Publishing deletes nothing: files of older versions stay in the storage until removed by hand.
- A publication replaces the page of an open lesson at the next reload.
- Devices of one round on different app versions can show different cards (each builds them from its own data). They
  compare fingerprints per level (`logic/stunde/passung.ts`) and say which device to reload; the round goes on. An app
  from before that (release of 2026-12-16) cannot compare: it is named in every task, also where the cards are the same.
- A second browser tab on the same host device restores the stored lesson as a second host (both tabs write
  `englisch-stunde-gastgeber`); the iPad side has guards (`imBild` in `io/wiederaufnahme.ts`, windows side by side ask
  each other in `io/fenster.ts`), the host has none. A window with an app from before that (release of 2026-12-16) does not
  answer: next to it the lesson still moves back and forth until it is reloaded.
- The branch protection forces pull requests with green checks, it cannot tell who clicks merge.
- `docs/data-model.html` and `docs/` in general are missing.
- The hosting must send `Permissions-Policy: camera=(self), microphone=(self)` for camera and microphone.
- Joining by sound is untried on real devices; the answer of a joining iPad is still a QR code for the
  teacher's camera.
- One invitation admits one iPad; several join one after the other.
- The system back gesture does nothing in a running round and on the rejoin page; leave through the page's own
  buttons. Exception: in Safari from iPadOS 16 a page whose history entry was made without a tap (a task that arrives at
  the wheel, a round or rejoin page shown by itself at a start) is protected only from the first tap in it on; a swipe before that leaves the app when another site was
  open before it in the tab (WebKit skips history entries pushed more than 10 s after the last tap).
- „entfernt“ is told only until the Lehrergerät reloads (`entfernte` in `StundeKontext.tsx` is memory-only); afterwards a removed iPad joins as a new iPad without a notice.
- The story of „Schreiben“ stays on the iPad it was written on and goes with the last name: „Wer macht mit?“ asks first; when the
  teacher takes the last child off the iPad it waits until other children come or the lesson is over there, then goes without a
  notice on either device.
- The Unicode denylist for emoji (test) is maintained by hand.
- The browser checks run in Chromium on Windows and in WebKit on Linux (the Windows runner has no audio device
  and its WebKit has no WebRTC); a hung run can be started again.

## Open points

- Last release: #267 (2026-12-16). `test` may be ahead of `main`; what waits for the next release:
  `git fetch`, then `git log origin/main..origin/test --oneline` (empty: same state). The maintainer tries the test
  area first, then `test` → `main`.
- Hand tests still open on real iPads (not tried before the release of 2026-12-16): MT-HM, MT-BF, MT-ZP, MT-DS, MT-BA, MT-VG, MT-FR, MT-MZ, MT-UE, MT-NM (`manual_tests/07_app.md`), MT-82 (double tap and held key, needs a real iPad), MT-60 (screen stays on after one tap), MT-83 (hint „Bitte die Seite neu laden“ at a different app version), MT-85 (refused iPad, reason text) and MT-86 (two windows on one iPad) (`manual_tests/08_netz.md`) (MT-VG: system back gesture, reload and forward on a real iPad; MT-FR: focus rescue with an external keyboard and VoiceOver; MT-MZ: dragging a coin must not swipe the page; MT-UE: hidden headings in the VoiceOver rotor; MT-NM: what VoiceOver and voice control read for covered words, conversation lines, cards, levels and answers).
- Also open on real iPads: MT-39 (new steps), MT-45 (re-enter the names), MT-32 step 4 (camera refused at the teacher's device).
- Not tried on real devices: sound join (MT-76 and following). Open from the audit, waiting for that test:
  `resume()` timeout, 20 s hint and receiver buffer cap in `logic/ton/modem.ts` and `io/ton.ts`.
- To decide: after a task, „Zurück zu den Übungen“ on an iPad shows the join page it came from, not the
  wheels; the browser check holds this behaviour on purpose.
- The place renewal holds at most one old place per iPad (it lives at most 10 minutes); a newer one replaces it.
  An iPad whose identity changes at reload becomes a new „iPad N“ and leaves a ghost place.
- Known and left: a place is removed a moment before the new one arrives (under 1 s).

## Development server

Port 5178 (`npm --prefix app run dev`); ask before starting a server.
