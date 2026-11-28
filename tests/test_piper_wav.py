"""The pure parts of tools/piper_wav.py (Piper itself runs only in its venv, see CLAUDE.md)."""

import array
import importlib.util
import sys
from pathlib import Path

import pytest

_PFAD = Path(__file__).resolve().parent.parent / "tools" / "piper_wav.py"
_SPEC = importlib.util.spec_from_file_location("piper_wav", _PFAD)
piper_wav = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(piper_wav)

RATE = 1000  # 1 sample per millisecond keeps the numbers readable


def pcm(*werte: int) -> bytes:
    a = array.array("h", werte)
    if sys.byteorder == "big":
        a.byteswap()
    return a.tobytes()


def test_silence_is_cut_to_the_margin_on_both_sides():
    roh = pcm(*([0] * 100), 900, -900, 900, *([10] * 100))
    assert piper_wav.stille_kuerzen(roh, RATE, rand_ms=5) == pcm(0, 0, 0, 0, 0, 900, -900, 900, 10, 10, 10, 10, 10)


def test_quiet_samples_inside_the_speech_stay():
    roh = pcm(0, 0, 800, 0, 0, 0, 800, 0, 0)
    assert piper_wav.stille_kuerzen(roh, RATE, rand_ms=0) == pcm(800, 0, 0, 0, 800)


def test_negative_samples_count_by_their_size():
    assert piper_wav.stille_kuerzen(pcm(0, -32768, 0), RATE, rand_ms=0) == pcm(-32768)


def test_the_margin_never_reaches_past_the_clip():
    roh = pcm(700, 0, 700)
    assert piper_wav.stille_kuerzen(roh, RATE, rand_ms=60) == roh


def test_threshold_is_inclusive_and_silence_only_is_refused():
    assert piper_wav.stille_kuerzen(pcm(0, 500, 0), RATE, rand_ms=0) == pcm(500)
    with pytest.raises(ValueError, match="nur Stille"):
        piper_wav.stille_kuerzen(pcm(0, 499, -499, 0), RATE, rand_ms=60)


def test_broken_pcm_is_refused():
    with pytest.raises(ValueError, match="ungerade"):
        piper_wav.stille_kuerzen(b"\x00\x01\x02", RATE, rand_ms=0)


def test_sentences_are_joined_with_a_pause():
    assert piper_wav.saetze_verbinden([pcm(1, 2), pcm(3)], RATE, pause_ms=2) == pcm(1, 2, 0, 0, 3)
    assert piper_wav.saetze_verbinden([pcm(1, 2)], RATE, pause_ms=250) == pcm(1, 2)
    with pytest.raises(ValueError, match="keinen Ton"):
        piper_wav.saetze_verbinden([], RATE, pause_ms=250)


class _Teil:
    def __init__(self, werte, rate=RATE, breite=2, kanaele=1):
        self.audio_int16_bytes, self.sample_rate, self.sample_width, self.sample_channels = pcm(*werte), rate, breite, kanaele


class _Stimme:
    """Stands in for a loaded PiperVoice: one chunk per sentence, as Piper speaks them."""

    def __init__(self, teile):
        self.teile, self.gesehen = teile, []

    def synthesize(self, text, syn_config):
        self.gesehen.append((text, syn_config))
        return iter(self.teile)


def test_a_text_is_spoken_joined_and_cut():
    stimme = _Stimme([_Teil([0, 0, 900, 0]), _Teil([0, 800, 0, 0, 0])])
    assert piper_wav.sprechen(stimme, "konfig", "Hello! I am Mia.", pause_ms=2, rand_ms=1) == (
        pcm(0, 900, 0, 0, 0, 0, 800, 0),
        RATE,
    )
    assert stimme.gesehen == [("Hello! I am Mia.", "konfig")]


def test_an_unexpected_sound_format_is_refused():
    for anders in (_Teil([900], rate=2000), _Teil([900], breite=4), _Teil([900], kanaele=2)):
        with pytest.raises(ValueError, match="Tonformat"):
            piper_wav.sprechen(_Stimme([_Teil([900]), anders]), None, "x", pause_ms=0, rand_ms=0)
    with pytest.raises(ValueError, match="keinen Ton"):
        piper_wav.sprechen(_Stimme([]), None, "x", pause_ms=0, rand_ms=0)
