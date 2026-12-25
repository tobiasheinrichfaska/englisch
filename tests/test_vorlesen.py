"""tools/vorlesen.py: file names, strict input, the MP3 frame check — and the committed clips."""

import array
import importlib.util
import json
import math
import os
import shutil
import subprocess
import sys
import types
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
_SPEC = importlib.util.spec_from_file_location("vorlesen", ROOT / "tools" / "vorlesen.py")
vorlesen = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(vorlesen)

ALT = "32000/32k"  # another encoder setting


def rahmen(anzahl=1, kopf=b"\xff\xfb\x38\xc0"):
    """MPEG-1 Layer III frames, 32 kHz, 48 kbit/s, mono: 216 bytes each (144 · 48000 / 32000)."""
    return (kopf + bytes(212)) * anzahl


def test_the_tempo_is_written_in_its_shortest_form():
    assert [vorlesen.tempo_text(t) for t in (1.15, 1.0, 1.25, 0.9)] == ["1.15", "1", "1.25", "0.9"]


def test_names_follow_a_fixed_rule():
    """SHA-1 of „<setting>|<text>“, case-sensitive: the names of the committed clips depend on it."""
    alt = vorlesen.einstellung("en_GB-cori-high", 1.15, encoder=ALT)
    assert alt == "piper|en_GB-cori-high|tempo 1.15|vol 0.9|rand 60|pause 250|32000/32k"
    assert vorlesen.schluessel(alt, "A") == "8aa7d2b2d630b4348506f261d0c569137e6a9693.mp3"
    assert vorlesen.schluessel(alt, "It") == "addf3f675f84ccfdb2a6745ed3735d186ada61fa.mp3"
    assert vorlesen.schluessel(alt, "it") == "783e85372255eab4c20494de0fb315288256adb2.mp3"


def test_the_encoder_is_part_of_every_name():
    """A new encoder must give new names, so no device and no server keeps an old clip under a name that now
    stands for a new one."""
    for text in ("A", "Thank you! You too!"):
        assert vorlesen.schluessel(vorlesen.einstellung("en_GB-cori-high", 1.15), text) != vorlesen.schluessel(
            vorlesen.einstellung("en_GB-cori-high", 1.15, encoder=ALT), text)


def test_texts_are_read_strictly_and_case_counts():
    assert vorlesen.texte_lesen(["It", "it", "I am"]) == ["It", "it", "I am"]
    for roh, meldung in (([], "Liste"), ({"a": 1}, "Liste"), (["x", ""], "kein Text"), (["x", 3], "kein Text"),
                         (["  "], "kein Text"), (["x", "x"], "doppelt")):
        with pytest.raises(ValueError, match=meldung):
            vorlesen.texte_lesen(roh)


def test_clips_keep_the_order_of_the_texts():
    einst = vorlesen.einstellung("v", 1.15)
    namen = vorlesen.clips(["b", "a", "B"], einst)
    assert list(namen) == ["b", "a", "B"]
    assert namen["b"] == vorlesen.schluessel(vorlesen.text_einstellung(einst, "b"), "b") != namen["B"]


def test_frames_give_the_length():
    assert vorlesen.mp3_rahmen(rahmen(5)) == (5, 1152, 32000, 1)
    assert vorlesen.mp3_dauer(rahmen(25)) == pytest.approx(0.9)
    id3 = b"ID3\x04\x00\x00\x00\x00\x00\x05" + b"tag!!"
    assert vorlesen.mp3_rahmen(id3 + rahmen(2)) == (2, 1152, 32000, 1)


def test_anything_but_a_clean_run_of_frames_is_refused():
    falsch = [
        (b"", "keine"),
        (b"RIFF" + bytes(300), "kein MP3"),
        (rahmen(2) + b"\x00", "kein MP3"),
        (rahmen(2)[:-10], "abgeschnitten"),
        (rahmen(1) + rahmen(1, kopf=b"\xff\xfb\x38\x00"), "anderes Format"),  # stereo after mono
        (rahmen(1, kopf=b"\xff\xfd\x38\xc0"), "Layer-III"),  # Layer II
    ]
    for daten, meldung in falsch:
        with pytest.raises(ValueError, match=meldung):
            vorlesen.mp3_rahmen(daten)


def test_a_clip_shorter_than_its_sound_has_lost_its_end():
    """The guard of every new clip (an encoder once dropped the end of most clips)."""
    mp3 = rahmen(25)  # 0.9 s
    assert vorlesen.ende_vollstaendig(mp3, 22050 * 9 // 10, 22050)
    assert not vorlesen.ende_vollstaendig(mp3, 22050, 22050)


def test_lame_keeps_the_end_of_the_sound():
    lameenc = pytest.importorskip("lameenc")
    assert lameenc
    rate = 22050
    ton = array.array("h", [0] * (rate // 10) + [6000, -6000] * (rate // 2) + [0] * (rate * 60 // 1000))
    if sys.byteorder == "big":
        ton.byteswap()
    mp3 = vorlesen.mp3_kodieren(ton.tobytes(), rate)
    assert vorlesen.mp3_rahmen(mp3)[1:] == (1152, 32000, 1)  # MPEG-1 Layer III, 32 kHz, mono
    assert vorlesen.ende_vollstaendig(mp3, len(ton), rate)


def _fassungen():
    return vorlesen.fassungen_lesen(json.loads(vorlesen.FASSUNGEN.read_text(encoding="utf-8")))


def test_the_committed_list_follows_the_rule():
    """Every name in app/src/daten/vorlesen.json is the name vorlesen.py gives its text today."""
    inhalt = json.loads((ROOT / "app" / "src" / "daten" / "vorlesen.json").read_text(encoding="utf-8"))
    stimme = inhalt["stimme"].removeprefix("Piper ")
    einst = vorlesen.einstellung(stimme, inhalt["tempo"])
    richtig = vorlesen.clips(list(inhalt["dateien"]), einst, _fassungen())
    falsch = [text for text, name in inhalt["dateien"].items() if richtig[text] != name]
    assert not falsch, f"{len(falsch)} Namen passen nicht zu „{einst}“, z. B. „{falsch[0]}“"


def test_how_a_text_is_spoken_is_in_its_name():
    """Single words with „,“ first, lists of words word by word, and a new take of a bad clip each give a new
    name — the upload never overwrites a file; a sentence keeps the plain name."""
    einst = vorlesen.einstellung("en_GB-cori-high", 1.15)
    assert vorlesen.text_einstellung(einst, "Tom laughs.") == einst
    assert vorlesen.clips(["Tom laughs."], einst)["Tom laughs."] == vorlesen.schluessel(einst, "Tom laughs.")
    assert vorlesen.text_einstellung(einst, "bed") == einst + "|wort ,"
    assert vorlesen.text_einstellung(einst, "Hello!") == einst + "|wort ,"
    assert vorlesen.text_einstellung(einst, "say, said, said") == einst + "|liste 350"
    assert vorlesen.text_einstellung(einst, "Five plus five is", {"Five plus five is": 2}) == einst + "|fassung 2"
    assert vorlesen.text_einstellung(einst, "bed", {"bed": 3}) == einst + "|wort ,|fassung 3"
    for text in ("bed", "say, said, said"):
        assert vorlesen.clips([text], einst)[text] != vorlesen.schluessel(einst, text)


def test_takes_are_read_strictly():
    assert vorlesen.fassungen_lesen({"Five plus five is": 2}) == {"Five plus five is": 2}
    for roh in ([], {"x": 1}, {"x": "2"}, {"x": True}, {"x": 2.0}, {" ": 2}):
        with pytest.raises(ValueError, match="vorlesen_fassungen"):
            vorlesen.fassungen_lesen(roh)


def test_used_names_are_read_strictly():
    name = "0" * 40 + ".mp3"
    assert vorlesen.verbraucht_lesen(f"# Kopf\n\n{name}\n  {name}  \n") == {name}
    for falsch in ("abc.mp3", "0" * 40 + ".wav", "0" * 39 + ".mp3", "A" * 40 + ".mp3"):
        with pytest.raises(ValueError, match="kein Clip-Name"):
            vorlesen.verbraucht_lesen(falsch)
    assert vorlesen.verbraucht_lesen(vorlesen.verbraucht_schreiben({name, "1" * 40 + ".mp3"})) == {name,
                                                                                                    "1" * 40 + ".mp3"}


def test_no_committed_clip_has_a_used_name():
    """The server never deletes — a name once removed may still serve its old clip there and on devices.
    tools/vorlesen_verbraucht.txt holds every name removed from app/public/vorlesen/ since the list began."""
    verbraucht = vorlesen.verbraucht_lesen(vorlesen.VERBRAUCHT.read_text(encoding="utf-8"))
    namen = json.loads((ROOT / "app" / "src" / "daten" / "vorlesen.json").read_text(encoding="utf-8"))["dateien"]
    assert not [text for text, name in namen.items() if name in verbraucht]


def test_every_name_git_ever_removed_is_used_up():
    """Removing clips without committing the list would let their names come back unseen. Every clip name git ever
    deleted — and every one deleted in the working tree — must be on the list. Needs the history: the GitHub check
    fetches it (tests.yml, fetch-depth 0); elsewhere a shallow clone skips."""
    git = shutil.which("git")
    if not git or not (ROOT / ".git").exists():
        pytest.skip("kein git-Checkout")
    flach = subprocess.run([git, "-C", str(ROOT), "rev-parse", "--is-shallow-repository"], capture_output=True,
                           text=True).stdout.strip()
    if flach != "false":
        if os.environ.get("GITHUB_ACTIONS"):
            pytest.fail("flacher Checkout in der GitHub-Prüfung – tests.yml braucht fetch-depth: 0")
        pytest.skip("flacher Checkout")
    geloescht = set()
    for befehl in (["log", "--no-renames", "--diff-filter=D", "--name-only", "--pretty=format:"],
                   ["diff", "HEAD", "--no-renames", "--diff-filter=D", "--name-only"]):
        aus = subprocess.run([git, "-C", str(ROOT), *befehl, "--", "app/public/vorlesen"], capture_output=True,
                             text=True, check=True).stdout
        geloescht |= {Path(z).name for z in aus.split() if z.endswith(".mp3")}
    verbraucht = vorlesen.verbraucht_lesen(vorlesen.VERBRAUCHT.read_text(encoding="utf-8"))
    assert geloescht <= verbraucht, f"{len(geloescht - verbraucht)} gelöschte Namen fehlen auf der Liste"


def test_only_the_forms_of_a_verb_are_spoken_as_a_list_of_words():
    """`ist_wortliste` decides by the text alone: every such text the app reads must be a verb's forms (a new
    „Hello, Mia“ without a mark would be spoken word by word), and every verb's forms must be one."""
    verben = json.loads((ROOT / "data" / "app" / "verben.json").read_text(encoding="utf-8"))["verben"]
    formen = set()
    for verb in verben:
        gesprochen = verb.get("sprechen") or [form.replace(" / ", ", ") for form in verb["formen"]]
        formen.add(", ".join(gesprochen))
        formen |= {form for form in gesprochen if ", " in form}
    texte = json.loads((ROOT / "app" / "src" / "daten" / "sprechtexte.json").read_text(encoding="utf-8"))
    assert {text for text in texte if vorlesen.ist_wortliste(text)} == formen
    assert vorlesen.ist_wortliste("was, were") and vorlesen.ist_wortliste("read, red, red")
    assert not any(vorlesen.ist_wortliste(t) for t in ("Hello, Mia!", "bed", "Yes, I can.", "get up, got up"))


def test_every_committed_clip_is_mpeg1_32k_mono():
    dateien = sorted((ROOT / "app" / "public" / "vorlesen").glob("*.mp3"))
    assert dateien
    for datei in dateien:
        assert vorlesen.mp3_rahmen(datei.read_bytes())[1:] == (1152, 32000, 1), datei.name


def test_a_single_word_has_a_believable_length():
    # Piper babbles on single words alone; a word is normally under about 1 s.
    assert vorlesen.einzelwort_grenze("and") == pytest.approx(0.76)
    assert vorlesen.einzelwort_grenze("seventy-five") == pytest.approx(1.32)  # the longest real word clip was 1.26 s
    assert vorlesen.einzelwort_grenze("Psst") == pytest.approx(0.83)
    assert vorlesen.einzelwort_grenze("Tom laughs.") is None and vorlesen.einzelwort_grenze("divided by") is None  # not one word
    assert vorlesen.einzelwort_grenze("") is None


def test_a_phrase_has_a_believable_length():
    """„TV man“ was committed at 2.70 s (a normal two-word take is 1.0–1.4 s) because phrases were never checked."""
    assert vorlesen.phrasen_grenze("TV man") == pytest.approx(1.4)
    assert vorlesen.phrasen_grenze("five pounds sixty") == pytest.approx(2.6)
    assert vorlesen.phrasen_grenze("bed") is None and vorlesen.phrasen_grenze("Tom laughs.") is None
    sprich, gesagt = _stimme([2.7, 1.2])
    pcm, rate, passt = vorlesen.sprich_bis_passend(sprich, "TV man")
    assert passt and len(pcm) / 2 / rate == 1.2 and gesagt == ["TV man", "TV man"]  # spoken as it stands
    sprich, _ = _stimme([2.7] * 6)
    assert not vorlesen.sprich_bis_passend(sprich, "TV man")[2]


def test_a_single_word_is_tried_with_a_comma_first():
    assert vorlesen.einzelwort_varianten("bed") == ["bed,"] * 4 + ["bed"] * 4 + ["bed!"] * 4
    assert vorlesen.einzelwort_varianten("Mrs.") == ["Mrs."] * 4  # already ends in a mark


def _stimme(dauern):
    """A stand-in voice: each call gives the next length (in seconds) as 16-bit mono at 1000 Hz."""
    gesagt = []

    def sprich(eingabe):
        gesagt.append(eingabe)
        return bytes(2 * round(dauern[len(gesagt) - 1] * 1000)), 1000
    return sprich, gesagt


def test_a_single_word_is_spoken_again_until_it_fits():
    sprich, gesagt = _stimme([8.5, 0.6])
    pcm, rate, passt = vorlesen.sprich_bis_passend(sprich, "and")
    assert passt and len(pcm) / 2 / rate == 0.6 and gesagt == ["and,", "and,"]


def test_the_shortest_try_is_kept_when_none_fits():
    sprich, gesagt = _stimme([5.0, 3.0, 4.0, 6.0, 2.0, 2.5, 3.5, 4.5, 2.2, 2.4, 2.6, 2.8])
    pcm, rate, passt = vorlesen.sprich_bis_passend(sprich, "TV")
    assert not passt and len(pcm) / 2 / rate == 2.0 and gesagt == ["TV,"] * 4 + ["TV"] * 4 + ["TV!"] * 4


def test_a_sentence_is_spoken_once():
    sprich, gesagt = _stimme([9.0])
    _, _, passt = vorlesen.sprich_bis_passend(sprich, "Tom has a very long sentence.")
    assert passt and gesagt == ["Tom has a very long sentence."]


def _ton(*teile, rate=1000):
    """16-bit mono PCM: („laut“ | „still“, seconds) one after the other — loud = ±3000, still = 0."""
    werte = array.array("h")
    for art, sekunden in teile:
        n = round(sekunden * rate)
        werte.extend([3000, -3000] * (n // 2) if art == "laut" else [0] * n)
    if sys.byteorder == "big":
        werte.byteswap()
    return werte.tobytes()


def test_the_longest_pause_lies_between_the_first_and_the_last_sound():
    assert vorlesen.laengste_pause(_ton(("still", 0.5), ("laut", 0.2), ("still", 0.3), ("laut", 0.2),
                                        ("still", 1.2), ("laut", 0.1), ("still", 2.0)), 1000) == pytest.approx(1.2)
    assert vorlesen.laengste_pause(_ton(("still", 1.0), ("laut", 0.5), ("still", 1.0)), 1000) == 0
    assert vorlesen.laengste_pause(_ton(("still", 1.0)), 1000) == 0
    leise = array.array("h", [200, -200] * 500).tobytes()  # RMS 200: silence
    assert vorlesen.laengste_pause(_ton(("laut", 0.1)) + leise + _ton(("laut", 0.1)), 1000) == pytest.approx(1.0)


def test_a_sentence_with_a_long_pause_inside_is_spoken_again():
    """A take can hold a long silence the text does not have; the next take is mostly fine."""
    takes = [_ton(("laut", 0.3), ("still", 1.9), ("laut", 0.3)), _ton(("laut", 0.3), ("still", 1.0), ("laut", 0.3)),
             _ton(("laut", 0.3), ("still", 0.4), ("laut", 0.3))]
    gesagt = []

    def sprich(eingabe):
        gesagt.append(eingabe)
        return takes[len(gesagt) - 1], 1000
    pcm, _, passt = vorlesen.sprich_bis_passend(sprich, "Five plus five is")
    assert passt and pcm == takes[2] and gesagt == ["Five plus five is"] * 3

    gesagt.clear()
    takes[:] = [_ton(("laut", 0.3), ("still", s), ("laut", 0.3)) for s in (1.9, 1.2, 1.5, 0.9, 1.1, 1.0)]
    pcm, _, passt = vorlesen.sprich_bis_passend(sprich, "Five plus five is")
    assert not passt and pcm == takes[3] and len(gesagt) == vorlesen.VERSUCHE_SATZ  # the shortest pause stays


def test_a_sentence_without_a_mark_inside_may_hold_a_shorter_pause():
    """In sums 0.6–0.8 s of silence after „Three“ is longer than the voice's own full stop (0.49 s)."""
    assert vorlesen.pause_grenze("Three plus four is seven") == vorlesen.PAUSE_GRENZE_OHNE_ZEICHEN == 0.6
    assert vorlesen.pause_grenze("Is it big?") == 0.6  # the mark at the end does not count
    assert vorlesen.pause_grenze("“Three plus four is seven!”") == 0.6  # nor quote marks around it
    for text in ("Wait; then go", "Look: a dog", "Beep… apple"):  # every mark inside counts
        assert vorlesen.pause_grenze(text) == 0.8, text
    for text in ("Robo, can you play music for us?", "Mia sings. Tom laughs.", "Grandma says, “Hi!”"):
        assert vorlesen.pause_grenze(text) == vorlesen.PAUSE_GRENZE == 0.8
    take = _ton(("laut", 0.3), ("still", 0.7), ("laut", 0.3))
    assert vorlesen.sprich_bis_passend(lambda e: (take, 1000), "Robo, can you play music for us?")[2]
    assert not vorlesen.sprich_bis_passend(lambda e: (take, 1000), "Three plus four is seven")[2]


def test_some_single_words_are_given_to_the_voice_another_way():
    """„Is,“ has no stress (/ɪz/) — „Iz,“ is /ˈɪz/; „fine,“ sounds like „Finn“, „fine!“ is right.
    The text stays, only what Piper gets changes — and so the name („wort iz,“)."""
    assert vorlesen.einzelwort_varianten("Is") == vorlesen.einzelwort_varianten("is") == ["iz,"] * 4
    assert vorlesen.einzelwort_varianten("fine") == ["fine!"] * 4
    einst = vorlesen.einstellung("en_GB-cori-high", 1.15)
    assert vorlesen.text_einstellung(einst, "Is") == einst + "|wort iz,"
    assert vorlesen.text_einstellung(einst, "fine") == einst + "|wort fine!"
    assert vorlesen.clips(["fine"], einst)["fine"] != vorlesen.schluessel(einst + "|wort ,", "fine")


def test_a_list_of_words_is_spoken_word_by_word():
    """„come, came, come“ runs together in one take: each word alone, 350 ms between them."""
    sprich, gesagt = _stimme([0.5, 8.0, 0.6, 0.5])
    pcm, rate, passt = vorlesen.sprich_bis_passend(sprich, "come, came, come")
    assert passt and gesagt == ["come,", "came,", "came,", "come,"]
    stille = vorlesen.LISTEN_PAUSE_MS - 2 * vorlesen.RAND_MS  # every word brings its margins
    assert len(pcm) / 2 / rate == pytest.approx(0.5 + 0.6 + 0.5 + 2 * stille / 1000)
    sprich, _ = _stimme([0.5] + [5.0] * 12 + [0.5])
    assert not vorlesen.sprich_bis_passend(sprich, "say, said, said")[2]  # one word did not fit


# Phrases whose clip is a little over the limit: „TV“ is spelled out, the best of 13 takes is 1.51 s (limit 1.4 + 0.1).
PHRASE_LANG_ANGENOMMEN = {"TV man"}


def test_no_committed_phrase_is_stretched():
    """Every committed clip of a phrase (two or more words, no mark) fits `phrasen_grenze`, with LAME's padding."""
    inhalt = json.loads((ROOT / "app" / "src" / "daten" / "vorlesen.json").read_text(encoding="utf-8"))
    ablage = ROOT / "app" / "public" / "vorlesen"
    zu_lang = {text for text, name in inhalt["dateien"].items() if vorlesen.phrasen_grenze(text)
               and vorlesen.mp3_dauer((ablage / name).read_bytes())
               > vorlesen.phrasen_grenze(text) + vorlesen.MP3_POLSTER}
    assert zu_lang <= PHRASE_LANG_ANGENOMMEN, f"zu lang: {sorted(zu_lang - PHRASE_LANG_ANGENOMMEN)}"
    tv = vorlesen.mp3_dauer((ablage / inhalt["dateien"]["TV man"]).read_bytes())
    assert tv < 1.6, tv  # it was 2.70 s


# Single words whose clip may be longer than their letters (none).
LANG_ANGENOMMEN: set[str] = set()


def test_no_committed_single_word_is_babbled():
    """Every committed clip of one word fits its letters, with LAME's padding — except the accepted ones."""
    inhalt = json.loads((ROOT / "app" / "src" / "daten" / "vorlesen.json").read_text(encoding="utf-8"))
    ablage = ROOT / "app" / "public" / "vorlesen"
    zu_lang = {text for text, name in inhalt["dateien"].items() if vorlesen.einzelwort_grenze(text)
               and vorlesen.mp3_dauer((ablage / name).read_bytes())
               > vorlesen.einzelwort_grenze(text) + vorlesen.MP3_POLSTER}
    assert zu_lang <= LANG_ANGENOMMEN, f"zu lang: {sorted(zu_lang - LANG_ANGENOMMEN)}"


def test_the_committed_clips_are_matched_into_the_cache(tmp_path):
    """A fresh checkout has no cache (.tmp/ is not in git), an older one may hold another rendering under the same
    name: the committed clip wins; a clip only the cache has stays."""
    cache, ablage = tmp_path / "cache", tmp_path / "ablage"
    cache.mkdir()
    ablage.mkdir()
    namen = vorlesen.clips(["and", "bed", "Tom laughs."], vorlesen.einstellung("v", 1.15))
    (ablage / namen["and"]).write_bytes(rahmen(20))  # committed, the cache is empty
    (ablage / namen["bed"]).write_bytes(rahmen(15))  # committed after the repair …
    (cache / namen["bed"]).write_bytes(rahmen(190))  # … the cache still holds the babbled clip
    (cache / namen["Tom laughs."]).write_bytes(rahmen(40))  # spoken, not committed yet
    assert vorlesen.cache_abgleichen(namen, cache, ablage) == 2
    assert [(cache / namen[t]).read_bytes() for t in ("and", "bed", "Tom laughs.")] == [rahmen(20), rahmen(15),
                                                                                       rahmen(40)]
    assert vorlesen.cache_abgleichen(namen, cache, ablage) == 0


def _ohne_piper(monkeypatch, tmp_path, texte, sprich, ablage, fassungen=None, verbraucht=()):
    """main() on folders in tmp_path with stand-ins for Piper and LAME: `sprich(eingabe) -> seconds`; the encoder
    writes as many frames (0.036 s each) as the sound needs. `ablage` = the committed clips {text: bytes} under
    their names without `fassungen` (the takes main() then reads)."""
    stimme = tmp_path / "stimme" / "en_GB-cori-high.onnx"
    stimme.parent.mkdir()
    stimme.write_bytes(b"")
    stimme.with_name(stimme.name + ".json").write_bytes(b"")
    (tmp_path / "sprechtexte.json").write_text(json.dumps(texte), encoding="utf-8")
    (tmp_path / "fassungen.json").write_text(json.dumps(fassungen or {}), encoding="utf-8")
    (tmp_path / "verbraucht.txt").write_text(vorlesen.verbraucht_schreiben(set(verbraucht)), encoding="utf-8")
    for konstante, pfad in (("EINGABE", "sprechtexte.json"), ("AUSGABE", "vorlesen.json"), ("ABLAGE", "ablage"),
                            ("CACHE", "cache"), ("FASSUNGEN", "fassungen.json"), ("VERBRAUCHT", "verbraucht.txt")):
        monkeypatch.setattr(vorlesen, konstante, tmp_path / pfad)
    namen = vorlesen.clips(texte, vorlesen.einstellung(stimme.stem, vorlesen.TEMPO))
    (tmp_path / "ablage").mkdir()
    for text, daten in ablage.items():
        (tmp_path / "ablage" / namen[text]).write_bytes(daten)
    gesagt = []

    def sprechen(_stimme, _konfig, eingabe, _pause, _rand):
        gesagt.append(eingabe)
        return bytes(2 * round(sprich(eingabe) * 1000)), 1000  # 16-bit mono at 1000 Hz

    piper = types.ModuleType("piper")
    piper.PiperVoice = types.SimpleNamespace(load=lambda pfad: None)
    piper.SynthesisConfig = lambda **_: None
    monkeypatch.setitem(sys.modules, "piper", piper)
    monkeypatch.setitem(sys.modules, "lameenc", types.ModuleType("lameenc"))
    monkeypatch.setattr(vorlesen, "_piper_wav", lambda: types.SimpleNamespace(sprechen=sprechen))
    monkeypatch.setattr(vorlesen, "mp3_kodieren", lambda pcm, rate: rahmen(math.ceil(len(pcm) / 2 / rate / 0.036)))
    return ["--stimme", str(stimme)], {text: tmp_path / "ablage" / name for text, name in namen.items()}, gesagt


@pytest.mark.parametrize("veraltet", [False, True])
def test_a_run_keeps_every_committed_clip(monkeypatch, tmp_path, veraltet):
    """Regression: with an empty cache (a fresh checkout) every text was spoken again and every committed clip
    replaced by a new rendering under the same name; an older cache put its old clip back. Only the new text is
    spoken and the committed clips stay as they are."""
    committed = {"and": rahmen(20), "Tom laughs.": rahmen(40)}
    argv, dateien, gesagt = _ohne_piper(monkeypatch, tmp_path, ["and", "Tom laughs.", "Mia sings."], lambda e: 1.0,
                                        committed)
    if veraltet:  # the babbled „and“ from before the repair, under the same name
        (tmp_path / "cache").mkdir()
        (tmp_path / "cache" / dateien["and"].name).write_bytes(rahmen(190))
    assert vorlesen.main(argv) == 0
    assert gesagt == ["Mia sings."]
    assert {t: dateien[t].read_bytes() for t in committed} == committed
    assert dateien["Mia sings."].is_file()


def test_a_new_take_gets_a_new_clip_and_the_old_one_goes(monkeypatch, tmp_path):
    """A bad committed clip is spoken again by giving its text a take in tools/vorlesen_fassungen.json: it gets a
    new name (nothing on the server is overwritten), the old file is removed from app/public/vorlesen/."""
    alt = rahmen(110)  # „Five plus five is“ with 1.94 s of silence inside
    frueher = "f" * 40 + ".mp3"  # a name used up before this run
    argv, dateien, gesagt = _ohne_piper(monkeypatch, tmp_path, ["Five plus five is", "Tom laughs."], lambda e: 1.0,
                                        {"Five plus five is": alt, "Tom laughs.": rahmen(40)},
                                        fassungen={"Five plus five is": 2}, verbraucht={frueher})
    assert vorlesen.main(argv) == 0
    assert gesagt == ["Five plus five is"]
    assert not dateien["Five plus five is"].exists() and dateien["Tom laughs."].read_bytes() == rahmen(40)
    inhalt = json.loads((tmp_path / "vorlesen.json").read_text(encoding="utf-8"))
    neu = tmp_path / "ablage" / inhalt["dateien"]["Five plus five is"]
    assert neu != dateien["Five plus five is"] and neu.is_file() and neu.read_bytes() != alt
    verbraucht = vorlesen.verbraucht_lesen((tmp_path / "verbraucht.txt").read_text(encoding="utf-8"))
    assert verbraucht == {frueher, dateien["Five plus five is"].name}  # the removed name joins the list
    assert not (tmp_path / "verbraucht.teil").exists()


def test_a_missing_list_fails_the_run(monkeypatch, tmp_path, capsys):
    """Regression: without the file the refusal was off and a used-up name could be spoken anew."""
    argv, dateien, gesagt = _ohne_piper(monkeypatch, tmp_path, ["Tom laughs.", "Mia sings."], lambda e: 1.0,
                                        {"Tom laughs.": rahmen(40)})
    (tmp_path / "verbraucht.txt").unlink()
    assert vorlesen.main(argv) == 1
    assert "verbraucht.txt fehlt" in capsys.readouterr().out  # tools/vorlesen_verbraucht.txt in the real run
    assert gesagt == [] and not (tmp_path / "verbraucht.txt").exists() and not (tmp_path / "vorlesen.json").exists()


def test_another_tempo_is_a_trial_unless_it_is_meant(monkeypatch, tmp_path, capsys):
    """Regression: a run with another tempo renamed every clip, removed all of them and used up their names.
    It speaks into the cache only; --umstellen really switches."""
    argv, dateien, gesagt = _ohne_piper(monkeypatch, tmp_path, ["Tom laughs.", "Mia sings."], lambda e: 1.0,
                                        {"Tom laughs.": rahmen(40), "Mia sings.": rahmen(30)})
    vorher = sorted(p.name for p in (tmp_path / "ablage").iterdir())
    liste = (tmp_path / "verbraucht.txt").read_text(encoding="utf-8")
    assert vorlesen.main(argv + ["--tempo", "1.25"]) == 0
    assert "Probelauf" in capsys.readouterr().out and len(gesagt) == 2
    assert sorted(p.name for p in (tmp_path / "ablage").iterdir()) == vorher
    assert (tmp_path / "verbraucht.txt").read_text(encoding="utf-8") == liste
    assert not (tmp_path / "vorlesen.json").exists()
    assert vorlesen.main(argv + ["--tempo", "1.25", "--umstellen"]) == 0
    verbraucht = vorlesen.verbraucht_lesen((tmp_path / "verbraucht.txt").read_text(encoding="utf-8"))
    assert verbraucht == set(vorher) and not set(vorher) & {p.name for p in (tmp_path / "ablage").iterdir()}
    assert json.loads((tmp_path / "vorlesen.json").read_text(encoding="utf-8"))["tempo"] == 1.25


def test_no_list_of_words_holds_a_word_spoken_another_way():
    """`SO_GESPROCHEN` changes how a word is spoken and so its name — inside a list of words the list's name would
    not show it. No verb form is such a word; a new one needs the list's name too."""
    texte = json.loads((ROOT / "app" / "src" / "daten" / "sprechtexte.json").read_text(encoding="utf-8"))
    assert not [t for t in texte if vorlesen.ist_wortliste(t)
                and set(w.lower() for w in t.split(", ")) & set(vorlesen.SO_GESPROCHEN)]


def test_a_used_name_fails_the_run_before_anything_is_spoken(monkeypatch, tmp_path, capsys):
    """A take removed from vorlesen_fassungen.json, or a text that comes back, would get its old
    name again — whose old clip may still lie on the server and, in a stale cache, would even be copied back."""
    texte = ["Five plus five is", "Tom laughs."]
    alt_name = vorlesen.clips(texte, vorlesen.einstellung("en_GB-cori-high", vorlesen.TEMPO))["Five plus five is"]
    argv, dateien, gesagt = _ohne_piper(monkeypatch, tmp_path, texte, lambda e: 1.0, {"Tom laughs.": rahmen(40)},
                                        verbraucht={alt_name})
    (tmp_path / "cache").mkdir()
    (tmp_path / "cache" / alt_name).write_bytes(rahmen(110))  # the old clip in a stale cache
    assert vorlesen.main(argv) == 1
    aus = capsys.readouterr().out
    assert "verbrauchten Namen" in aus and "„Five plus five is“" in aus and "neue Fassung" in aus
    assert gesagt == [] and not (tmp_path / "vorlesen.json").exists() and not dateien["Five plus five is"].exists()


def test_a_failed_text_fails_the_run_and_writes_nothing(monkeypatch, tmp_path, capsys):
    """One failed text fails the run and nothing is written."""
    def sprich(eingabe):
        if eingabe.startswith("Lea"):
            raise RuntimeError("Piper kaputt")
        return 1.0
    argv, _, _ = _ohne_piper(monkeypatch, tmp_path, ["Tom laughs.", "Mia sings.", "Lea runs."], sprich,
                             {"Tom laughs.": rahmen(40)})
    vorher = sorted(p.name for p in (tmp_path / "ablage").iterdir())
    assert vorlesen.main(argv) == 1
    aus = capsys.readouterr().out
    assert "FEHLER – 1 Problem" in aus and "„Lea runs.“: Piper kaputt" in aus
    assert sorted(p.name for p in (tmp_path / "ablage").iterdir()) == vorher
    assert not (tmp_path / "vorlesen.json").exists()


def test_the_hint_names_each_kind_of_text_that_did_not_fit(monkeypatch, tmp_path, capsys):
    """Every try too long: a word (12 tries), a list (each word 12 tries), a sentence (6 tries, its pause)."""
    argv, _, _ = _ohne_piper(monkeypatch, tmp_path, ["bed", "go, went, gone", "Tom laughs."], lambda e: 5.0, {})
    monkeypatch.setattr(vorlesen, "laengste_pause", lambda pcm, rate: 1.5)
    assert vorlesen.main(argv) == 0
    aus = capsys.readouterr().out
    assert "Hinweis – 3 Text(e) passen nach allen Versuchen nicht" in aus
    assert "„bed“ 5.0 s" in aus and "„go, went, gone“ (ein Wort zu lang)" in aus and "„Tom laughs.“ (Pause 1.5 s)" in aus


@pytest.mark.parametrize("abbruch", [RuntimeError, KeyboardInterrupt])
def test_a_clip_that_does_not_fit_is_named_after_a_failed_or_stopped_run(monkeypatch, tmp_path, capsys, abbruch):
    """Regression: the misfit stayed in the cache and the next run published it without the hint. It is named until
    its text gets a new take."""
    kaputt = [abbruch]

    def sprich(eingabe):
        if eingabe.startswith("Mia") and kaputt:
            raise kaputt[0]("Piper kaputt")
        return 5.0 if eingabe.startswith("bed") else 1.0
    argv, _, _ = _ohne_piper(monkeypatch, tmp_path, ["bed", "Mia sings."], sprich, {})
    if abbruch is KeyboardInterrupt:
        with pytest.raises(KeyboardInterrupt):
            vorlesen.main(argv)
    else:
        assert vorlesen.main(argv) == 1
        assert "„bed“ 5.0 s" in capsys.readouterr().out
    kaputt.clear()
    for _ in range(2):  # the run that publishes it and every later one
        assert vorlesen.main(argv) == 0
        assert "Hinweis – 1 Text(e)" in (aus := capsys.readouterr().out) and "„bed“ 5.0 s" in aus
    (tmp_path / "fassungen.json").write_text('{"bed": 2}', encoding="utf-8")
    monkeypatch.setattr(vorlesen, "einzelwort_grenze", lambda text: None)  # the new take fits
    assert vorlesen.main(argv) == 0
    assert "Hinweis" not in capsys.readouterr().out


def test_a_committed_clip_takes_the_hint_of_the_cached_one_away(tmp_path):
    """The note spoke of a cached clip that a committed one replaces."""
    cache, ablage = tmp_path / "cache", tmp_path / "ablage"
    cache.mkdir()
    ablage.mkdir()
    namen = vorlesen.clips(["bed"], vorlesen.einstellung("v", 1.15))
    (ablage / namen["bed"]).write_bytes(rahmen(15))
    (cache / namen["bed"]).write_bytes(rahmen(190))
    vorlesen.hinweis_datei(cache / namen["bed"]).write_text("„bed“ 6.8 s", encoding="utf-8")
    assert vorlesen.cache_abgleichen(namen, cache, ablage) == 1
    assert not vorlesen.hinweis_datei(cache / namen["bed"]).exists()


def test_a_sentence_in_parts_is_spoken_part_by_part():
    """Regression („five“ came out as „feef“): a text of IN_TEILEN is spoken part by part, each part as it
    stands (no comma for a one-word part: „Five,“ is sometimes closed, bare „Five“ is not), a part again
    until it fits, the parts joined with TEILE_PAUSE_MS between them; its name says so."""
    sprich, gesagt = _stimme([3.0, 0.5, 1.2])
    pcm, rate, passt = vorlesen.sprich_bis_passend(sprich, "Five minus three is")
    assert passt and gesagt == ["Five", "Five", "minus three is"]
    stille = vorlesen.TEILE_PAUSE_MS - 2 * vorlesen.RAND_MS
    assert len(pcm) / 2 / rate == pytest.approx(0.5 + stille / 1000 + 1.2)
    sprich, gesagt = _stimme([3.0] * vorlesen.VERSUCHE_SATZ + [1.2])
    assert not vorlesen.sprich_bis_passend(sprich, "Five minus three is")[2]  # the shortest try stays, not fitting
    einst = vorlesen.einstellung("en_GB-cori-high", 1.15)
    assert vorlesen.text_einstellung(einst, "Five minus three is") == f"{einst}|teile 200 Five / minus three is"
    assert vorlesen.text_einstellung(einst, "Five minus three is two") == einst  # a good clip keeps its name
    assert vorlesen.text_einstellung(einst, "Ninety-five") == f"{einst}|wort ninety-five"


def test_a_sum_with_a_closed_five_or_nine_is_always_spoken_in_parts():
    """Regression: a level dropped „Five minus five is“, its entry in IN_TEILEN went, the level took the sum back
    and the clip said „fiv minus five is“ again. Every sum once measured with a closed first word is listed here
    for good; as long as the app reads it, it is spoken in parts."""
    zu = {"Five minus one is", "Five minus one is four", "Five minus two is three", "Five minus three is",
          "Five minus four is", "Five minus four is one", "Five minus five is", "Five minus five is zero",
          "Five minus zero is five", "Eight minus five is three", "Nine minus five is", "Nine minus five is four",
          "Nine minus four is five", "Nine minus nine is zero"}
    texte = set(json.loads((ROOT / "app" / "src" / "daten" / "sprechtexte.json").read_text(encoding="utf-8")))
    assert zu & texte <= set(vorlesen.IN_TEILEN), "spoken in one go: " + ", ".join(sorted(zu & texte - set(vorlesen.IN_TEILEN)))


def test_every_sentence_in_parts_is_a_text_and_its_parts_are_its_words():
    texte = set(json.loads((ROOT / "app" / "src" / "daten" / "sprechtexte.json").read_text(encoding="utf-8")))
    for text, teile in vorlesen.IN_TEILEN.items():
        assert text in texte, text  # no stale entry
        assert " ".join(teile) == text and len(teile) >= 2 and all(t.strip() == t and t for t in teile), text
        assert not vorlesen.ist_wortliste(text) and not vorlesen.einzelwort_grenze(text)
