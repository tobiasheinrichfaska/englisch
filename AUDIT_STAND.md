# AUDIT_STAND.md — handover of the audit waves (state 2026-12-09)

For a new session: read `CLAUDE.md` first (binding rules), then this file. It records what the audit waves
did, how they are run, and what is open. It is a snapshot, not a rule; delete it when the audit is closed.

## Standing order from the maintainer

- Fix the defects found. Run full audit waves with **refutation and repair**: every finding is first checked
  by an independent read-only skeptic (it must confirm or refute with evidence), only a confirmed finding is
  fixed, with a test that fails before the fix (mutation-proven).
- Merge your own fix PRs into `test` once both checks are green and the PR is `clean`; keep working.
- **The goal is two consecutive whole-project waves without any finding** in all five areas below.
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

- `origin/test` at `7805933` (after #153). `main` is untouched by the audit.
- Round 36 is **not finished**: it already produced findings, so the clean-round counter is **0**.
  Round 36 results, all fixed and merged:
  - Stunde/Netz: `entfernt` was unreachable in the UI (#150).
  - Ton/Shell: unpinned guards in `io/ton.ts` and `logic/ton/modem.ts` (#151, tests only).
  - Daten: the picture of d8-town `rennen` option 1 lost the ❌ of "I do not run" (#152).
  - Build/Doku: MT-39 lacked the return of a removed iPad and the fresh join page; unpinned guards in
    `verbindung.ts`, `wiederaufnahme.ts`, `wieder.ts`, `netz.ts` (#153).
  - Übungen/UI: no finding (the run did not cover a full e2e, WebKit, or the Geschichten, Gefühle, Gespräche
    and Geteilt walks; the next wave should).
- The maintainer has **stopped the audit for now** (no Round 37 is started). To continue later: write a fresh
  brief on the current `origin/test` and run Round 37; two consecutive rounds with no finding in all five
  areas end the audit.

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
`modem.ts` (`len > MAX_BYTES` removed, `len < 1` removed).

## What stays with the maintainer

- Merge `test` → `main` after trying the test area.
- Hand tests on real iPads: MT-HM, MT-BF, MT-ZP, MT-DS, MT-BA, MT-VG, MT-FR, MT-MZ, MT-UE, MT-NM
  (`manual_tests/07_app.md`), MT-82, MT-83, MT-85 and MT-39 (new steps) (`manual_tests/08_netz.md`).
- Joining by sound has never been tried on real devices (MT-76 and following); open from the audit while
  waiting for that test: `resume()` timeout, the 20 s hint and the receiver buffer cap in `logic/ton/modem.ts`
  and `io/ton.ts`.
- Pronunciation of "read", "present", "close", "use" in the MP3 files was never listened to by an auditor.

## Practical notes

- Safari floor is 15.4 (`build.target` `safari15.4`); `app/tests/build/browser.test.ts` scans the bundle.
- Never use `git stash`; one fixer per worktree; run `git worktree prune` now and then.
- Browser checks: the installed Chromium revision may not match Playwright; the CI runs the real checks
  (Chromium on Windows, WebKit on Linux). A cancelled WebKit job: re-run once, or merge `origin/test` into the
  branch.
- Commits and PRs are made on a branch from `test`; commit messages and code comments are English.
