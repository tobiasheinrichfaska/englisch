# Critical User Paths — englisch

Core paths that must not break. Checked by `npm --prefix app run pruefen` and `manual_tests/`.

- [x] **Open the app** — the wheel with the four areas; no console errors
- [x] **Enter names and read in turns** — one name per turn; names are kept on the device
- [x] **Hear every text** — each text has its MP3
- [x] **Stories with choices** — the chosen option steers the story to its own ending
- [x] **Write a story together** — it stays on the device and is never read aloud
- [x] **Share a round on several iPads** — join by QR code, turns across devices, rejoin after a reload
- [ ] **Join by sound instead of the camera** — built and checked in the browser, untried on devices
- [x] **Build from data** — `python build.py` reproduces the committed files
