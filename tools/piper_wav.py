"""Speaks one text with Piper into 16-bit mono PCM.
Used by tools/vorlesen.py, which keeps the cache and encodes the PCM to MP3. The sentences are joined with a
short pause, the silence before and after is cut to rand_ms. This module never imports Piper itself — the
loaded voice and its SynthesisConfig come from the caller — so the pure parts run in the normal test suite
(tests/test_piper_wav.py).
"""

from __future__ import annotations

import array
import sys

# |sample| below this counts as silence (16-bit PCM). Measured with Piper: what lies more than 60 ms after
# the last louder sample is quieter than −49 dBFS.
SCHWELLE = 500


def _werte(pcm: bytes) -> array.array:
    if len(pcm) % 2:
        raise ValueError("PCM mit ungerader Länge")
    werte = array.array("h")
    werte.frombytes(pcm)
    if sys.byteorder == "big":
        werte.byteswap()
    return werte


def stille_kuerzen(pcm: bytes, rate: int, rand_ms: int, schwelle: int = SCHWELLE) -> bytes:
    """Cuts the silence before the first and after the last loud sample down to rand_ms on each side."""
    werte = _werte(pcm)
    n = len(werte)
    erste = next((i for i in range(n) if abs(werte[i]) >= schwelle), None)
    if erste is None:
        raise ValueError("nur Stille")
    letzte = next(i for i in range(n - 1, -1, -1) if abs(werte[i]) >= schwelle)
    rand = rate * rand_ms // 1000
    von = max(0, erste - rand)
    bis = min(n, letzte + 1 + rand)
    return pcm[von * 2 : bis * 2]


def saetze_verbinden(teile: list[bytes], rate: int, pause_ms: int) -> bytes:
    """Piper speaks one chunk per sentence; without a pause „Hello! I am Mia.“ runs together."""
    if not teile:
        raise ValueError("Piper lieferte keinen Ton")
    for teil in teile:
        _werte(teil)
    stille = b"\x00\x00" * (rate * pause_ms // 1000)
    return stille.join(teile)


def sprechen(stimme, konfig, text: str, pause_ms: int, rand_ms: int) -> tuple[bytes, int]:
    """One text → (PCM, rate): `stimme` is a loaded PiperVoice, `konfig` its SynthesisConfig."""
    teile = list(stimme.synthesize(text, syn_config=konfig))
    rate = teile[0].sample_rate if teile else 0
    if any(t.sample_rate != rate or t.sample_width != 2 or t.sample_channels != 1 for t in teile):
        raise ValueError("unerwartetes Tonformat")
    pcm = saetze_verbinden([t.audio_int16_bytes for t in teile], rate, pause_ms)
    return stille_kuerzen(pcm, rate, rand_ms), rate
