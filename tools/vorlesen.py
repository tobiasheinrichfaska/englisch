"""MP3 files for everything the web app reads aloud — on Linux and on Windows. MP3 instead of the device's speech
output, single words too, spoken by Piper. Input: app/src/daten/sprechtexte.json (written by python build.py). Output: one file
per text in app/public/vorlesen/<key>.mp3 (copied next to the app's page, loaded on a tap) and
app/src/daten/vorlesen.json = {stimme, tempo, dateien: {"<text>": "<key>.mp3"}}. Files in app/public/vorlesen/
that no text needs any more are removed.

    .tmp/piper/venv/bin/python -I tools/vorlesen.py [--stimme <voice.onnx>] [--tempo 1.15] [--umstellen]
    .tmp\\piper\\venv\\Scripts\\python.exe -I tools\\vorlesen.py          (Windows)

Voice = Piper (offline neural speech, set up once in .tmp/piper/, see CLAUDE.md „Piper einrichten“; the venv
also needs `lameenc`). tools/piper_wav.py speaks a text (sentences joined with a pause, the silence cut to
60 ms), LAME (`lameenc`) makes the MP3: MPEG-1 Layer III, 32 kHz mono, 48 kbit/s. An encoder can drop the
end of a clip — every new clip is therefore checked to be at least as long as its sound. Piper babbles on many
single words alone (several seconds; a word is normally under about 1 s). A clip of ONE word is
therefore spoken again until its length fits its letters (`einzelwort_grenze`): first with „,“ (the steadiest:
„bed,“ 0.5–0.6 s in every try, „bed“ 2–4.7 s), then as it is, then with „!“; if no try fits, the shortest is
kept and named in every run (from a note next to it in the cache) until its text gets a new take (below). A
list of words („say, said, said“) is spoken word by word, each like one word, with LISTEN_PAUSE_MS between them; a sentence whose take holds a pause longer
than its limit is spoken again (`laengste_pause`, `pause_grenze`: 0.8 s, 0.6 s without a mark inside). A run speaks
only texts that have no clip yet. The committed
clips in app/public/vorlesen/ are the clips: at the start of a run each one is copied into the cache
.tmp/vorlesen/ where the cache lacks it or holds another (a fresh checkout has no cache: .tmp/ is not in git), so a
run never speaks a committed text again and never puts a new rendering under a committed name. Voice, tempo, volume, margins, pause and encoder are part
of every file name, and so is how a text is spoken and its take (`text_einstellung`): a bad committed clip is
spoken again by giving its text a new take in tools/vorlesen_fassungen.json — then it has a new name, and no
device or server keeps the old clip under it. The server never deletes, so a name once removed is used up for good:
tools/vorlesen_verbraucht.txt lists them, a run refuses such a name and adds every name it removes. Another voice or tempo is a trial unless `--umstellen` is given: it speaks into the cache only and
leaves app/public/vorlesen/, vorlesen.json and the list as they are.
Piper and lameenc are imported only in main(); the pure parts run in the normal suite (tests/test_vorlesen.py).
"""

from __future__ import annotations

import argparse
import array
import hashlib
import importlib.util
import json
import re
import shutil
import sys
from pathlib import Path

PROJEKT = Path(__file__).resolve().parent.parent
STIMME = PROJEKT / ".tmp" / "piper" / "stimme" / "en_GB-cori-high.onnx"
EINGABE = PROJEKT / "app" / "src" / "daten" / "sprechtexte.json"
AUSGABE = PROJEKT / "app" / "src" / "daten" / "vorlesen.json"
ABLAGE = PROJEKT / "app" / "public" / "vorlesen"
CACHE = PROJEKT / ".tmp" / "vorlesen"

TEMPO = 1.15
LAUTSTAERKE = "0.9"
RAND_MS = 60
PAUSE_MS = 250
# The last part of every file name's setting: which encoder in which format.
ENCODER = "lame 32000/48k"
AUS_RATE = 32000
BITRATE_KBPS = 48
VERSUCHE_EINZELWORT = 4  # per spelling: the word with „,“, then as it is, then with „!“
MP3_POLSTER = 0.1  # LAME adds a few frames: a fitting sound can measure up to about this much longer as MP3
VERSUCHE_SATZ = 6  # a sentence with a pause too long inside is spoken again (see laengste_pause)
PAUSE_GRENZE = 0.8  # s: the longest believable pause inside a clip — between sentences and at commas 0.37–0.59 s
# s: the same for a text without a mark inside („Three plus four is seven“): the voice's own full stop is 0.49 s
# (median, 90th percentile 0.54 s) — a silence of 0.6–0.8 s after „Three“ sounds like a dropout.
PAUSE_GRENZE_OHNE_ZEICHEN = 0.6
INNERE_ZEICHEN = re.compile(r"[,.!?:;…]")
# What Piper gets for a single word it says better from another spelling: „Is,“ has no stress (/ɪz/), „Iz,“ is
# /ˈɪz/; „fine,“ sounds like „Finn“, „fine!“ is right; „ninety-five,“ comes out /fiːv/, bare „ninety-five“
# /faɪv/. By the word in lower case; part of the clip's name („wort iz,“).
SO_GESPROCHEN = {"is": "iz,", "fine": "fine!", "ninety-five": "ninety-five"}
# Sentences the voice says wrong in one go, spoken in parts and joined with TEILE_PAUSE_MS: before „minus“ Piper
# closes „five“ to /fiːv/ or /fɪv/ and „nine“ likewise, while „Five“ and „Nine“ alone are open. Each part is
# given to Piper as it stands; the parts joined with spaces are the text (tested). Part of the clip's name
# („teile 200 Five / minus three is“).
IN_TEILEN: dict[str, tuple[str, ...]] = {
    "Five minus one is": ("Five", "minus one is"),
    "Five minus one is four": ("Five", "minus one is four"),
    "Five minus two is three": ("Five", "minus two is three"),
    "Five minus three is": ("Five", "minus three is"),
    "Five minus four is": ("Five", "minus four is"),
    "Five minus five is": ("Five", "minus five is"),
    "Five minus five is zero": ("Five", "minus five is zero"),
    # These two sound like „Fave minus …“ in one go.
    "Five minus zero is five": ("Five", "minus zero is five"),
    "Five minus four is one": ("Five", "minus four is one"),
    "Eight minus five is three": ("Eight minus", "five is three"),
    "Nine minus five is": ("Nine", "minus five is"),
    "Nine minus five is four": ("Nine", "minus five is four"),
    # In one go these two sound like „Then minus …“.
    "Nine minus four is five": ("Nine", "minus four is five"),
    "Nine minus nine is zero": ("Nine", "minus nine is zero"),
}
TEILE_PAUSE_MS = 200  # between the parts, the margins included: a short break, shorter than at a comma (0.37 s)
STILLE_RMS = 250  # a 10 ms frame quieter than this (RMS of 16-bit samples) counts as silence
LISTEN_PAUSE_MS = 350  # between the words of a list („say, said, said“), the margins included
# Texts whose committed clip was bad and is spoken again: text → take (2, 3 …), part of the clip's name. An entry is
# permanent — removed or lowered, its text would get an old name back (refused, see VERBRAUCHT).
FASSUNGEN = PROJEKT / "tools" / "vorlesen_fassungen.json"
# Every clip name that was ever removed from app/public/vorlesen/, one per line: the server never deletes, so its old
# clip may still lie there and on devices under that name. A run refuses such a name and adds the names it removes.
VERBRAUCHT = PROJEKT / "tools" / "vorlesen_verbraucht.txt"
NAME = re.compile(r"[0-9a-f]{40}\.mp3")
WORTLISTE = re.compile(r"[A-Za-z'-]+(?:, [A-Za-z'-]+)+")


def ist_wortliste(text: str) -> bool:
    """A text of single words joined by „, “ and nothing else — the forms of an irregular verb („say, said, said“,
    „was, were“). Spoken in one go the voice babbles or runs them together, so such a list is spoken word by
    word."""
    return bool(WORTLISTE.fullmatch(text))


def laengste_pause(pcm: bytes, rate: int) -> float:
    """The longest run of silent 10 ms frames (RMS ≤ STILLE_RMS) between the first and the last sound, in
    seconds. Some takes hold a silence of 1–2 s where the text has none — true silence (below −63 dBFS),
    different in every take."""
    werte = array.array("h")
    werte.frombytes(pcm[: len(pcm) // 2 * 2])
    if sys.byteorder == "big":
        werte.byteswap()
    schritt = max(rate // 100, 1)
    laut = [sum(w * w for w in werte[i:i + schritt]) / schritt > STILLE_RMS ** 2
            for i in range(0, len(werte) - schritt + 1, schritt)]
    if True not in laut:
        return 0.0
    erste, letzte = laut.index(True), len(laut) - 1 - laut[::-1].index(True)
    laengste = lauf = 0
    for ist_laut in laut[erste:letzte + 1]:
        lauf = 0 if ist_laut else lauf + 1
        laengste = max(laengste, lauf)
    return laengste * schritt / rate


def einzelwort_grenze(text: str) -> float | None:
    """The longest believable clip of ONE word (no space): 0.55 s + 0.07 s per letter — „seventy-five“ 1.32 s,
    „and“ 0.76 s; real single words have a median of 0.76 s and reach 1.26 s, babbled ones 1.5 s and more.
    None for a text of several words (sentences are not checked)."""
    if not text.strip() or " " in text.strip():
        return None
    return 0.55 + 0.07 * max(sum(ch.isalpha() for ch in text), 1)


PHRASE = re.compile(r"[A-Za-z'-]+(?: [A-Za-z'-]+)+")


def phrasen_grenze(text: str) -> float | None:
    """The longest believable clip of a PHRASE — two or more words, no mark at all („TV man“, „five pounds sixty“):
    the one-word limit plus 0.5 s for every further word. Calibrated on the committed phrases: a take over it was a
    stretched one („TV man“ 2.70 s, a normal take is 1.0–1.4 s); 6 of 2050 clips exceed it. None for one word and
    for a text with a mark (a sentence: only its pauses are checked)."""
    if not PHRASE.fullmatch(text):
        return None
    return 0.55 + 0.07 * sum(ch.isalpha() for ch in text) + 0.5 * (len(text.split()) - 1)


def einzelwort_varianten(text: str) -> list[str]:
    """What Piper is given for one word, in order: with „,“, then the word itself, then with „!“ (a mark steadies
    the voice), each VERSUCHE_EINZELWORT times (every run of the voice differs a little). A word that ends in a
    mark keeps it."""
    if text.lower() in SO_GESPROCHEN:
        return [SO_GESPROCHEN[text.lower()]] * VERSUCHE_EINZELWORT
    if not text[-1:].isalnum():
        return [text] * VERSUCHE_EINZELWORT
    return [text + ","] * VERSUCHE_EINZELWORT + [text] * VERSUCHE_EINZELWORT + [text + "!"] * VERSUCHE_EINZELWORT


def pause_grenze(text: str) -> float:
    """The longest pause a take of this sentence may hold: PAUSE_GRENZE, or PAUSE_GRENZE_OHNE_ZEICHEN when no mark
    stands inside it (the one at its end does not count)."""
    return PAUSE_GRENZE if INNERE_ZEICHEN.search(text.rstrip(",.!?:;…”\"' ")) else PAUSE_GRENZE_OHNE_ZEICHEN


def beurteilen(text: str, pcm: bytes, rate: int) -> tuple[float, bool]:
    """(badness, fits) of one take: one word is judged by its length, a phrase by its length AND its longest pause,
    a sentence by its longest pause. Of two takes the lower badness is the better."""
    dauer = len(pcm) / 2 / rate  # 16-bit mono
    wort = einzelwort_grenze(text)
    if wort:
        return dauer, dauer <= wort
    pause = laengste_pause(pcm, rate)
    phrase = phrasen_grenze(text)
    if phrase is None:
        return pause, pause <= pause_grenze(text)
    zu_lang = max(dauer - phrase, 0.0)
    return zu_lang * 10 + pause, zu_lang == 0 and pause <= pause_grenze(text)


def sprich_bis_passend(sprich, text: str) -> tuple[bytes, int, bool]:
    """`sprich(eingabe) -> (pcm, rate)`. Returns the take to keep and whether it fits:
    - one word: its variants until a try fits `einzelwort_grenze`, else the shortest try;
    - a list of words (`ist_wortliste`): each word on its own like one word, joined so that LISTEN_PAUSE_MS lie
      between them; it fits when every word fits;
    - a phrase (`phrasen_grenze`): up to VERSUCHE_SATZ times until it fits its length and holds no pause longer
      than `pause_grenze(text)`, else the best take;
    - a sentence: up to VERSUCHE_SATZ times until no pause inside is longer than `pause_grenze(text)`, else the
      take with the shortest such pause;
    - a text of IN_TEILEN: each part as it stands (one word up to VERSUCHE_SATZ times until its length fits, a
      sentence until no pause is too long), joined so that TEILE_PAUSE_MS lie between them; it fits when every
      part fits."""
    if text in IN_TEILEN:
        teile, raten, passt = [], set(), True
        for teil in IN_TEILEN[text]:
            bester = None
            for _ in range(VERSUCHE_SATZ):
                pcm, rate = sprich(teil)
                mass, passt_teil = beurteilen(teil, pcm, rate)
                if bester is None or mass < bester[2]:
                    bester = (pcm, rate, mass, passt_teil)
                if passt_teil:
                    break
            teile.append(bester[0])
            raten.add(bester[1])
            passt = passt and bester[3]
        if len(raten) != 1:
            raise ValueError("die Teile kamen in verschiedenen Abtastraten")
        rate = raten.pop()
        stille = b"\x00\x00" * (rate * max(TEILE_PAUSE_MS - 2 * RAND_MS, 0) // 1000)
        return stille.join(teile), rate, passt
    if ist_wortliste(text):
        teile, raten, passt = [], set(), True
        for wort in text.split(", "):
            pcm, rate, wort_passt = sprich_bis_passend(sprich, wort)
            teile.append(pcm)
            raten.add(rate)
            passt = passt and wort_passt
        if len(raten) != 1:
            raise ValueError("die Wörter kamen in verschiedenen Abtastraten")
        stille = b"\x00\x00" * (rate * max(LISTEN_PAUSE_MS - 2 * RAND_MS, 0) // 1000)
        return stille.join(teile), rate, passt
    bester = None
    for eingabe in (einzelwort_varianten(text) if einzelwort_grenze(text) else [text] * VERSUCHE_SATZ):
        pcm, rate = sprich(eingabe)
        mass, passt_take = beurteilen(text, pcm, rate)
        if bester is None or mass < bester[2]:
            bester = (pcm, rate, mass)
        if passt_take:
            return pcm, rate, True
    return bester[0], bester[1], False


def tempo_text(tempo: float) -> str:
    """The tempo in its shortest form: 1.15 → „1.15“, 1.0 → „1“."""
    text = repr(float(tempo))
    return text[:-2] if text.endswith(".0") else text


def einstellung(stimme_name: str, tempo: float, encoder: str = ENCODER) -> str:
    return (f"piper|{stimme_name}|tempo {tempo_text(tempo)}|vol {LAUTSTAERKE}|rand {RAND_MS}"
            f"|pause {PAUSE_MS}|{encoder}")


def schluessel(einst: str, text: str) -> str:
    """File name of a clip: SHA-1 of „<setting>|<text>“ (UTF-8)."""
    return hashlib.sha1(f"{einst}|{text}".encode("utf-8")).hexdigest() + ".mp3"


def text_einstellung(einst: str, text: str, fassungen: dict[str, int] | None = None) -> str:
    """The setting in the name of ONE text: the run's, then how the text is spoken where that differs from a
    plain sentence — one word with „,“ first („wort ,“), a list of words word by word („liste 350“) — and its
    take when a committed clip was bad („fassung 2“, tools/vorlesen_fassungen.json). So a clip spoken in a new
    way always gets a new name: the upload never has to overwrite a file, and no device or server keeps the old
    clip under a name that now stands for the new one. „wort ,“ marks every single word, also those that end in
    a mark and are spoken as they are („Hello!“ …)."""
    teile = [einst]
    if einzelwort_grenze(text):
        teile.append(f"wort {SO_GESPROCHEN[text.lower()]}" if text.lower() in SO_GESPROCHEN else "wort ,")
    elif text in IN_TEILEN:
        teile.append(f"teile {TEILE_PAUSE_MS} " + " / ".join(IN_TEILEN[text]))
    elif ist_wortliste(text):
        teile.append(f"liste {LISTEN_PAUSE_MS}")
    fassung = (fassungen or {}).get(text, 1)
    if fassung > 1:
        teile.append(f"fassung {fassung}")
    return "|".join(teile)


def fassungen_lesen(roh: object) -> dict[str, int]:
    """tools/vorlesen_fassungen.json, read strictly: {text: take}, every take a whole number from 2."""
    if not isinstance(roh, dict):
        raise ValueError("vorlesen_fassungen.json: ein Objekt {Text: Fassung} erwartet")
    for text, fassung in roh.items():
        if not text.strip() or not isinstance(fassung, int) or isinstance(fassung, bool) or fassung < 2:
            raise ValueError(f"vorlesen_fassungen.json: „{text}“ braucht eine ganze Zahl ab 2")
    return dict(roh)


def verbraucht_lesen(text: str) -> set[str]:
    """tools/vorlesen_verbraucht.txt, read strictly: one clip name per line; empty lines and „#“ lines are skipped."""
    namen = set()
    for nr, zeile in enumerate(text.splitlines(), 1):
        zeile = zeile.strip()
        if not zeile or zeile.startswith("#"):
            continue
        if not NAME.fullmatch(zeile):
            raise ValueError(f"vorlesen_verbraucht.txt, Zeile {nr}: kein Clip-Name: „{zeile}“")
        namen.add(zeile)
    return namen


def verbraucht_schreiben(namen: set[str]) -> str:
    return ("# Clip names once in app/public/vorlesen/ and removed since: never use one again (tools/vorlesen.py).\n"
            + "".join(f"{name}\n" for name in sorted(namen)))


def texte_lesen(roh: object) -> list[str]:
    """sprechtexte.json, read strictly: a non-empty list of distinct, non-empty strings. Case counts:
    „It“ and „it“ are two texts (a case-blind table would merge them)."""
    if not isinstance(roh, list) or not roh:
        raise ValueError("sprechtexte.json: eine nicht leere Liste erwartet – erst python build.py")
    gesehen: set[str] = set()
    for nr, text in enumerate(roh, 1):
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f"sprechtexte.json, Eintrag {nr}: kein Text")
        if text in gesehen:
            raise ValueError(f"sprechtexte.json: „{text}“ kommt doppelt vor")
        gesehen.add(text)
    return list(roh)


def clips(texte: list[str], einst: str, fassungen: dict[str, int] | None = None) -> dict[str, str]:
    """Text → file name, in the order of the texts."""
    ergebnis = {text: schluessel(text_einstellung(einst, text, fassungen), text) for text in texte}
    if len(set(ergebnis.values())) != len(texte):
        raise ValueError("zwei Texte ergeben denselben Dateinamen")
    return ergebnis


# MPEG audio frame headers (ISO 11172-3 / 13818-3), Layer III only.
_BITRATEN = {  # kbit/s by bitrate index; MPEG-1 and MPEG-2/2.5 differ
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
_RATEN = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def mp3_rahmen(daten: bytes) -> tuple[int, int, int, int]:
    """Walks the frames of an MP3 (Layer III, an ID3v2 tag in front is skipped). Returns (frames, samples per
    frame, sample rate, channels); anything that is not a clean run of frames to the end raises."""
    pos = 0
    if daten[:3] == b"ID3" and len(daten) >= 10:
        pos = 10 + ((daten[6] & 0x7F) << 21 | (daten[7] & 0x7F) << 14 | (daten[8] & 0x7F) << 7 | (daten[9] & 0x7F))
    rahmen = 0
    form = None
    while pos < len(daten):
        if len(daten) - pos < 4 or daten[pos] != 0xFF or daten[pos + 1] & 0xE0 != 0xE0:
            raise ValueError(f"kein MP3-Rahmen bei Byte {pos}")
        version = (daten[pos + 1] >> 3) & 0x3  # 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
        layer = (daten[pos + 1] >> 1) & 0x3
        bit_index = daten[pos + 2] >> 4
        raten_index = (daten[pos + 2] >> 2) & 0x3
        if version == 1 or layer != 1 or bit_index in (0, 15) or raten_index == 3:
            raise ValueError(f"kein MPEG-Layer-III-Rahmen bei Byte {pos}")
        rate = _RATEN[version][raten_index]
        bitrate = _BITRATEN[1 if version == 3 else 2][bit_index] * 1000
        auffuellen = (daten[pos + 2] >> 1) & 0x1
        kanaele = 1 if daten[pos + 3] >> 6 == 3 else 2
        proben = 1152 if version == 3 else 576
        laenge = proben // 8 * bitrate // rate + auffuellen
        if form is None:
            form = (proben, rate, kanaele)
        elif form != (proben, rate, kanaele):
            raise ValueError(f"Rahmen {rahmen + 1}: anderes Format als der erste")
        if pos + laenge > len(daten):
            raise ValueError(f"Rahmen {rahmen + 1} ist abgeschnitten")
        pos += laenge
        rahmen += 1
    if form is None:
        raise ValueError("keine MP3-Rahmen")
    return rahmen, form[0], form[1], form[2]


def mp3_dauer(daten: bytes) -> float:
    """Length of an MP3 in seconds, from its frames."""
    rahmen, proben, rate, _ = mp3_rahmen(daten)
    return rahmen * proben / rate


def ende_vollstaendig(mp3: bytes, pcm_proben: int, pcm_rate: int) -> bool:
    """True when the MP3 is at least as long as the sound it was made from — the end is not lost."""
    return mp3_dauer(mp3) >= pcm_proben / pcm_rate


def _piper_wav():
    """tools/piper_wav.py, loaded by its path (`python -I` does not put the script's folder on sys.path)."""
    spec = importlib.util.spec_from_file_location("piper_wav", Path(__file__).resolve().parent / "piper_wav.py")
    modul = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modul)
    return modul


def hinweis_datei(clip: Path) -> Path:
    """The note next to a clip in the cache that fits after no try: what the hint says about it. Without it a run that
    failed or was stopped after that clip would leave it to the next run, which publishes it without a word."""
    return clip.with_suffix(".hinweis")


def cache_abgleichen(namen: dict[str, str], cache: Path, ablage: Path) -> int:
    """The committed clips are the clips: every one in `ablage` (app/public/vorlesen/) that the cache lacks or
    holds in another version is copied into `cache` — a fresh checkout has no cache (.tmp/ is not in git), an
    older one may hold another rendering under the same name. Without this, a run would speak every committed
    text again and replace its clip with a new rendering under the same name. Returns how many were copied."""
    kopiert = 0
    for name in dict.fromkeys(namen.values()):
        quelle, ziel = ablage / name, cache / name
        if quelle.is_file() and not (ziel.is_file() and ziel.read_bytes() == quelle.read_bytes()):
            hinweis_datei(ziel).unlink(missing_ok=True)  # it spoke of the clip that goes
            shutil.copyfile(quelle, ziel)
            kopiert += 1
    return kopiert


def mp3_kodieren(pcm: bytes, rate: int) -> bytes:
    import lameenc  # only in the Piper venv (.tmp/piper/venv)

    kodierer = lameenc.Encoder()
    kodierer.set_bit_rate(BITRATE_KBPS)
    kodierer.set_in_sample_rate(rate)
    kodierer.set_out_sample_rate(AUS_RATE)
    kodierer.set_channels(1)
    kodierer.set_quality(2)
    return bytes(kodierer.encode(pcm)) + bytes(kodierer.flush())


def main(argv: list[str] | None = None) -> int:
    teiler = argparse.ArgumentParser(description="MP3 für jeden Text der App (Piper + LAME)")
    teiler.add_argument("--stimme", type=Path, default=STIMME)
    teiler.add_argument("--tempo", type=float, default=TEMPO, help="length_scale: über 1 = langsamer")
    teiler.add_argument("--umstellen", action="store_true",
                        help="andere Stimme oder anderes Tempo wirklich übernehmen (sonst nur ein Probelauf in den "
                             "Zwischenspeicher)")
    args = teiler.parse_args(argv)
    # -I ignores PYTHONIOENCODING; the console must not break on „ “.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    for pfad in (args.stimme, Path(str(args.stimme) + ".json")):
        if not pfad.is_file():
            print(f"Piper fehlt: {pfad} – einrichten wie in CLAUDE.md „Piper einrichten“")
            return 1
    try:
        from piper import PiperVoice, SynthesisConfig  # only in the Piper venv
        import lameenc  # noqa: F401
    except ImportError as e:
        print(f"Im Piper-venv fehlt ein Paket ({e.name}) – einrichten wie in CLAUDE.md „Piper einrichten“")
        return 1

    texte = texte_lesen(json.loads(EINGABE.read_text(encoding="utf-8")))
    fassungen = fassungen_lesen(json.loads(FASSUNGEN.read_text(encoding="utf-8"))) if FASSUNGEN.is_file() else {}
    stimme_name = args.stimme.stem
    namen = clips(texte, einstellung(stimme_name, args.tempo), fassungen)
    # A voice or tempo other than the app's changes every name: a trial unless --umstellen says so. Without this, a
    # trial would remove all clips and use up their names.
    probe = (stimme_name, args.tempo) != (STIMME.stem, TEMPO) and not args.umstellen
    if not VERBRAUCHT.is_file():
        print(f"FEHLER – {VERBRAUCHT.name} fehlt: ohne die Liste der verbrauchten Namen spricht nichts – "
              f"aus git holen (git restore tools/{VERBRAUCHT.name})")
        return 1
    verbraucht = verbraucht_lesen(VERBRAUCHT.read_text(encoding="utf-8"))
    wieder = [text for text, name in namen.items() if name in verbraucht]
    if wieder:  # before the cache: a stale cache may still hold the old clip under that name
        print(f"FEHLER – {len(wieder)} Text(e) bekämen einen schon verbrauchten Namen, nichts geschrieben:")
        for text in wieder:
            print(f"  „{text}“ ({namen[text]})")
        print("  Kam der Name erst seit dem letzten Commit auf die Liste (ein Text geändert und zurückgeändert, "
              "noch nichts committet): git restore tools/vorlesen_verbraucht.txt app/public/vorlesen app/src/daten/vorlesen.json "
              "und git clean -f app/public/vorlesen – dann ist alles wie committet. Ist die Entfernung schon "
              "committet (die alte Aufnahme liegt dann noch auf dem Server): dem Text in "
              "tools/vorlesen_fassungen.json eine neue Fassung geben.")
        return 1
    CACHE.mkdir(parents=True, exist_ok=True)
    ABLAGE.mkdir(parents=True, exist_ok=True)
    uebernommen = cache_abgleichen(namen, CACHE, ABLAGE)
    if uebernommen:
        print(f"Zwischenspeicher: {uebernommen} Clip(s) aus app/public/vorlesen/ übernommen")
    neu = [text for text, name in namen.items() if not (CACHE / name).is_file()]
    fehler: list[str] = []

    if neu:
        pw = _piper_wav()
        stimme = PiperVoice.load(args.stimme)
        konfig = SynthesisConfig(length_scale=args.tempo, volume=float(LAUTSTAERKE), normalize_audio=True)
        for nr, text in enumerate(neu, 1):
            ziel = CACHE / namen[text]
            try:
                pcm, rate, passt = sprich_bis_passend(
                    lambda eingabe: pw.sprechen(stimme, konfig, eingabe, PAUSE_MS, RAND_MS), text)
                mp3 = mp3_kodieren(pcm, rate)
                if not ende_vollstaendig(mp3, len(pcm) // 2, rate):
                    raise ValueError("die MP3 ist kürzer als der Ton – das Ende fehlt")
                if passt:
                    hinweis_datei(ziel).unlink(missing_ok=True)
                else:
                    if einzelwort_grenze(text) or phrasen_grenze(text):
                        hinweis = f"„{text}“ {mp3_dauer(mp3):.1f} s"
                    elif ist_wortliste(text):
                        hinweis = f"„{text}“ (ein Wort zu lang)"
                    elif text in IN_TEILEN:
                        hinweis = f"„{text}“ (ein Teil passt nicht)"
                    else:
                        hinweis = f"„{text}“ (Pause {laengste_pause(pcm, rate):.1f} s)"
                    hinweis_datei(ziel).write_text(hinweis, encoding="utf-8")  # before the clip: never one without it
                teil = ziel.with_suffix(".teil")
                teil.write_bytes(mp3)
                teil.replace(ziel)
            except Exception as e:  # every failed text is named; the run goes on and fails at the end
                fehler.append(f"„{text}“: {e}")
            if nr % 250 == 0:
                print(f"  … {nr} von {len(neu)} gesprochen")

    # From the notes, so also the clips of an earlier run that failed, was stopped or was a trial.
    passt_nicht = [hinweis_datei(CACHE / name).read_text(encoding="utf-8") for name in namen.values()
                   if (CACHE / name).is_file() and hinweis_datei(CACHE / name).is_file()]
    if passt_nicht:
        print(f"Hinweis – {len(passt_nicht)} Text(e) passen nach allen Versuchen nicht (es bleibt der beste "
              f"Versuch): {', '.join(passt_nicht)}")
    if fehler:
        print(f"FEHLER – {len(fehler)} Problem(e), nichts geschrieben:")
        for zeile in fehler:
            print(f"  {zeile}")
        return 1
    if probe:
        print(f"Probelauf (Stimme „{stimme_name}“, Tempo {tempo_text(args.tempo)}): {len(neu)} Clip(s) nur in "
              f"{CACHE} – app/public/vorlesen/, vorlesen.json und die Liste bleiben; übernehmen mit --umstellen")
        return 0
    # Next to the page: exactly the clips the texts need. The cache matches the committed clips (cache_abgleichen),
    # so only a clip spoken in this run replaces one there.
    gebraucht = set(namen.values())
    for name in gebraucht:
        ziel = ABLAGE / name
        if not ziel.is_file() or ziel.read_bytes() != (CACHE / name).read_bytes():
            teil = ziel.with_suffix(".teil")  # atomic: a crash never leaves a half-copied clip under its name
            shutil.copyfile(CACHE / name, teil)
            teil.replace(ziel)
    weg = [p for p in ABLAGE.glob("*.mp3") if p.name not in gebraucht]
    if weg:  # the list first: a crash between the two must not lose a name whose clip is gone
        teil = VERBRAUCHT.with_suffix(".teil")
        teil.write_text(verbraucht_schreiben(verbraucht | {p.name for p in weg}), encoding="utf-8", newline="\n")
        teil.replace(VERBRAUCHT)
    for p in weg:
        p.unlink()
    inhalt = {"stimme": f"Piper {stimme_name}", "tempo": args.tempo, "dateien": namen}
    AUSGABE.write_text(json.dumps(inhalt, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8",
                       newline="\n")
    kb = round(sum(p.stat().st_size for p in ABLAGE.glob("*.mp3")) / 1024)
    print(f"Vorlesen: {len(namen)} MP3 ({len(neu)} neu, {len(namen) - len(neu)} aus dem Zwischenspeicher, "
          f"{len(weg)} alte entfernt), Stimme „Piper {stimme_name}“, Tempo {tempo_text(args.tempo)}, "
          f"zusammen {kb} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
