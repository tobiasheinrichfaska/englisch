# AUDIT_STAND.md — handover of the audit waves (state 2026-12-25, after round 106)

For a new session: read `CLAUDE.md` first (binding rules), then this file. It records what the audit waves
did, how they are run, and what is open. It is a snapshot, not a rule; delete it when the audit is closed.

## Handover to a new chat (Claude Code Web) (paused 2026-12-25 after round 106)

The stop condition was reached (rounds 91 and 92 clean) and the work paused; the maintainer asked for it to go on the
same day, so a third cycle ran from round 93 to 106. Then the maintainer paused the work again (goal not reached). The
counter is **0** after round 106; the next round is 107. A new chat starts nothing on its own. A new Claude Code Web chat has a fresh clone: `.tmp/` and the old scratchpad are
gone, so everything needed is in this file and `CLAUDE.md`.

- **Rule for the main chat (maintainer, binding):** short and crisp, 1–2 German sentences per event, no rambling,
  no repetition. Report only: a new finding, a merge, a finished round (with the counter), the stop condition.
  A notification that brings nothing new gets „Keine Änderung.“ Details belong in agent briefs, not in the chat.
- **Open PRs:** none. `main` is the release #267 (with #268); everything after it is on `test` only:
  `git log origin/main..origin/test`.
- **Next steps (only on request):** the maintainer tries the test area (hand tests under „What stays with the
  maintainer“). A `test` → `main` PR is opened only after their approval, and only the maintainer merges it.
  A new audit wave starts with the counter at 0.
- **Auditor brief for a new wave:** rebuild it from this file — the counting rule (Standing order), the five
  areas, read-only rules (scratch only, no dev server), output „NO FINDING“ or per finding ID/file:line/evidence/
  failure scenario/fix, plus the „Known and left“ list and every „not counted“ note here; never report those again.
  Each auditor uses a new method (earlier ones: code reading, mutation, a11y-tree crawler with double taps,
  interrupted flows, data read in full, and those under „Methods of rounds 93 to 106“).
- **Start prompt:** „Lies `CLAUDE.md` und `AUDIT_STAND.md`. Die Qualitätsverbesserung ist pausiert; warte auf
  meinen Auftrag. Hauptchat kurz und knapp.“

## Standing order from the maintainer

- Fix the defects found. Run full audit waves with **refutation and repair**: every finding is first checked
  by an independent read-only skeptic (it must confirm or refute with evidence), only a confirmed finding is
  fixed, with a test that fails before the fix (mutation-proven).
- Merge your own fix PRs into `test` once both checks are green and the PR is `clean`; keep working.
- **The goal is two consecutive whole-project waves without any finding** in all five areas below.
- **What counts as a finding (maintainer decision, from round 39):** behaviour defects, accessibility defects,
  docs or manual tests that mislead a tester, and breaches of the `CLAUDE.md` rules. Unpinned guards,
  surviving mutants and missing tests do **not** count; mutation testing is only a tool to expose real
  defects. (Rounds 37 and 38 each found one real defect and many unpinned guards; the guards kept the
  counter at 0 without improving the product.)
- **Never merge into `main`.** Only the maintainer does, after trying the test area. A `test` → `main` PR is
  opened only after the maintainer's approval.

## The five audit areas of a wave

1. Stunde/Netz: shared round, `logic/stunde/*`, `ui/stunde/*`, `io/netz.ts`, `io/wiederaufnahme.ts`.
2. Ton/Shell: sound modem (`logic/ton/modem.ts`, `io/ton.ts`), app shell, navigation, focus rescue.
3. Daten/Generator: `data/`, `src/`, `build.py`, pictures, glosses, conversation graphs, MP3 manifest.
4. Übungen/UI: all exercises, keyboard and touch operation, 44 px targets, accessible names.
5. Build/Doku/e2e: CI workflow, publishing, CSP, licence notices, `manual_tests/`, docs against code, test
   gaps found by mutating guards and re-running the suites.

Method that worked: one brief per wave (the common rules, the current `origin/test` hash, a summary of earlier
rounds, the list below of "known and left"), one read-only auditor per area, one skeptic per finding, one fixer
per confirmed finding (own worktree, branch from `test`, PR into `test`). Mutation-prove every new check.

## State

- `origin/test` at `39e136d` (after #295; later commits: `git log origin/main..origin/test`). `main` was released from `test` via #267 (2026-12-16);
  #268 was released with it; #269 and later are on `test` only until the next release.
- Rounds 37 and 38 (fixed, merged): #155 to #161 (accessible name of "⚑ Klingt falsch?", wheel label
  contrast, unpinned guards in publishing, Stunde, `io/` and the generator). The Dependabot alert on
  `minimatch` is stale (`test` locks 11.0.10); resolved by the release `test` → `main` (#267, 2026-12-16), which
  also brought the fixed `cross-spawn`.
- Rounds 39 to 44 are done, with the counting rule above. Findings and PRs merged into `test`:
  - Round 40: #168 coin accessible names (£/p).
  - Round 41: #169 live regions for a removed iPad and for "Kopieren"; #170 the sound sender resumes after an
    interruption; #171 `lang=en` on the Meldungen text; #172 an open invitation is renewed after sleep or
    going online; #173 forced-colors button borders and the chosen level underlined.
  - Round 42: #174 the hub button "Per QR aufnehmen" stays visible on short landscape screens; #175 Schreiben
    showed a stale speaker; #176 wording of MT-85.
  - Round 43: #177 MT-45 (re-enter the names; README note `--with-deps` for Playwright); #178 the end page
    line "Alle sind drangekommen." is made true (`drangekommenText`); #179 long names wrap at 320 px; #180 a reader without an iPad is named
    (`dranZeile`); #181 the end of a round is announced to screen readers.
  - Round 44: #183 the camera denied/missing hint on the teacher device was cleared at once by the first
    invitation (`kameraHinweis`); #184 a clear German message for a too-low microphone sample rate, and the
    sound sender refuses a low rate (`AbtastrateZuNiedrig`); #185 identical repeated feedback messages are
    re-announced to screen readers (`hoerbar()` appends a no-break space on every odd event). Caveat for #185:
    untested with a real screen reader; NVDA/JAWS in Firefox may stay silent on whitespace-only changes.
  - Round 45: #187 identical repeated speaker and shared-round messages are re-announced.
  - Round 47: #189 verb-neutral refusal texts; #190 forced-colors underline for the chosen Schreiben/Aufgaben/coin
    answer; #191 a vocab id without a valid form is a FEHLER.
  - Round 48: #192 the Meldungen "Text kopieren" status line is announced (`hoerbar`); #193 Schnappen and "Hör zu"
    texts are verb-aware and "Blättern" is capitalised; #194 an empty or blank level `name` is a FEHLER.
  - Round 46: wording of MT-39 step 2 (reload of a removed iPad) and of MT-HM step 3 / MT-BA step 1.
  - Round 49: #195 the navigation frame's `role=status` is always mounted (WCAG 4.1.3), plus a browser-check fix:
    the hub is clicked by role after returning to the wheel (a raw `mouse.click` at a box read before the
    ResizeObserver resize missed the hub; it caused the CI timeouts at "Beitreten (iPad)" on #189 and #195);
    #196 long English words shrink to fit 320 px (`wortgroesse.ts`, CSS `min()`).
  - Round 50: #199 live regions in Stunde/Netz were mounted together with their text, so the text was not
    announced (WCAG 4.1.3); a new `ui/Ansage.tsx` keeps the regions always mounted in NetzSeite, GemeinsameRunde,
    Fuss, GeraeteUndKinder, AmGeraet, WiederBeitreten, WortRunde, MuenzRunde, WahlKarte, Runde, Teilnehmer and
    SchreibRunde; regions that mount with their page, phase or card are deliberately left. #198 a regression of
    #196: a multi-word token was shrunk by its whole length instead of its longest word (`laengstesWort`).
  - Round 51: no finding in all five areas (the first clean round).
  - Round 52: #201 the manual tests in `manual_tests/07_app.md`, `08_netz.md` and `09_level.md` described Gespräche
    as if the text were visible from the start, but the conversations open in listening mode; #202 a long unbroken
    word in a written story ran past the card at 320 px (`NAME_UMBRUCH` in SchreibRunde Erzaehlung and the Meldungen
    list). Found while fixing: #203 `pruefen.mjs` output was cut at 64 KiB because of `process.exit` before stdout
    drained, which hid failing checks (new `app/tests/e2e/ausgabe.mjs`); #204 the double-tap step guard measured
    handler time, so on a slow device a double tap skipped a step; it now uses the event's own `timeStamp`
    (`entprellen.ts`). MT-82 on a real iPad remains the device check.
  - Round 53: #207 long child names (20 letters) overflowed at 320 px in shared rounds (turn pill, Schnappen button,
    Steuerung order list and chooser), fixed with `NAME_UMBRUCH`; #206 a JSON syntax error or invalid UTF-8 in a data
    file ended `build.py` in a traceback that named no file, now a `DatenFehler` with `FEHLER <datei>: … Zeile/Spalte`
    (a BOM is accepted). Found while fixing: #208 the browser check for the wrong-number focus in Münzrunde depended on
    luck (it failed in about 1 of 730 runs and aborted the run); it now tries up to 20 times and has no stray „Zurück“.
  - Round 54: findings in Stunde/Netz, Daten and Übungen/UI; Ton/Shell and Build/Doku were clean (the full Chromium
    `pruefen` run passed in Build/Doku). #210 four stories said „X is red.“ for blushing where the text must read „goes red“
    (MP3s regenerated), and `build.py` now rejects a story and a conversation with the same name; #211 long names and
    wide selects overflowed at 320 px: root `overflow-wrap: break-word` (`main.tsx`), `NAME_UMBRUCH` on the
    SchreibRunde chip and the „Fertig ✓ – weiter“ button, the selects in `ui/stunde` use the style `AUSWAHL`
    (`maxWidth` 100%, `minWidth` 0, `contain: paint`, because WebKit counts a select's widest option into the scroll
    width of its ancestors), the Fuss reader line has `NAME_UMBRUCH` and its button row wraps, new browser check
    `langeNamen`; #212 `RAD_FREIRAUM` padding so that „Weiter“ is never under the wheel.
  - Round 55: Stunde/Netz, Ton/Shell and Build/Doku were clean (the full Chromium `pruefen` run passed, 774 checks);
    findings in Daten and Übungen/UI. #214 the g6 title gloss reads „Der neue Junge“ (adjective in lower case, pinned
    in `tests/test_glossen.py`); #215 `manual_tests/07`: the glosses of MT-22 and MT-42 are upright („klein und blau“,
    italic removed since #109), MT-22 has the turn pill below the card and „🔊 Anhören“, in MT-HM the bubble appears
    after „Weiter“; #216 the „Neu anfangen?“ popup has the width `min(280px, 100vw − 24px)` and `border-box` (it was
    8 px past a 320 px screen).
  - Round 56: Ton/Shell and Build/Doku were clean (the full Chromium `pruefen` run passed, 760 checks); findings in
    Daten, Stunde/Netz and Übungen/UI. #218 children address the teacher with „Sie“ in the German glosses (g5, g7;
    pinned in `tests/test_glossen.py`; the conversations keep „du“ throughout on purpose); #219 Tabu with „Schnappen“:
    an open card no longer says „Rate mit – … erklärt“ but „🤫 Wer „Ich erkläre!“ tippt, sieht die Karte – die anderen
    raten.“, the Schnappen label for secret levels no longer claims „alle sehen den Text“, MT-81 steps 6 and 7;
    #220 „Neu anfangen?“ closes when focus leaves it, on a tap or Escape outside, and on a step change
    (`logic/navigation/aufklapper.ts`, `pruefen` checks, MT step 5c in `09_level.md`).
  - Round 57: Daten and Build/Doku were clean (the full Chromium `pruefen` run passed, 767 checks; the local WebRTC
    timeouts of round 56 did not reproduce); findings in Ton/Shell, Stunde/Netz and Übungen/UI. #222 secret Tabu
    levels never use „Erst zuhören“ (checkbox hidden, the host ignores the flag, no „Vorgelesen ✓“ lock; MT-81
    step 8); #223 MT-50 step 5c names „Namen ändern“ as the focus after two Tabs, and Escape on the „Level N“ button
    closes „Neu anfangen?“; #224 MT-DS and MT-ZP no longer name a fixed shuffled word or amount; #225 „Zahlen und
    Preise“ asks „Neu anfangen?“ on the first amount once the child did something there.
  - Round 58: Stunde/Netz, Ton/Shell, Daten and Build/Doku were clean (the full Chromium `pruefen` run passed, 773
    checks); one finding in Übungen/UI. #227 the rows of an explain (Erklären) card have screen-reader names by what
    they are: „Das Wort“ for the big word, „Satz 1…N“ for the example sentences without a gap (before: „Satz 1“ for
    the word, the heading „So kannst du es erklären“ as the name of the first sentence, then „Satz 3…“); the generic
    „Satz N“ counts only unnamed rows (`zeilenName` in `app/src/logic/uebungen/runde.ts`).
  - Round 59: no finding in all five areas (the second clean round overall, the first after round 58): the full
    Chromium `pruefen` run passed (776 checks), layout sweeps of every exercise at 320x568 and 1024x768, 770
    accessibility snapshots, render sweeps of every shared-round mode.
  - Round 60: Stunde/Netz, Ton/Shell, Daten/Generator and Build/Doku were clean; one finding in Übungen/UI. #230
    Schreiben „Ja, Geschichte löschen“ now also resets the draft text, the mode „Erzählen“, the figure and „alle
    zeigen“ (before, a deleted story left these behind in the new one); vitest `neue-geschichte-entwurf.test.ts`
    and a browser check in `pruefen`.
  - Round 61: Ton/Shell, Daten and Build/Doku were clean (the full Chromium `pruefen` run passed, 777 checks); four
    manual-test wording findings. #232 MT-57 step 1 names the pill „Jetzt spricht“ at the bottom above „Erst
    wählen“, and MT-54 step 4 says the page asks „Neu anfangen?“ (answer „Ja, neu“); #233 MT-34 step 3 lists the
    children in registration order („Lea, Tom, Ben“), and MT-71 step 2 rejoins via „Code scannen“ / „Wieder
    beitreten“.
  - Round 62: Build/Doku was clean; five groups of findings fixed. #235 manual tests: MT-39 step 3 says Tom and
    Ben are seated automatically at the rejoined iPad and that its answer is held to the teacher's camera; MT-82
    precondition „Erst zuhören“ on; MT-36 step 6 says the ticks are all set again after each task. #236
    preconditions: MT-55 (no story yet), MT-53 and MT-50 (tap 1 if another level is green). #237 the kangaroo
    helper word is „pouch“ instead of „bag“ (with its MP3 and a pytest pin). #238 double-tap guard on „↩ Letzten
    Teil zurücknehmen“ and on „Neue Geschichte“ → „Ja, Geschichte löschen“ (vitest and browser checks). #239 a
    read-aloud clip that starts after the 4 s limit now clears its own „Vorlesen hat nicht geklappt“ hint (vitest
    and the browser check „Vorlesen spät“).
  - Round 63: Ton/Shell and Build/Doku were clean (the full suite incl. 774 Chromium browser checks passed); three
    groups of findings fixed. #241 manual tests: MT-39 step 3 (the invitation is already on the host's „Einladen“
    page; iPad 2's answer goes to the teacher's camera before the removal message), MT-68 step 3 (the iPad goes
    straight back into the running exercise; the name line is practically never seen), MT-60 (an iPad below 16.4
    rejoins by itself first, else „Wieder beitreten“). #242 Erklären helper words: river „bank“ (was shore) and
    cucumber „gherkin“ (was pickle), British English, with their MP3s and pytest pins. #243 a double tap or held
    Enter on a name's „✕“ removed two names and could delete the stored story; now guarded by the shared step
    guard and `ohneTastenwiederholung`; „Los geht's“ stamps the guard too (its claimed card skip was not
    reproducible).
  - Round 64: Daten, Ton/Shell and Build/Doku were clean (the full suite incl. 778 Chromium browser checks
    passed); two groups of findings fixed. #245 manual tests: MT-ZP step 6 (with an amount of £1 „zu wenig“ is
    impossible in level 1: lay it right first, check on the next task), MT-MZ step 3 (no longer promises the
    round stays after a swipe; swiping back restarts it, known), MT-55 step 6 order „Mia und Rex“. #246
    double-tap and held-Enter guards in the shared round: a child's „✕“ on the teacher device removed two
    children, „iPad N entfernen“ removed two iPads, and a double tap on „Ich lese!“ sent all devices one card
    back; now guarded (vitest and 3 browser checks). Not counted: MT-76 step 2 camera prompt before the mic
    button; Safari 15 overscroll-behavior and worker-src (caught, harmless); the ↑/↓ double tap undoes itself.
  - Round 65: Ton/Shell, Daten and Build/Doku were clean; two findings fixed. #248 „Ich lese!“ in Fuss refuses a
    tap within 350 ms of a step change (a double tap Zurück → „Ich lese!“ no longer grabs an open card). #249 app-wide
    step guard: the level buttons check and stamp it, so a double tap on the end-page „Nächstes Level ▶“ at 320x568 no
    longer saves Level 10/11; the exercise page drops button taps within 350 ms of a step change; all page, step,
    level and removal buttons are guarded. Not counted: Daten bag = Tasche, missing glosses for names and „Oh“,
    ride/riding on the horse card, Lea pronounced „Lee“, Santa/sports teacher; Ton MT-83 wording, `vorlesenFehler`
    hint clear.
  - Round 66: all five areas were clean (counter 1). Not counted: on a child iPad „Zurück zu den Übungen“ on the
    finished page is unguarded (away from „Weiter ▶“, loses nothing); the 350 ms refusal after opening an exercise
    or after „Zurück“ is the intended #249 guard.
  - Round 67: Ton/Shell, Daten, Build/Doku and Übungen/UI were clean; Stunde/Netz had one finding, fixed in #251:
    „Code scannen“ on „Wieder in die Stunde?“ now opens the camera directly also after a disconnect without a
    reload (MT-38 step 4 note). Counter back to 0. Not counted: picture choices (❌ before 🚶🎬 in a question,
    „Bring“ 🎁), „thank you=danke euch“ literal gloss; packed invitation below iPadOS 16.4 (known); choosing a level
    on the Schreiben start page drops a half-typed line.
  - Round 68: Daten and Build/Doku were clean; two findings fixed. #253 the `scannen` flag of #251 is single-use
    (before, a later connection drop during a task turned the camera on and hid the rejoin panel; found by
    Ton/Shell and Stunde/Netz; MT-68 step 5). #252 the conversation instruction fits listening mode: „Wähle einen
    Satz und sag ihn.“ while the text is hidden (MT-57 step 1, MT-HM). Not counted: an iPad that joined via the
    Netz page shows the Netz-page panel rather than the heading „Wieder in die Stunde?“; „Neue Karten ▶“ on fully
    shuffled levels only reorders.
  - Round 69: Daten, Build/Doku and Ton/Shell were clean; findings fixed. #256 the app drops `netz.eingeladen` once
    the device is an iPad in a lesson (`einmaligesVerbraucht` in `logic/navigation/zurueckSeite.ts`; the host keeps
    it for the „leitet selbst eine Stunde“ warning), so after „Stunde beenden“ or a removal during a task the iPad
    shows no „Beitreten ▶“ and no automatic `mitCode`; the „Gerät aufnehmen“ choice page shows the lesson message
    when there is no session (MT-39 step 7). #255 the listening hint of `WahlKarte` has no „dann einen Satz
    wählen“ on iPads that are not on turn. #257 a browser check fix, not an app defect: `geraetEntfernenDoppeltipp`
    waits for the invitation and a still button (`stehtStill`); the WebKit failure was a click during layout shift.
    Not counted: „Code scannen“ does not stamp the step guard (same class as „Per QR aufnehmen“).
  - Round 70: Daten, Build/Doku and Ton/Shell were clean; two findings fixed. #258 the Schnappen pill says „Schnapp
    dir den Text!“ only on a device that can grab (`kannSchnappen`, `offenFuer`); host „Noch offen – die Kinder
    schnappen.“, other iPads „Noch offen.“ (MT-64). #259 `eroeffnen()` clears the message, and the 20 s fade
    (`meldungFrisch`) now applies to the wheel and the Netz choice page (MT-39 step 8). Not counted: a teacher
    device that opened an invitation link keeps it after its own „Stunde beenden“ (intended by #256); Daten
    judgement calls („sheep“ helper word, Tom thirteen, „one pound five“).
  - Round 71: Build/Doku was clean; two findings fixed. #260 the join page shows the message only while
    `meldungFrisch`, and `eroeffnen()` also resets `verbunden`, `ansicht`, channels, missed/sent/reported lists,
    clock, `hatteKinder` and `namenAusstehend` (no stale „Verbindung zu Lehrergerät beendet“ card, no late „hallo“
    turning the new host into an iPad; MT-39 step 8). #261 `verbBei`: the story choice step says „wählt“ /
    „Ich wähle!“ in the shared round (pill, Fuss, grab button), and the host pill with nobody able to grab says
    „Noch offen – kein Kind kann schnappen. Unten ein Kind wählen oder weiterblättern.“ (MT-36 step 2, MT-64
    step 6). Not counted: „… selbst sagen“ levels use the verb „liest“.
  - Round 72 (base `c1c5e37`): all five areas were clean (counter 1).
  - Round 73 (base `c1c5e37`): Daten, Ton/Shell and Build/Doku were clean; two findings fixed, counter back to 0.
    #263 the teacher device kept a refused action's message while iPads changed the state; the host now clears
    `meldung` when an accepted iPad request changes the state (MT-72 step 3). #264 on an iPad in a lesson without
    names, „Los geht's“ with a typed name needed two taps (`leer` in `logic/uebungen/seite.ts`; MT-72 step 4).
    #262 recorded rounds 69 to 71.
  - Round 74 (base `5cc49de`): Daten, Ton/Shell and Build/Doku were clean; one finding fixed, a regression of #264
    found by both Übungen/UI and Stunde/Netz. #265 after a refused „Los geht's“, the first name added with „Dazu“
    jumped into the round; UebungSeite `onNamen` now also calls `namenAendern`. Not counted (decided): after a
    refusal, the teacher device seating a child on that iPad starts the round.
  - Round 75 (base `6a3739f`): all five areas were clean (counter 1).
  - Round 76 (base `6a3739f`): all five areas were clean (counter 2). **Stop condition reached:** two consecutive
    complete audits without a finding.
  - A second cycle started at round 77 (look for what earlier rounds missed, vary the methods: fuzzing, browser
    runs, less-visited files). Counted findings and PRs merged into `test` (#268 before it: test-only wait in
    `pruefen`):
  - Round 77: #269 `CLAUDE.md` „Open points“ and this file's status after the release.
  - Round 78: #270 print fit check for story pages and sentence cards (`src/logic/fit.py`); #271 focus rescue skips
    a woken `FOKUS_ZEILE` reorder arrow (MT-80 step 6); #272 „Nein, weiter“ and a tap next to „Neu anfangen?“ only
    close it and stamp the step guard (MT-50 5c').
  - Round 79: #273 MT-80 steps 6–7 name Lea as the reader; #274 print fit: role names wider than the speaker pill
    refused, fixed line height on print pages, zoo limit 11 lines; #275 the held press that closes „Neu
    anfangen?“ from outside is swallowed (`folgeKlickSchlucken`).
  - Round 80: #276 ABC list words wider than their cell refused; #277 MT-50 5c' taps the hidden result „?“.
  - Round 81: #278 the arithmetic choice covers both ranges evenly (`gleichmaessig`).
  - Round 82: #279 MT-58 example card, `tests/test_manual_tests.py` checks the arithmetic examples; #280
    `gleichmaessig` also balances the result (Bis 20 reaches 18, Bis 10 covers 1–10, MT-50 example 29 + 43).
  - Round 83: #281 levels with at most 100 tasks take all tasks; #282 Steuerung shows no empty order box with one
    child and no next cards.
  - Round 84: all five areas were clean (counter 1).
  - Round 85: #283 blank required texts in lessons and the app menu refused (`is_text`); #284 the focus goes to
    the „Einladung“ group when the invitation is replaced without a press, the Ton button stays (MT-76 step 11);
    #285 a ruled-out number in Zahlen und Preise L5 is named „<Betrag>, falsch“. Counter 0.
  - Round 86: #286 blank optional texts and brace-only level names refused; #287 „Der Ton läuft in Schleife“ only
    while an invitation plays; #288 general focus rule without a press (`logic/fokus/rettung.ts`, groups
    „Verbindung: iPad N“ and „Beitreten“, MT-FR step 15).
  - Round 87: #289 MT-FR step 15 preconditions; #290 app words without a letter or digit are a FEHLER.
  - Round 88: #291 restored host tasks that no longer fit the data are dropped with a notice (MT-83 step 3).
  - Round 89: #292 MT-83 steps 3–4 (wheel status line, „Per QR aufnehmen“); #293 the Schreiben story is kept in
    memory when storage is blocked.
  - Round 90: #294 names and level are kept in memory when storage is blocked (also sent at a join).
  - Round 91 (base `769338a`): all five areas were clean (counter 1).
  - Round 92 (base `769338a`): all five areas were clean (counter 2). **Stop condition reached again:** two consecutive complete
    audits without a finding.
  - Third cycle (from round 93, new methods each round):
  - Round 93 (base `b1fd622`): Stunde/Netz, Ton/Shell, Übungen/UI and Build/Doku were clean (model and provider
    simulation, modem distortion, failure injection, every level played by keyboard and touch, hand tests acted out,
    847 Chromium checks). One finding in Daten: #297 „Five minus five is“ said „fiv“ again (its entries in
    `IN_TEILEN` went with #278, the sum came back with #281); two more sums said „fave“, „Ten plus fifty is“ held
    0.74 s of silence. A test now lists the closed sums for good.
  - Round 94 (base `ffd2378`): Ton/Shell was clean; four findings, fixed in one PR. „Dazu“ on the teacher's device
    sits in a group named after its iPad; „… ist schon dabei.“, „Mehr als 30 …“ and „Wer sagt das? …“ go once their
    cause is gone; „Sixty minus thirty is“ said „thirteen“ and „Thirty plus sixty is“ „sixteen“ (respoken); the
    release status in `CLAUDE.md` no longer goes stale. Speech sweep over all 5,458 clips: no other wrong number.
    **For a new take of „… thirty is“:** Piper says „thirteen“ in about 9 of 12 takes — make several, choose with a
    phoneme recogniser (wav2vec2 `lv-60-espeak-cv-ft`) and Vosk, not by the length gates.
  - Round 95 (base `2893ac4`, content of #298): Übungen/UI was clean; findings in the other four areas, fixed in one
    PR. The wake lock is asked for again with the next tap (Safari refuses it without a tap in the last 5 s: joined,
    rejoined and reloaded devices went dark), the docs name iPadOS 18.4 for the installed app; removing a child without
    a device, or ending one of two finished tasks, with the keyboard no longer moves the focus to a button that starts a
    task; the build refuses unknown (mistyped) fields and a second „=“ in a word pair; „Dies Keks“ → „Dieser Keks“; MT-39,
    MT-80/MT-64, MT-VG and MT-28 left or assumed a state in which the next case misled the tester.
  - Round 96 (base `130ff30`, content of #299): Daten, Übungen/UI and Build/Doku were clean; two findings, fixed in one
    PR. In Safari the system back left a running round when another site was open before the app in the tab (WebKit
    skips history entries pushed without a recent tap; only a real „Zurück“ of the browser shows it, `page.goBack()` does
    not); devices on different app versions showed different sums without a hint (now compared per level).
  - Round 97: five findings (Ton/Shell three, Übungen/UI and Daten one each; none in Stunde/Netz and Build/Doku),
    each checked by a skeptic (half of the finding on Schreiben was refuted: already noted in round 59). „we“ and „they“
    and further pairs of look-alike pictures could stand in one choice; a line typed but not taken in was missing from
    the finished story without a word; a screen reader's press in Chromium opened the wrong exercise on the wheel; in
    Safari the second back out of „Gemeldete Aussprachen“ left the app; an invitation link opened in a reloaded round
    blocked the app's own history steps (from the fix of round 96). The app's history entry now has one owner,
    `io/seitenVerlauf.ts`, checked by random walks over a fake Safari history.
  - Round 98: four findings (Ton/Shell two, Stunde/Netz and Daten one each; none in Übungen/UI and Build/Doku), each
    confirmed by a skeptic. After the lesson ended (or the iPad was removed) the open join page showed a live camera that
    read no code (also in the release of 2026-12-16); after a hiccup of the WLAN an iPad stayed silent when a new card and
    its „🔊 Für alle“ clip arrived in one go; the red hint of a failed clip for all stayed although the next clips sounded;
    „I“ sounds like „eye“ and could stand next to the eyes of „see“ (now a pinned list of sound-alikes, `GLEICHKLANG`).
  - Round 99: four findings (Ton/Shell, Übungen/UI and Build/Doku one each, one from a browser check that failed now and
    then; none in Stunde/Netz and Daten). „Der Ton ließ sich nicht starten“ stayed beside „Der Ton läuft“ (all message
    states gone through, five more outlived their cause); a second tab on one device lost lines of the story and reports and
    brought removed names back; MT-39 step 5 (from round 98) named the wrong iPad; the teacher's keyboard focus fell to the
    page when a connection was back within milliseconds (seen in a newer Chromium than the pinned one: run the browser
    checks now and then with the global Playwright too).
  - Round 100: seven findings (Stunde/Netz three, Daten two, Ton/Shell and Build/Doku one each; none in Übungen/UI). A tab
    opened before another one joined came into the lesson as a second iPad with the same children; two windows in sight took
    the lesson from each other without end (`io/fenster.ts`); with four virtual adapters the teacher's WLAN address was
    missing in the code; `vorlesen.py` published a misfit clip without a hint after a failed run; `print-pdf.ps1` replaced
    good sheets with an error page when the path had „#“ or „%20“; a tick disabled from another device lost the keyboard
    focus; MT-65 and MT-67 named a control of another page.
  - Round 101: four findings (Stunde/Netz and Übungen/UI two each; none in Ton/Shell, Daten and Build/Doku). The last child
    instead of the next one got the card when the reader was taken out right after a new order; a page opened beside the
    lesson before its way back was stored waited for a scan for good; two right-to-left names in a row stood swapped in
    „Reihenfolge: A → B“; „Schreiben“ with a story begun opened with the focus on the way out.
  - Round 102: four findings (Stunde/Netz, Ton/Shell, Übungen/UI and Build/Doku one each; none in Daten). After going back
    behind a new order, taking a child out let the wrong child read (`aufgabeOhne` now follows one written rule, checked by
    a property test); in WebKit the camera stayed on when its view was left while it was starting; the focus fell from the
    lesson's bottom bar to the page whenever another device turned the card (noted without a reason in rounds 93/94, now
    counted); a comment in `wiederaufnahme.ts` said the opposite about the held old place.
  - Round 103: four findings (Build/Doku two, Stunde/Netz and Übungen/UI one each; none in Ton/Shell and Daten). „Schnappen“
    forgot that a round was over after „◀ Zurück“ and „Weiter ▶“ (a child refused as „schon dran“, or a card given by itself);
    the story of „Schreiben“ went with the last name without a question, also when only its spelling was corrected or the
    teacher put the child at another iPad by a slip; MT-FR step 7 and step 15 named a button the iPad does not show there.
  - Round 104: four findings (Build/Doku two, Stunde/Netz and Übungen/UI one each; none in Ton/Shell and Daten). „Aufgabe
    zuteilen“ said that all iPads were busy when only no child sat at a free one; after „Namen ändern“ and „Los geht's“ the card kept
    the scroll position of the names page (its top out of sight in small windows or with many names); MT-55 and MT-FR did
    not fit the story question and an iPad whose bar has no control.
  - Round 105: four findings (Stunde/Netz two, Ton/Shell and Übungen/UI one each; none in Daten and Build/Doku). „Noch einmal ▶“
    asked to select a child although it starts with the task's own children (none of them at an iPad); a task without a child
    said „Niemand sitzt an einem Gerät.“ while others sat at iPads; the reason why the teacher's camera is off vanished with
    the next invitation; in „Schreiben“ the next child's turn began scrolled down, its name and the story out of sight (also the
    start page after a conversation in a small window). The wheel check of `pruefen.mjs` waited a fixed 600 ms, too short on
    a loaded machine: it waits for the result now.
  - Round 106: six findings (Stunde/Netz two, one each in the other areas). A card turned by an iPad threw the teacher's page to
    the top while the teacher assigned another task; in a shared conversation the answers lay below the screen
    (rules now in `logic/stunde/rollen.ts`); the hint of a failed clip or a refused name was written out of sight (`ui/inSicht.ts`);
    the keyboard focus mark kept its colour when the device switched between light and dark; MT-ZP step 12 quoted „legt“ for
    levels that say „wählt“ and „sagt“; the note on #210 here was the wrong way round. Two browser checks waited a fixed time.
  - No finding: round 59 all five areas; round 53 Ton/Shell, Übungen/UI and Build/Doku; round 52 Ton/Shell, Daten/Generator and Stunde/Netz; round 51 all five areas; round 50 Ton/Shell, Daten/Generator and Build/Doku; round 49 Stunde/Netz, Ton/Shell, Daten/Generator and Build/Doku; round 41 Daten and Build/Doku; round 42 Daten and Build/Doku; round 43 Ton/Shell and
    Daten/Generator; round 44 Daten/Generator and Build/Doku/e2e; round 47 Ton/Shell and Build/Doku; round 48 Übungen/UI and
    Build/Doku.
- The clean-round counter is **2** after round 76: round 51 was clean, rounds 52 to 58 had findings, round 59 was
  clean, rounds 60 to 65 had findings, round 66 was clean (counter 1), rounds 67 to 71 had findings (#230, #232,
  #233, #235 to #239, #241 to #243, #245, #246, #248, #249, #251 to #253, #255 to #261), round 72 was clean
  (counter 1), rounds 73 and 74 had findings (#263 to #265), rounds 75 and 76 were clean (counter 2). Second
  cycle: rounds 77 to 83 had findings (#269 to #282), round 84 was clean (counter 1), rounds 85 to 90 had findings
  (#283 to #294), rounds 91 and 92 were clean (counter 2, the goal of two consecutive clean whole-project rounds).
  Third cycle: rounds 93 to 106 had findings; the counter is **0** after round 106.

## Known and left (judgement calls, do not report again)

Zoo/animals, "six" in zahl, run/bike, homework/paper pictures; `sicherungSpeichern` ignoring a failed write;
voice-control duplicate "Text zeigen"; `pruefen.mjs` has no overall timeout; the single-word clip "a"; a second
tab as second host (documented in CLAUDE.md); a rare focus pull-back (#129); "Aufgabe beenden" without
confirmation (800 ms guard); "Jetzt liest:" accessible name includes the warning; the d6 `katze-gross` joke;
`data-fokus-nie` on "Eigene Stunde beenden und beitreten"; wheel SVG unmount with a finger down;
`GemeinsameRunde` not resetting `ortSetzen` on unmount; a misplaced comment in `MuenzRunde`; "Los ▶" within
350 ms of a level tap is swallowed (documented); `entfernte` in `StundeKontext.tsx` is memory-only, so a removed
iPad is told "entfernt" only until the teacher device reloads (documented in CLAUDE.md); the equivalent
mutations in `muenzen.ts` (~l.50, ~l.82) and `Array.isArray` in `verbindungLesen`; two equivalent mutations in
`modem.ts` (`len > MAX_BYTES` removed, `len < 1` removed); a page swipe away from a running round in the other
exercises (e.g. Plus card 4 of 10) restarts it on return (only the Schreiben draft is guarded, round 40);
Schreiben
"Geschichte beenden" on an empty story shows "Unsere Geschichte 🎉" with no content (minor); the invitation
text "Einladung für das 100. iPad" after 99 iPads; a name collision after truncation can read
"Mia (iPad 2 (iPad 3)"; pointer: right-click or Ctrl-click on the wheel without an `e.button` check
(unverified); the document title is always "englisch" and the start screen has no `<main>`/`<h1>` (weak
WCAG 2.4.1/2.4.2); printable pages mark German parts only through the page `lang=en`; the optional `bild`
field in `data/app/*.json` (gefuehle, zeitformen) is not type-checked, and a wrong-TYPE data value in general gives a Python
traceback instead of a FEHLER message; a lesson file without `id` prints FEHLER, then a KeyError traceback (exit
non-zero); the d9/d10 Gespräche are much shorter than d6 to d8; Gefühle level 9
order; no hand test for the wheel on a landscape or short screen (hub button); `pruefen`, WebKit and audio
cannot be verified in agent sessions; `pruefen.mjs` `englischMitLang` defaults to `mindestens=0`, so some
checks can pass with zero English words; `if (hinweisDa)` and isVisible guards in `namenAllerSeiten` skip
checks silently; console/pageerror is asserted only in `uebungen()`, not in the shared-round sections; the
`nameOhneText` sweep does not cover `summary` and `[role=link]` (none in the app); the level "Zahlen 1 bis 5"
also shows 10−5 and up to 25÷5; "OK" vs "okay" spelling; Gespräche "Weiter" leaves focus on the round group; at
400% zoom on a laptop the fixed wheel covers content; Meldungen reopens after a round ends if it was open
when the round took over; opening Meldungen from Netz aborts an open invitation (user-initiated); other
`NetzSeite` status lines were not audited for the screen-reader repeat of #185; the "Beitreten (iPad)" timeout of the
Chromium e2e is fixed (#195); one unexplained 10 s timeout remains, waiting for the img "Einladung" in "Lauf ohne
Abbruch" (#189, second run): the invitation build (WebRTC) is probably slow on the Windows runner, not
investigated; the Rahmen status repeat of an identical "Namen werden … nicht gespeichert" is not re-announced; the
hint "Getrennt: … „Weiter ▶“" also shows on the finished page;
in round 50 not counted: "strawberries!" sits 14 px
into the card padding, and a 72 px price is 1 px past the edge; in round 52 not counted: the stunden PDFs are not in
`.gitignore`, and Tabu helper words share a stem with the term. Left unguarded on purpose against the step guard (#249): „Per QR aufnehmen“, „iPad aufnehmen“, the task tabs and „Liste leeren“ (it goes through a system dialog).

## What stays with the maintainer

- Done: merge `test` → `main` (#267, 2026-12-16). The hand tests on real iPads below are still open.
- Hand tests on real iPads: MT-HM, MT-BF, MT-ZP, MT-DS, MT-BA, MT-VG, MT-FR, MT-MZ, MT-UE, MT-NM
  (`manual_tests/07_app.md`), MT-60, MT-82, MT-83, MT-85, MT-86 and MT-39 (new steps) (`manual_tests/08_netz.md`); MT-45 now asks to re-enter the
  names; MT-32 step 4 (camera refused on the teacher device: the red hint must stay next to the first
  invitation, #183).
- Joining by sound has never been tried on real devices (MT-76 and following, including an interruption on
  the teacher side); open from the audit while
  waiting for that test: `resume()` timeout, the 20 s hint and the receiver buffer cap in `logic/ton/modem.ts`
  and `io/ton.ts`.
- Listen to the new d4-cafe MP3.
- Check the vocabulary card "headphones" at 320 px on a real iPad (Slide Over).
- Try #185 with a real screen reader (VoiceOver on the iPad, NVDA/JAWS in Firefox): a repeated identical
  feedback message must be spoken again.
- Optional feature idea, not implemented: a reloaded removed iPad could be told "entfernt" without scanning
  an invitation.
- Pronunciation of "read", "present", "close", "use" in the MP3 files was never listened to by an auditor.
- Listen to the new arithmetic clips („Nine minus six/seven is …“ and the other minus clips of #278/#280); listening
  candidates: the fast „Did Lea drink juice yesterday?“ / „Was it cold yesterday?“, hyphenated numbers and the
  pauses before „is“.
- Hand tests of the second cycle: MT-FR step 15 (focus without a press, #288), MT-76 step 11 (replaced invitation,
  #284), MT-83 steps 3–4 (#291, #292), MT-50 5c' (#272, #275, #277); the iPad silent switch may mute the sound
  invitation (MT-76).
- Not counted in rounds 72 to 92, noted for a decision: the error page says „deine Namen bleiben erhalten“ even
  when storage fails (R73, R91); MuenzRunde has no heading that takes the focus at a new task, unlike WortRunde;
  a Reihum task whose children were all removed keeps running (R84); every round starts with the first name
  (MT-21 step 6, R83); after a correct answer the right option is shown only visually (R85, R86); lesson saves
  ignore `namenSpeichern` false (R91); a refused whole name list leaves the iPad without a saved place (ghost-place
  class, R77). Not counted in R92: the API floor list in `browser.test.ts` is incomplete (unpinned guard);
  „Pence legen“ is not marked as English (`lang`); MT-63 step 3: Mia reads card 4 and card 5 one after the other
  (R78 class); after „Stunde beenden“ the join page turns the camera on; child ids count up without a limit
  (unreachable in practice); a `meldung` may carry bidi characters; `paket` and `pruefen` build on different
  runners; a double tap on a Schreiben word chip inserts the word twice; the exercise frame is `role=dialog`
  „Navigation“ without `aria-modal` (`Rahmen.tsx:42`), and the current breadcrumb step has no `aria-current`.

- Not counted in rounds 93 and 94, noted for a decision: a failed renewal of an iPad's standing place is not retried
  while the old one is stored (`io/wiederaufnahme.ts`, only shown with a stand-in); a refused name list leaves the
  iPad without a saved place; a camera track that ends by itself stops without a message (`io/kamera.ts`); „Wer
  erklärt? Schnapp dir den Text!“ in secret Tabu shows no text; „eighteen“ in MT-46 step 4; „cool“ gives itself away
  through its gloss „cool, kühl“; with the text-spacing override long words push the page 30 px sideways at 320 px;
  at 568x320 the keyboard focus can sit on „Weiter“ below the view, and three children with „Schnappen“ make the
  bottom bar 236 px high; a figure tapped within 350 ms after a refused „Fertig ✓“ is ignored; a child added during a
  task stays out of „Nächstes Level ▶“ / „Noch einmal ▶“; an iPad that left after „Fertig ✓“ still „macht Aufgabe 1“ until „Aufgabe
  beenden“; a tap on an empty spot stops the running wheel between two pages; with one name nothing is announced at
  the next card; a name added on the „Geschafft!“ page leaves „Alle sind drangekommen.“; a refusal stays while typing
  until the next try (names, writing). Clips to listen to: „Ten plus seventy is“, „Eighty minus ten is“, „Thirteen
  minus five is“, „big“ in „Big, please!“, „And your weekend?“.

- Not counted in round 95, noted for a decision: `tonFreischaltenBeimErstenTipp` may be spent by a `pointerdown` that
  is no tap (MT-59 step 3a tests it); „Los! – Übung öffnen“ does not name the exercise; the card text appears silently on
  the listening iPads after „Vorgelesen ✓“; the three choices of Geschichten level 8 show their German without a tap; a
  full story (80 parts) still offers „Weiterschreiben ▶“; „👥 Alle sprechen den Satz …“ stays when another answer is
  played; two error texts say „QR aufnehmen“ for „Per QR aufnehmen“; a half-typed name in „Dazu“ is added by the next
  Enter after a removal; a correctly spelled setting of another level kind is accepted (pinned on purpose), a word list
  named twice, a Tabu helper word given twice and `anzahl` on a level that is not shuffled too.

- Not counted in round 96, noted for a decision: full pages other than the wheel ignore the side safe-area insets (iPhone
  in landscape only); „Mia (iPad 3) (iPad 2)“ after moving a child who joined under a taken name; re-running an old
  workflow run replaces a waiting newer one, which then has to be started by hand; MT-82 step 2 needs one card turned
  first; MT-VG steps 2 and 3 end outside the app; disabled buttons that carry an instruction („Erst lösen“) have a contrast of
  1.8:1 (exempt); printing the app gives one page; `d10-shop` can end without the sandwiches being paid; „Meow“ is usually
  „miaow“ in British spelling, „student“ (g5) next to „pupil“. MT-60 is open on real iPads too.
- In round 97 not counted: picture pairs left out on purpose (big/giraffe or mountain, sweets/ice cream, video/TV or
  photo, burger/sandwich, I/hello or pupil, light/sun, cheese/butter, sport/bike or dance, happy/hungry); „hungry“ and
  „play“ rarely meet the like pictures of the conversations; an uncovered conversation line is covered again after forward
  and back; „⚑ Klingt falsch?“ stays up to 20 s, also on the next card; „Wörter in drei Schritten“ and „Zahlen und
  Preise“ have no „◀ Zurück“; when the teacher's device was asleep for 30 s the iPads may need one scan each; the next way
  back can take up to 4 s to reach an iPad; a clock set back by more than 5 minutes in a lesson can lose the stored
  lesson at a reload; a press over 500 ms on the wheel does nothing; held Enter on „Text kopieren“ copies repeatedly;
  a back within the few milliseconds of an own history step can be swallowed; the docstring of `src/logic/app_export.py` omits
  two level kinds (`preise`, `dreistufen`).
- In round 98 not counted: sound-alikes left out on purpose (no/know with 🤔, meat/meet, see/sea, pen/pan, rice/rise, words
  with a second meaning like letter, ruler, orange); a chip in Schreiben goes to the end of the text, not to the caret; a name
  of one invisible replacement character shows as a box; pasted names on several lines become one name; the first line of a
  conversation is not announced; „Wieder beitreten“ can flash before the greeting; a clip for all that arrives late starts
  late on that iPad; a clip tapped just before another device turns the card can still go out; a raw English browser text
  when WebRTC or the audio context throws; the single-device hint stays while the repeated clip sounds.
- In round 99 not counted: a camera that is granted but gives no picture leaves the host at „Kamera wird gestartet“ (no
  proven way there); while the microphone question is open the page already says it listens; a refusal at the teacher's
  device stays when only the task tab changes; the advice after a failed join stays when that iPad comes back by itself;
  with storage refused in only one of two tabs that tab keeps its own copy.
- In round 100 not counted: accessible names that mix both languages are read in one voice (no way known to mark a computed
  name); a name refused as „schon dabei“ stays in the field and is added by „Los geht's“ once the other one is removed;
  a checkout without `.git` (ZIP) fails one vitest case; more than four addresses that are neither WLAN nor end in .1 can
  still push the right one out of a code.
- In round 101 not counted: right after a new order the chooser's „… nach Reihenfolge“ names the last child for the current
  card; a page in sight that is busy for more than 300 ms could lose the lesson to a waiting window (shown only with late
  messages made by hand); README's `&&` line is refused by Windows PowerShell 5.1 and „Python 3“ means 3.10 or newer;
  „at the break“ where a British school says „at break“ (wording, needs new MP3).
- In round 102 not counted: a later card given by hand is dropped when the child whose turn it took is taken out and the
  order is then set anew before that card (visible in „Nächste Karten“; needs a new field the released app refuses); an
  *earlier* card of a child taken out goes to whoever the order names; the sound invitation needs the direct sound clearly
  above the room's echo (range, MT-76); a teacher's clock that jumps in the lesson makes „Für alle“ start up to about 2 s
  late for up to about 160 s; in very small windows (1024x620, 320x568) the focused start button can lie below the view;
  hedgehogs eating apples; the gloss „Orange Saft“; „blaue Zeile“ on a black-and-white print; „Follow me“ in d8/d9.
- In round 103 not counted: a page load cut off halfway stays blank until it is reloaded; the wheel is drawn once at its default
  size on the first start; in Gespräche „📖 Text zeigen“ keeps its name after every sentence was opened singly; correcting only
  the case of the only name („mia“ to „Mia“) is refused as „schon dabei“, so it needs a different name in between (the story
  is safe); a child the teacher renamed („Mia (iPad 2)“) no longer counts as the writer of its waiting story.
- For the maintainer: when a child stays at another iPad its story is deleted on the old one without a notice (Known Limitation).
- In round 104 not counted: a German gloss of about 17 letters or more would overflow the printed ABC list without a build
  error (no current word does); the build accepts line breaks, double and no-break spaces in vocabulary words and two words
  with the same gloss; an iPad that missed „ende“ is told it keeps its name but gets a new number; two comments (`modem.ts`
  `MITTE_AB_BEGINN_S`, `identitaet.ts` `UFRAG_LAENGE`) are slightly off; `pruefen.mjs` cuts abort messages at 120
  characters; with no line taken in yet, removing the only name drops a half-typed first line without a question.
- For the maintainer: the story is deleted when a group member who wrote nothing is seated first.
- In round 105 not counted: „Namen ändern“ on an iPad sends its whole list, so a child the teacher seats or renames there in the
  same moment is lost without a message; two different answers at the same moment: the later one wins; a child added during a
  round can end without a turn while the page says „Alle sind drangekommen.“; without a camera, fetching the answer text from
  another app for more than 30 s makes it useless (the invitation was renewed; the message names the next step); a revert of
  a pull request with new MP3 needs new takes (used-up names); GitHub's fork dialog copies only `main` by default, and
  a fork's own push to `test` or `main` ends in a red publishing job (nothing is uploaded).
- In round 106 not counted: „Lesen“ on the start page of „Schreiben“ carries over, so „Weiterschreiben ▶“ opens a long story whole; in
  Erklären levels 1 and 2 in landscape „Jetzt erklärt: …“ lies below the first screen; the QR codes of invitation and answer are cut off in
  low landscape windows until scrolled; a teacher who only watches with an order control in view counts as working there, so the page
  stays put; step 2 on the teacher's join page names the camera also when it is off (the red reason stands beside it).
- For the maintainer: the pull request checks take about 20 minutes, mostly the browser checks; they could be split over
  several runners (nothing left out, one collecting job that keeps the name of the required check). Proposed, not decided.

## Methods of rounds 93 to 106

Do not repeat them in a new wave.

- random model fuzz and provider simulation of the shared round; real host + iPad pages playing two parallel tasks
  with drops; modem channel distortion, history walks, failure injection, touch physics on the wheels, resource
  lifetimes; recomputation of cards, speech sweep over all clips, English read in full; full rounds of every level,
  state-graph walks with special names and damaged storage; hand tests acted out, contributor and publishing runs
  against a fake server; keyboard focus targets after every removing or ending control; WebKit source rules for wake
  lock; about 150 single typing mistakes in every data file; German glosses read in full; every first card looked
  at; manual tests 07 to 09 read in order; texts of all devices compared at the same moment, released and current
  app in one lesson; WebKit platform rules (wake lock, history) with stand-ins; concordance of every word and gloss,
  facts along every path, A4 print; zoom, forced colours, contrast from pixels, rotation; case graph and mechanical
  text check of the manual tests, workflow event matrix; long lesson in virtual time with clock jumps and suspended
  processes, faked level fingerprints; input matrix of the shell (12 press paths), accessibility press through
  AT-SPI, back-gesture walks in real browsers; metamorphic round tests (same seed, forward/back, names 1/2/8/30),
  clip against displayed row, model walk of Schreiben; look-alike pictures in all choices; claim table of docs,
  commands and file headers, MT-83 and MT-VG acted out; join race matrix, 19 iPads / 30 children / 19 tasks,
  teacher's page against truth, 30 join/leave cycles; sound state machine in virtual time, 13 missing or throwing
  APIs, bad MP3 answers, bfcache; accessibility tree as a story, IME/paste/undo typing, fast and resting children,
  keyboard-open viewports; answer uniqueness by meaning and sound, didactic order, 14 maintainer workflows, spoken
  against shown text; file 08_netz.md acted out, FEATURES_REQUIRED, privacy sweep, partial uploads; bursts and drops
  under every teacher action, three lessons in one page life with role change, refs-and-state audits of all areas,
  camera/microphone life, reports page; long random journeys against a fresh page (also WebKit against Chromium),
  two tabs; second generator implementation, stories as drama, grammar rules, print pages; docs against every
  control, MDN browser data, workflow security; table of all message states and what ends them; two/three tabs of
  one iPad in and out of a lesson, silent network loss in a LAN lab, full read of einladung/identitaet/verbindung/
  passung/ablauf; focus rescue as state machine, wheel hit grid, forced exceptions, overlapping read-aloud taps;
  two-tab random walks, wrong-answer paths, requirement sentences, language attributes; phonemizer against tap
  clips, tools under other locales/paths/ interruptions, emoji versions, MP3 file analysis; docs against rounds 97
  to 99, state chain of the hand tests, numbers, clean builds; window logic in virtual time, identities of many
  iPads, order/grab rules rewritten from UI texts; leaks over repeated visits, back/forward cache, clocks, pointer
  kinds; solo against shared, extreme names, entry paths and focus, German strings; answer uniqueness, broken data
  edits, consistency, British norms; quoted texts of all hand tests, publishing under failures; mixed versions with
  the released app, teacher workflows against the stored state, property test of the Reihum rule; WebKit runs of the
  shell scripts, WebKit bug list, clock-simulated „Für alle“, sound invitation in a simulated room, camera left
  while starting; keyboard-only use, component states, joined strings, generator fields against reader; blind
  re-translation, print pages, generator line trace, child suitability; AUDIT_STAND as a document, comments against
  code, test names, advisories; second implementation of „Schnappen“, lifetime of the state's fields; inventory of
  all promises/timers/listeners, interrupted loads, split-view resizes, overlapping sound sources; axe-core over all
  states, promise check of every exercise, undo paths; coherence between levels, stories backwards, validator
  claims, take and used-up lists; hand tests of rounds 100 to 102 acted out, single-test preconditions, privacy
  sweep, git index on Windows, licence notices; names/story storage cases, localStorage keys as contracts with the
  released version, the wheel as a graph, modem/QR numbers recomputed; a school morning with 4 iPads and a spare
  one, refusal texts, one iPad or one child; long-used page against a fresh one pixel by pixel, Schreiben as a
  whole-class session, scroll position on every way through the names page; 228 sampled cards read as a teacher,
  prices and number words recomputed, `vorlesen.py` killed at every file operation; hand tests MT-20 to 58 and
  64/72/73/81/82/84 acted out, CLAUDE.md/AUDIT_STAND as claims, failure output of pruefen.mjs; permission questions
  answered late or in another order, 12x/20x slow device, released app updated in place, answer carried as text; all
  small lesson states (2 iPads, 3 children, 6 actions) with every refusal's advice tried, request against teacher
  action matrix; scroll/focus/live text after every control at 5 sizes, 16 rounds with counts recomputed; all
  conversations as an odd pupil, case and gender of every German noun, arithmetic lists against level names;
  shared-round hand tests as one session, newcomer from a fresh clone, workflow for tags/reverts/forks; camera
  reason through 14 states, system changes (dark mode, rotation) during an animation or a sound; what is in sight on
  teacher and iPads after every step of another device; every failed clip and refused name in sight; single-device
  hand tests as one session at 1180x740.

## Practical notes

- Safari floor is 15.4 (`build.target` `safari15.4`); `app/tests/build/browser.test.ts` scans the bundle.
- Never use `git stash`; one fixer per worktree; run `git worktree prune` now and then.
- Browser checks: the installed Chromium revision may not match Playwright; the CI runs the real checks
  (Chromium on Windows, WebKit on Linux). A cancelled WebKit job: re-run once, or merge `origin/test` into the
  branch.
- Fixers must also run `npm --prefix app run typecheck` (exactOptionalPropertyTypes); `npm test` does not type-check.
- Commits and PRs are made on a branch from `test`; commit messages and code comments are English; in round 54 not counted: MT-30/31 describe a QR of 49×49 modules, but a
`*.local` address gives 53×53; a stale scan error stays visible for under 1 s; the host button „Verbinden“ does
nothing, silently, without an invitation; dragging a coin at 568x320 is awkward (tapping works).
In round 55 not counted: the focused button's corner sits partly under the small wheel at 568x320 and 740x360
(partial, not hidden); „Einladung für das N. iPad“ shows the next new number when an old iPad rejoins; the disabled
„Ping senden“ keeps its full colour; „Getrennt: …“ lists every disconnected iPad, not only those of the task on screen.
In round 56 not counted: a failed teacher-side „Ton“ start overwrites an earlier red hint; MT-23/25/41 list „Jetzt …:
Mia“ before the card content (a list, not a layout claim); literal word-for-word glosses („Me=Mir“, „Hier du bist“);
the conversations (shop, café, market) use „du“ for adults on purpose.
In round 57 not counted: WortRunde step 1 resets without asking (stage 1 is listen-only, nothing to lose).
In round 58 not counted: the listening status line may flicker between „Noch nichts gehört.“ and „Ton kommt an …“ on
real microphone levels (to watch in MT-76); „Level N“ on the „Geschafft!“ page still asks „Neu anfangen?“; in secret
Tabu a guesser who shares the explainer's iPad sees the card (hiding is per device by design).
In round 59 not counted: in Schreiben an unsaved draft is protected from a page swipe only on the writing page (same
class as „page swipe restarts a round“); the Schreiben header button is „Level N“ because it does not reset the
story, while MT-NM step 5 words the name generally.
In round 61 not counted: picture choices 🎮 for „play“, 💪 for „try“ and 🆘 for „Can I help you?“; the children say
„du“ to Oliver's grandma.
In round 62 not counted: the wording of the host sample-rate hint (refuted); the ticks are unticked per task only (by
design).
