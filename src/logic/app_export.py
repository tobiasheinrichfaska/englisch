"""Exercise data for the web app (app/). Pure — no file I/O.

Every exercise has **levels**. A level is one card generator with its settings; the exercise's own fields
are the defaults of its levels, an exercise without `level` is its own single level, and `level` may name a
shared list in data/app/level.json (plus and minus climb the same ladder).

A level becomes a list of **cards** (one per turn) — or, for a story with choices, scenes of cards joined
by choices (`art: "geschichte"`; the reader picks between different reactions). The app only shows cards
and choices, so a new kind of exercise is a new generator here.

Only exercise content leaves here: footers, subtitles, roles and the printed turn numbers never
reach the app (it is open on the internet; in the app every card is read by one person). Every text read
aloud (`sprechen`, `sprechenVerdeckt`, `wort`) is decided here — the MP3 files (tools/vorlesen.py, from
`sprechtexte`) and the playback in the app use the very same strings.

Card shape: {bild?, zeilen: [{tokens: [{en, de, wort?, verdeckt?}], sprechen?, sprechenVerdeckt?, label?,
gross?, liste?, einesZeigen?, verboten?, knopf?}]}. `verdeckt` "en" hides the English and keeps the German
(say it in English yourself), "beide" hides the German with it (the result of a sum — 12 under „twelve“
would give it away; a tense to be said when the German is off), "de" hides the German. While an English word is hidden, „🔊“ reads `sprechenVerdeckt`
— or nothing until it is uncovered.

Level kinds (`art`, default "lesen"):
- "lesen": a lesson's story (`quelle`) or a story file (`geschichte`, data/app/geschichten/) — every
  line a card, in order; a story with choices becomes scenes. `verdecken` "de" / "en" hides a language.
- "rechnen": `rechenart` plus / minus / mal / geteilt; the tasks from `a`, `b` or `reihen` and the
  filters in `rechenaufgaben`; the app picks `anzahl` shuffled. Under the words stands the sum in figures.
- "vokabeln": the words of vocabulary `sets` (data/vocab/); `richtung` "en-de" hides the German,
  "de-en" the English.
- "verben": irregular verbs, data/app/<datei>.json; `erste` keeps the first n (most important first);
  `modus` "eines" (one form shows), "alle" (all three show), "deutsch" (only the German shows).
- "erklaeren": Tabu (data/app/<datei>.json) in three variants: whole sentences as help
  (`saetze`), helper words (`hilfen`), and some or all helper words red = forbidden (`verboten`); with
  neither (`saetze` 0, `hilfen` false) only the word and its picture show — explained freely.
- "zeitformen": one sentence in past, present and future (decoded); `saetze` [from, to]; `sichtbar`
  names the tense that shows when the others are to be said; `deutsch` false hides the German.
- "wortliste" / "satzliste" / "dialog": a list (`liste`) in data/app/<datei>.json of words
  {en, de, bild}, decoded sentences {text, bild?} or question and answer {frage, antwort, bild?}.
- "gespraech": a guided conversation (choose how to answer, read it aloud, then the other side gets
  options again) from data/app/gespraeche/<id>.json: two roles A and B take turns, every
  step offers 2–3 lines; an option without `ziel` ends the conversation. Exported like a story whose
  scenes have no cards, only the choice, and the role (`rolle`, pictures in `rollen`).
- "schreiben": a story written in turns (each person types a description or lets a character say
  something) — no cards: the characters
  and, by `hilfen`, sentence starters and a word bank (vocabulary `sets`) from data/app/<datei>.json.
  What is typed stays on the device and is never read aloud (MP3 only, and typed text has none).
"""

import re
from collections import Counter

from src.logic.decode import WORD_FIELDS, contains_phrase, english, is_text as _text, parse_decoded, unknown_fields

ID_ZEICHEN = set("abcdefghijklmnopqrstuvwxyz0123456789-")
ARTEN = ("lesen", "rechnen", "vokabeln", "verben", "erklaeren", "zeitformen", "wortliste", "satzliste", "dialog",
         "schreiben", "gespraech", "preise", "dreistufen")
VERB = {"lesen": "liest", "rechnen": "rechnet", "vokabeln": "übt", "verben": "übt", "erklaeren": "erklärt",
        "zeitformen": "liest", "wortliste": "übt", "satzliste": "liest", "dialog": "spricht", "schreiben": "schreibt",
        "gespraech": "spricht", "preise": "legt", "dreistufen": "übt"}
# Kinds whose content lies in data/app/<datei>.json, and the key of its list there.
INHALT_LISTE = {"verben": "verben", "erklaeren": "karten", "zeitformen": "saetze"}
LISTEN_ARTEN = ("wortliste", "satzliste", "dialog")
# Kinds whose cards come shuffled unless the level says `mischen: false` (stories and tenses keep their order).
GEMISCHT = {"rechnen", "vokabeln", "verben", "erklaeren", "wortliste", "satzliste", "dialog"}
ZEITFORMEN = (("past", "{Past} · Vergangenheit"), ("present", "{Present} · Gegenwart"), ("future", "{Future} · Zukunft"))
VERB_SPALTEN = ("Infinitive", "Simple Past", "Past Participle")
RICHTUNGEN = ("en-de", "de-en")
VERBEN_MODI = ("eines", "alle", "deutsch")
SICHTBAR = ("alle", "past", "present", "future", "wechselnd")
VERDECKEN = ("en", "de")
SCHREIB_HILFEN = ("anfaenge", "woerter", "keine")  # sentence starters + words, words only, none
SCHREIB_ARTEN = ("beschreibung", "rede")  # a description, or a character says something
# Every field that is read, per object; any other one is a typing error. A level may carry a setting of another
# kind (it is not read), so its fields are those of all kinds together.
MENU_FELDER = ("titel", "bereiche")
BEREICH_FELDER = ("id", "name", "uebungen")
STUFE_FELDER = ("name", "art", "anzahl", "mischen",
                "quelle", "geschichte", "verdecken",  # lesen (verdecken: satzliste and dialog too)
                "rechenart", "a", "b", "reihen", "schritt", "min", "max", "uebergang", "auswahl",  # rechnen
                "sets", "richtung",  # vokabeln (sets: schreiben and dreistufen, richtung: wortliste)
                "datei", "liste",  # every kind with a file in data/app/
                "erste", "modus",  # verben (modus: preise too)
                "saetze", "hilfen", "verboten",  # erklaeren (saetze: zeitformen, hilfen: schreiben)
                "sichtbar", "deutsch",  # zeitformen
                "gespraech",  # gespraech
                "von", "bis", "muenzen")  # preise (and schritt)
UEBUNG_FELDER = ("id", "level", *STUFE_FELDER)
SET_FELDER = ("id", "source", "label", "color", "items")
EINTRAG_FELDER = {"verben": ("de", "formen", "sprechen"), "erklaeren": ("wort", "de", "bild", "saetze", "hilfen"),
                  "zeitformen": ("past", "present", "future", "bild"), "wortliste": ("en", "de", "bild"),
                  "satzliste": ("text", "bild"), "dialog": ("frage", "antwort", "bild")}
HILFE_FELDER = ("en", "de")
GESCHICHTE_FELDER = ("titel", "start", "szenen")
SZENE_FELDER = ("id", "zeilen", "wahl", "weiter")
ZEILE_FELDER = ("text", "bild")
WAHL_FELDER = ("frage", "optionen")
WAHL_OPTION_FELDER = ("text", "ziel")  # a story's option shows no picture
GESPRAECH_FELDER = ("titel", "rollen", "start", "schritte")
SCHRITT_FELDER = ("id", "rolle", "optionen")
SCHRITT_OPTION_FELDER = ("text", "ziel", "bild")
SCHREIBEN_FELDER = ("figuren", "anfaenge")
FIGUR_FELDER = ("name", "bild")
MAX_FIGUREN = 12
ROLLEN = ("A", "B")
MAX_NAME = 20
MAX_HILFEN = 12
MAX_SAETZE = 6
MAX_LEVEL = 16
MAX_OPTIONEN = 3
MAX_ZAHL = 1000  # zahlwort reaches one thousand
UEBERGANG_SCHRITTE = (1, 10, 100)  # rechenaufgaben counts the crossing one place up from `schritt`
LEVEL_DATEI = "level"  # data/app/level.json: shared level lists

# Rechenart → English word, the sign under it, and the task (left, right, result) from a and b.
# Minus and geteilt run plus and mal backwards, so no result is negative or a fraction.
RECHENARTEN = {
    "plus": ("plus", "+", lambda a, b: (a, b, a + b)),
    "minus": ("minus", "−", lambda a, b: (a + b, b, a)),
    "mal": ("times", "·", lambda a, b: (a, b, a * b)),
    "geteilt": ("divided by", ":", lambda a, b: (a * b, b, a)),
}

ANFUEHRUNG = re.compile(r"[“”„\"«»]")
RAND = re.compile(r"^[\W_]+|[\W_]+$")
EINER = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
         "fifteen sixteen seventeen eighteen nineteen").split()
ZEHNER = ("", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")


def satz_text(tokens: list[dict]) -> str:
    """The sentence to read aloud: the English words without quote marks and lone dashes."""
    teile = [ANFUEHRUNG.sub("", t["en"]).strip() for t in tokens]
    return " ".join(t for t in teile if t and t != "–")


def sprech_text(tokens: list[dict]) -> str:
    """What the voice gets for a sentence: `satz_text` with „,“ for „:“ — the card keeps its colon. The voice
    gives a colon before speech no pause and often an extra sound. Only a colon that ends a word — „at 4:30“
    keeps its colon, and the guard test catches it."""
    return re.sub(r":(?= |$)", ",", satz_text(tokens))


def wort_text(en: str) -> str | None:
    """One word without the punctuation around it (“Look, → Look); None for a dash or a lone sign."""
    return RAND.sub("", en) or None


def _bis_99(n: int) -> str:
    if n < 20:
        return EINER[n]
    return ZEHNER[n // 10] if n % 10 == 0 else f"{ZEHNER[n // 10]}-{EINER[n % 10]}"


def zahlwort(n: int) -> str:
    """0–1000 in English words, British style: 21 = twenty-one, 100 = one hundred, 340 = three hundred and
    forty, 1000 = one thousand. The MP3 names depend on these words."""
    if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n <= MAX_ZAHL:
        raise ValueError(f"number outside 0–{MAX_ZAHL}: {n!r}")
    if n == 1000:
        return "one thousand"
    if n >= 100:
        hunderter, rest = divmod(n, 100)
        return f"{EINER[hunderter]} hundred" + (f" and {_bis_99(rest)}" if rest else "")
    return _bis_99(n)


# Words the voice says wrong when tapped ALONE: „lives“ alone sounds like the plural of „life“, „live“ like
# „live music“. The tap plays a respelling instead (`wort` is only the key of the clip; the sentence keeps `en`).
# In a sentence the voice decides by the words around it: „It lives on a farm.“ lˈɪvz, but „Lions and monkeys
# live there.“ lˈaɪv, but „… live in it.“ lˈɪv. The phonemizer of en_GB-cori-high gives: lives → lˈaɪvz,
# livs → lˈɪvz, live → lˈaɪv, liv → lˈɪv. Alone „use“ is the noun jˈuːs and „close“ the adjective klˈəʊs; the verbs
# (glossed „benutzen“, „schließen“) are yooz → jˈuːz and cloze → klˈəʊz. Every sentence with live/lives is pinned in
# test_every_sentence_with_live_or_lives_was_checked_with_the_voice — check a new one, and all of them
# again if the voice changes.
ALLEIN_GESPROCHEN = {"lives": "livs", "live": "liv", "use": "yooz", "close": "cloze"}


def _token(en: str, de: str, verdeckt: str | None = None) -> dict:
    token = {"en": en, "de": de}
    wort = wort_text(en)
    if wort:
        token["wort"] = ALLEIN_GESPROCHEN.get(wort.lower(), wort)
    if verdeckt:
        token["verdeckt"] = verdeckt
    return token


def _tokens(text: str) -> list[dict]:
    return [_token(t.en, t.de) for t in parse_decoded(text)]


def _verdeckt(tokens: list[dict], verdecken: str | None) -> list[dict]:
    """Every word hidden in one language; a lone sign (a dash) stays, there is nothing to say."""
    if not verdecken:
        return tokens
    return [dict(t, verdeckt=verdecken) if t.get("wort") else t for t in tokens]


def satzzeile(text: str, verdecken: str | None = None, label: str | None = None) -> dict:
    """A decoded sentence as one row; hidden English leaves nothing to read until it is uncovered."""
    tokens = _tokens(text)
    zeile = {"tokens": _verdeckt(tokens, verdecken), "sprechen": sprech_text(tokens)}
    if label:
        # English parts of a label stand in braces, as in level names: the app puts lang="en" on them.
        zeile["label"], teile = name_teile(label)
        if teile:
            zeile["labelTeile"] = teile
    return zeile


def satzkarte(text: str, bild: str | None = None, verdecken: str | None = None) -> dict:
    karte = {"zeilen": [satzzeile(text, verdecken)]}
    if bild:
        karte["bild"] = bild
    return karte


def _lese_karten(story: dict, verdecken: str | None = None) -> list[dict]:
    return [satzkarte(line["text"], line.get("bild"), verdecken) for line in story["lines"]]


def geschichte_daten(story: dict, verdecken: str | None = None) -> dict:
    """A story file: one scene without a choice is a plain list of cards; otherwise scenes whose last
    card is followed by a choice (`wahl`: the question and two or three reactions, each leading to a
    scene) or by the next scene (`weiter`) — or nothing, an ending."""
    titel = _tokens(story["titel"])
    szenen = story["szenen"]

    def karten(szene: dict) -> list[dict]:
        return [satzkarte(z["text"], z.get("bild"), verdecken) for z in szene["zeilen"]]

    if len(szenen) == 1 and "wahl" not in szenen[0] and "weiter" not in szenen[0]:
        return {"art": "karten", "titel": titel, "karten": karten(szenen[0])}
    aus = []
    for szene in szenen:
        eintrag = {"id": szene["id"], "karten": karten(szene)}
        if "wahl" in szene:
            wahl = szene["wahl"]
            eintrag["wahl"] = {"frage": satzzeile(wahl["frage"]),
                               "optionen": [{"zeile": satzzeile(o["text"]), "ziel": o["ziel"]} for o in wahl["optionen"]]}
        if "weiter" in szene:
            eintrag["weiter"] = szene["weiter"]
        aus.append(eintrag)
    return {"art": "geschichte", "titel": titel, "start": story["start"], "szenen": aus}


MAX_BILDER = 4
RICHTUNGSBILDER = ("⬅️", "➡️")  # left and right always stay: in a directions dialogue they are the point
NEIN = "❌"
VERNEINUNG = ("no", "not", "nothing")
# words that carry a picture but affirm nothing: an answer „No, sorry.“ or „No, thank you.“ is still a refusal
KEINE_BEJAHUNG = ("sorry", "please", "thank", "thanks", "oh", "ha", "hmm", "wow", "psst", "yuck", "yum", "yummy",
                  "ok", "okay", "hello", "hi", "bye", "goodbye")


def _antwort_nein(woerter: list[tuple[str, str]], bilder: dict, wegfallen: set[int]) -> None:
    """The ❌ rule for a refusing answer. A short answer („No,“ „No!“ „Sorry, no.“ „Nothing.“ „I do not.“, the
    negation ending its clause) followed by an affirmed statement („No, it is small.“ „No, I do not. I like
    cats.“) must not put ❌ in front of the picture of what is affirmed: that reads „no cat“ while the text says
    „cat“. So the negation words from the short answer up to the first affirmed word lose their ❌ and only the
    affirmed pictures stay. An affirmed word is a picture word in a statement (not a question) without a
    negation of its own; „No, thank you.“, „No, it is not. Can I have your rubber?“ and „I have no money“ keep
    their ❌ (a „no“ inside a sentence, e.g. „no cheese“, is not a short answer)."""
    n = len(woerter)
    satz = []
    nummer = 0
    for wort, zeichen in woerter:
        satz.append(nummer)
        if zeichen in (".", "!", "?"):
            nummer += 1
    frage = {satz[i] for i, (_, z) in enumerate(woerter) if z == "?"}

    def antwort(i: int) -> bool:
        wort, zeichen = woerter[i]
        if wort not in VERNEINUNG or not zeichen or (i and woerter[i - 1][0] == "oh"):
            return False
        if wort == "not" and zeichen == ",":
            return False
        return not (wort == "no" and i + 1 < n and woerter[i + 1][0] in ("thank", "thanks", "problem"))

    for i in range(n):
        if not antwort(i):
            continue
        for j in range(i + 1, n):
            wort = woerter[j][0]
            if satz[j] in frage or wort not in bilder or wort in VERNEINUNG or wort in KEINE_BEJAHUNG:
                continue
            if any(woerter[k][0] in VERNEINUNG for k in range(n) if satz[k] == satz[j] and k != i):
                continue
            # the refusing word itself always loses its ❌; a later negation only when its own sentence names no
            # picture ("I do not."), else "No! I do not run. I swim!" would lose the ❌ of "not run"
            wegfallen.update(k for k in range(i, j) if woerter[k][0] in VERNEINUNG and (k == i or not any(
                woerter[m][0] in bilder and woerter[m][0] not in VERNEINUNG and woerter[m][0] not in KEINE_BEJAHUNG
                for m in range(n) if satz[m] == satz[k])))
            break


def antwort_bild(option: dict, bilder: dict | None) -> str:
    """The picture of a conversation option: its own `bild`, else the first (up to four, no repeats) pictures of the
    English words that data/app/bilder.json knows, in the order they are said; over the limit the last ones go
    first, but never a left or right arrow, and a cut never leaves a ❌ at the end without its object. A key of two
    or three words („see you“, „no problem“) wins over its single words. A refusing short answer in front of an
    affirmed statement loses its ❌ (see _antwort_nein). Empty when nothing is known."""
    if _text(option.get("bild")):
        return option["bild"]
    if not bilder:
        return ""
    woerter: list[tuple[str, str]] = []
    for t in parse_decoded(option["text"]):
        teile = re.findall(r"[a-z']+", t.en.lower())
        zeichen = re.search(r"([,.!?;:])[”\"')]*$", t.en)
        for k, w in enumerate(teile):
            woerter.append((w, zeichen.group(1) if zeichen and k == len(teile) - 1 else ""))
    wegfallen: set[int] = set()
    _antwort_nein(woerter, bilder, wegfallen)
    gefunden: list[str] = []
    i = 0
    while i < len(woerter):
        for laenge in (3, 2, 1):
            teil = [w for w, _ in woerter[i:i + laenge]]
            bild = bilder.get(" ".join(teil))
            if bild and len(teil) == laenge:
                if bild not in gefunden and not (laenge == 1 and i in wegfallen):
                    gefunden.append(bild)
                i += laenge
                break
        else:
            i += 1
    gekappt = len(gefunden) > MAX_BILDER
    while len(gefunden) > MAX_BILDER:
        gefunden.pop(next(k for k in range(len(gefunden) - 1, -1, -1) if gefunden[k] not in RICHTUNGSBILDER))
    while gekappt and len(gefunden) > 1 and gefunden[-1] == NEIN:
        gefunden.pop()  # the cut took its object: no orphan cross at the end
    return " ".join(gefunden)


def gespraech_daten(gespraech: dict, bilder: dict | None = None) -> dict:
    """A conversation as a story of steps without cards: each step a choice of 2–3 lines for its role; an
    option without `ziel` ends the conversation with that line. Each option carries its `bild` (see antwort_bild)
    so a child who reads slowly can tell the sentences apart by their pictures."""
    szenen = []
    for schritt in gespraech["schritte"]:
        optionen = []
        for o in schritt["optionen"]:
            eintrag = {"zeile": satzzeile(o["text"])}
            if "ziel" in o:
                eintrag["ziel"] = o["ziel"]
            if bild := antwort_bild(o, bilder):
                eintrag["bild"] = bild
            optionen.append(eintrag)
        szenen.append({"id": schritt["id"], "rolle": schritt["rolle"], "karten": [], "wahl": {"optionen": optionen}})
    return {"art": "geschichte", "titel": _tokens(gespraech["titel"]), "rollen": dict(gespraech["rollen"]),
            "start": gespraech["start"], "szenen": szenen}


def rechenkarte(rechenart: str, a: int, b: int) -> dict:
    """„Three times four is ?“ over „3 · 4 = ?“; the answer (the last word, with its number) is uncovered by a tap."""
    wort, zeichen, aufgabe = RECHENARTEN[rechenart]
    links, rechts, ergebnis = aufgabe(a, b)
    erstes = zahlwort(links)
    tokens = [
        _token(erstes[0].upper() + erstes[1:], str(links)),
        _token(wort, zeichen),
        _token(zahlwort(rechts), str(rechts)),
        _token("is", "="),
        _token(zahlwort(ergebnis), str(ergebnis), verdeckt="beide"),
    ]
    return {"zeilen": [{"tokens": tokens, "sprechen": sprech_text(tokens), "sprechenVerdeckt": sprech_text(tokens[:4])}]}


def rechenaufgaben(stufe: dict) -> list[tuple[int, int]]:
    """The pairs (a, b) of a level, as plus or mal before minus and geteilt run them backwards: a from its
    range [from, to], b from its range or the times-table rows `reihen`, both multiples of `schritt`; the
    plus/mal result between `min` and `max` (at most 1000, the number words end there); `uebergang`
    true / false keeps only tasks whose last digits at the scale of `schritt` cross the next ten / do not
    (schritt 1: the ones cross ten; schritt 10: the tens cross the hundred); `auswahl` keeps that many, evenly spread
    — the same every build, the MP3 list depends on it. The real levels set `auswahl` only where they have more
    than 100 tasks; a smaller level takes them all, so none can go missing (tested)."""
    mal = stufe["rechenart"] in ("mal", "geteilt")
    a_von, a_bis = stufe["a"]
    bs = stufe["reihen"] if "reihen" in stufe else range(stufe["b"][0], stufe["b"][1] + 1)
    schritt = stufe.get("schritt", 1)
    paare = []
    for a in range(a_von, a_bis + 1):
        for b in bs:
            if a % schritt or b % schritt:
                continue
            ergebnis = a * b if mal else a + b
            if not stufe.get("min", 0) <= ergebnis <= min(stufe.get("max", MAX_ZAHL), MAX_ZAHL):
                continue
            if "uebergang" in stufe and (a // schritt % 10 + b // schritt % 10 >= 10) != stufe["uebergang"]:
                continue
            paare.append((a, b))
    auswahl = stufe.get("auswahl")
    if auswahl and len(paare) > auswahl:
        paare = gleichmaessig(paare, auswahl, mal)
    return paare


def gleichmaessig(paare: list[tuple[int, int]], auswahl: int, mal: bool = False) -> list[tuple[int, int]]:
    """`auswahl` of the pairs, so that every value of a, of b and of the result (a + b, or a · b for `mal`) comes
    about equally often. Each step takes the pair that brings the most values of a and b not used yet, then the
    one whose a, b and result have been used least so far; a tie goes to the pair nearest after the evenly spread
    position i·n/auswahl. Without the result the big sums of a triangle (7 + 9 … 9 + 9) were never chosen.
    Deterministic; the pairs keep their order."""
    n = len(paare)
    benutzt: Counter = Counter()

    def werte(paar: tuple[int, int]) -> tuple[tuple[str, int], ...]:
        a, b = paar
        return ("a", a), ("b", b), ("=", a * b if mal else a + b)

    frei = set(range(n))
    for i in range(auswahl):
        start = i * n // auswahl

        def rang(j: int) -> tuple[int, int, int, int]:
            na, nb, nr = (benutzt[w] for w in werte(paare[j]))
            return -((na == 0) + (nb == 0)), na + nb + nr, max(na, nb, nr), (j - start) % n

        k = min(frei, key=rang)
        frei.remove(k)
        benutzt.update(werte(paare[k]))
    return [p for j, p in enumerate(paare) if j not in frei]


def vokabelkarte(item: dict, richtung: str = "en-de") -> dict:
    """The word big with its picture; en-de: the German under it is uncovered by a tap — de-en: the
    German shows and the English is said first, then uncovered (and only then heard)."""
    token = _token(item["en"], item["de"], verdeckt="de" if richtung == "en-de" else "en")
    return {"bild": item.get("emoji") or item["bild"],
            "zeilen": [{"tokens": [token], "sprechen": token["wort"], "gross": True}]}


def verbkarte(verb: dict, modus: str = "eines") -> dict:
    """go · went · gone under their column names. „eines“: the app shows one at random, the three
    („Dreiklang“) can be heard at any time; „alle“: all three show; „deutsch“: only the German meaning
    shows, the three are said first and heard once uncovered. „was / were“ is read „was, were“; an entry
    may say how its forms sound (`sprechen`): read – read – read is spoken „read, red, red“."""
    gesprochen = verb.get("sprechen") or [form.replace(" / ", ", ") for form in verb["formen"]]
    verdeckt = "en" if modus == "deutsch" else None
    tokens = [{"en": form, "de": spalte, "wort": wort, **({"verdeckt": verdeckt} if verdeckt else {})}
              for form, spalte, wort in zip(verb["formen"], VERB_SPALTEN, gesprochen)]
    dreiklang = ", ".join(gesprochen)
    zeile = {"label": verb["de"], "tokens": tokens, "sprechen": dreiklang, "knopf": "Alle drei anhören"}
    if modus == "eines":
        zeile |= {"einesZeigen": True, "sprechenVerdeckt": dreiklang}
    return {"zeilen": [zeile]}


def verboten_anzahl(verboten, hilfen: int) -> int:
    """How many helper words are red: a number, „haelfte“ (rounded up) or „alle“."""
    if verboten == "alle":
        return hilfen
    if verboten == "haelfte":
        return (hilfen + 1) // 2
    return min(verboten or 0, hilfen)


def erklaerkarte(karte: dict, saetze: int = 0, hilfen: bool = True, verboten=0) -> dict:
    """The word to explain, big — then whole sentences that explain it (`saetze`), and the helper words,
    each on its own chip; the first ones (the most telling) red and forbidden when `verboten` says so."""
    ziel = _token(karte["wort"], karte["de"])
    # `name` is the row's name for a screen reader: the word, then the sentences numbered among themselves
    # (the visible heading „So kannst du es erklären“ stands above them all, in the first).
    zeilen = [{"tokens": [ziel], "sprechen": ziel["wort"], "gross": True, "name": "Das Wort"}]
    for i, satz in enumerate(karte.get("saetze", [])[:saetze]):
        zeile = satzzeile(satz, label="So kannst du es erklären" if i == 0 else None)
        zeilen.append(zeile | {"name": f"Satz {i + 1}"})
    if hilfen:
        alle = [_token(h["en"], h["de"]) for h in karte["hilfen"]]
        rot = verboten_anzahl(verboten, len(alle))
        if rot:
            zeilen.append({"label": "Verboten – diese Wörter nicht sagen!", "liste": True, "verboten": True,
                           "tokens": alle[:rot]})
        if rot < len(alle):
            zeilen.append({"label": "Hilfswörter", "liste": True, "tokens": alle[rot:]})
    return {"bild": karte["bild"], "zeilen": zeilen}


def zeitformenkarte(satz: dict, sichtbar: str = "alle", deutsch: bool = True, nr: int = 0) -> dict:
    """One sentence three times: past, present, future — each row decoded and read on its own. With
    `sichtbar` one tense shows and the English of the others is hidden (said first, then uncovered);
    „wechselnd“ shows past, present, future in turn from card to card. `deutsch` false hides the German —
    of the given row (`de`, a tap shows it) and of the rows to be said (`beide`: „?“ and nothing under it, the
    English sentence of the given row is the prompt)."""
    gezeigt = ZEITFORMEN[nr % 3][0] if sichtbar == "wechselnd" else sichtbar
    zeilen = []
    for key, label in ZEITFORMEN:
        verdecken = ("en" if deutsch else "beide") if gezeigt != "alle" and key != gezeigt else (None if deutsch else "de")
        zeilen.append(satzzeile(satz[key], verdecken, label))
    return {"bild": satz["bild"], "zeilen": zeilen} if satz.get("bild") else {"zeilen": zeilen}


def dialogkarte(item: dict, antwort_verdeckt: bool = False) -> dict:
    """A question and its answer, each decoded on its own row; the answer may be said first."""
    karte = {"zeilen": [satzzeile(item["frage"], label="Frage"),
                        satzzeile(item["antwort"], "en" if antwort_verdeckt else None, label="Antwort")]}
    if item.get("bild"):
        karte["bild"] = item["bild"]
    return karte


# --- validation ---

def _wort(x) -> bool:
    """A word the app says on its own: text with a letter or digit (`wort_text` of „…“ or „–“ is None,
    and the card that reads it would have nothing to say)."""
    return _text(x) and wort_text(x) is not None


def _ganz(x, von: int, bis: int) -> bool:
    return isinstance(x, int) and not isinstance(x, bool) and von <= x <= bis


def _paar(x, von: int, bis: int) -> bool:
    return isinstance(x, list) and len(x) == 2 and all(_ganz(n, von, bis) for n in x) and x[0] <= x[1]


def _dekodiert(text, wo: str) -> list[str]:
    if not _text(text):
        return [f"{wo}: needs a decoded text"]
    try:
        parse_decoded(text)
    except ValueError as exc:
        return [f"{wo}: {exc}"]
    return []


def _validate_inhalt(art: str, wo_liste: str, eintraege: list) -> list[str]:
    """Each entry of a data/app file, with its place in the list."""
    errors = []
    gesehen_wort: dict[str, int] = {}
    gesehen_paar: dict[tuple[str, str], int] = {}
    for i, e in enumerate(eintraege, 1):
        wo = f"{wo_liste}, entry {i}"
        if art == "erklaeren" and isinstance(e, dict) and all(_text(e.get(k)) for k in ("wort", "de", "bild")):
            # Two cards of one Tabu menu must not be the same card: same word, or same German word and picture.
            wort, paar = e["wort"].strip().lower(), (e["de"].strip().lower(), e["bild"].strip())
            if wort in gesehen_wort:
                errors.append(f"{wo}: duplicate 'wort' '{e['wort']}' (see entry {gesehen_wort[wort]})")
            elif paar in gesehen_paar:
                errors.append(f"{wo}: same 'de' and 'bild' as entry {gesehen_paar[paar]} ('{e['de']}' {e['bild']}) "
                              f"- remove one or give it its own picture")
            gesehen_wort.setdefault(wort, i)
            gesehen_paar.setdefault(paar, i)
        if isinstance(e, dict):
            errors += unknown_fields(e, EINTRAG_FELDER[art], wo)
        if not isinstance(e, dict):
            errors.append(f"{wo}: not an object")
        elif art == "verben":
            formen = e.get("formen")
            sprechen = e.get("sprechen")
            if not _text(e.get("de")) or not isinstance(formen, list) or len(formen) != 3 \
                    or not all(_text(f) for f in formen):
                errors.append(f"{wo}: needs 'de' and three 'formen'")
            elif sprechen is not None and (not isinstance(sprechen, list) or len(sprechen) != 3
                                           or not all(_text(x) for x in sprechen)):
                errors.append(f"{wo}: 'sprechen' gives three texts to read")
        elif art == "erklaeren":
            errors += _validate_erklaerkarte(e, wo)
        elif art == "zeitformen":
            for key, _ in ZEITFORMEN:
                errors += _dekodiert(e.get(key), f"{wo} '{key}'")
        elif art == "wortliste":
            if not all(_text(e.get(k)) for k in ("en", "de", "bild")):
                errors.append(f"{wo}: needs 'en', 'de' and 'bild'")
            elif not _wort(e["en"]):
                errors.append(f"{wo}: 'en' needs a letter")
        elif art == "satzliste":
            errors += _dekodiert(e.get("text"), f"{wo} 'text'")
        elif art == "dialog":
            errors += _dekodiert(e.get("frage"), f"{wo} 'frage'") + _dekodiert(e.get("antwort"), f"{wo} 'antwort'")
    return errors


def _validate_erklaerkarte(e: dict, wo: str) -> list[str]:
    hilfen = e.get("hilfen")
    if not all(_text(e.get(k)) for k in ("wort", "de", "bild")):
        return [f"{wo}: needs 'wort', 'de' and 'bild'"]
    if not _wort(e["wort"]):
        return [f"{wo}: 'wort' needs a letter"]
    if not isinstance(hilfen, list) or not 1 <= len(hilfen) <= MAX_HILFEN \
            or not all(isinstance(h, dict) and _text(h.get("en")) and _text(h.get("de")) for h in hilfen):
        return [f"{wo}: needs 1–{MAX_HILFEN} 'hilfen' with 'en' and 'de'"]
    if any(h["en"].strip().lower() == e["wort"].strip().lower() for h in hilfen):
        return [f"{wo}: a helper word is the word itself ('{e['wort']}')"]
    errors = [f for j, h in enumerate(hilfen, 1) for f in unknown_fields(h, HILFE_FELDER, f"{wo}, helper word {j}")]
    saetze = e.get("saetze", [])
    if not isinstance(saetze, list) or len(saetze) > MAX_SAETZE:
        return errors + [f"{wo}: 'saetze' lists up to {MAX_SAETZE} decoded sentences"]
    for j, satz in enumerate(saetze, 1):
        fehler = _dekodiert(satz, f"{wo}, sentence {j}")
        if not fehler and contains_phrase(english(parse_decoded(satz)), e["wort"]):
            fehler = [f"{wo}, sentence {j}: names the word itself ('{e['wort']}')"]
        errors += fehler
    return errors


def _validate_geschichte(story, wo: str) -> list[str]:
    """A story file: decoded title and lines, scenes with simple unique ids, a choice of 2–3 reactions or
    the next scene; every reference exists, every scene can be reached from `start`, and no way runs in
    a circle (a story always ends)."""
    if not isinstance(story, dict):
        return [f"{wo}: not an object"]
    errors = unknown_fields(story, GESCHICHTE_FELDER, wo) + _dekodiert(story.get("titel"), f"{wo}, title")
    szenen = story.get("szenen")
    if not isinstance(szenen, list) or not szenen:
        return errors + [f"{wo}: needs a list 'szenen'"]
    ids: dict[str, dict] = {}
    for i, szene in enumerate(szenen, 1):
        sid = szene.get("id") if isinstance(szene, dict) else None
        if not isinstance(sid, str) or not sid or not set(sid) <= ID_ZEICHEN:
            errors.append(f"{wo}, scene {i}: 'id' is lowercase a–z, 0–9 or -")
            continue
        if sid in ids:
            errors.append(f"{wo}: scene id '{sid}' is used twice")
            continue
        ids[sid] = szene
        swo = f"{wo}, scene '{sid}'"
        errors += unknown_fields(szene, SZENE_FELDER, swo)
        zeilen = szene.get("zeilen")
        if not isinstance(zeilen, list) or not zeilen:
            errors.append(f"{swo}: needs 'zeilen'")
        else:
            for j, zeile in enumerate(zeilen, 1):
                if not isinstance(zeile, dict):
                    errors.append(f"{swo}, line {j}: not an object")
                    continue
                errors += unknown_fields(zeile, ZEILE_FELDER, f"{swo}, line {j}")
                errors += _dekodiert(zeile.get("text"), f"{swo}, line {j}")
                if "bild" in zeile and not _text(zeile["bild"]):
                    errors.append(f"{swo}, line {j}: 'bild' is one picture (emoji)")
        if "wahl" in szene and "weiter" in szene:
            errors.append(f"{swo}: either 'wahl' or 'weiter', not both")
        if "wahl" in szene:
            wahl = szene["wahl"]
            optionen = wahl.get("optionen") if isinstance(wahl, dict) else None
            if not isinstance(optionen, list) or not 2 <= len(optionen) <= MAX_OPTIONEN:
                errors.append(f"{swo}: 'wahl' needs 'frage' and 2–{MAX_OPTIONEN} 'optionen'")
                continue
            errors += unknown_fields(wahl, WAHL_FELDER, f"{swo}, 'wahl'")
            errors += _dekodiert(wahl.get("frage"), f"{swo}, question")
            for k, option in enumerate(optionen, 1):
                if not isinstance(option, dict) or not _text(option.get("ziel")):
                    errors.append(f"{swo}, option {k}: needs 'text' and 'ziel'")
                    continue
                errors += unknown_fields(option, WAHL_OPTION_FELDER, f"{swo}, option {k}")
                errors += _dekodiert(option.get("text"), f"{swo}, option {k}")
        if "weiter" in szene and not _text(szene["weiter"]):
            errors.append(f"{swo}: 'weiter' names a scene")
    if errors:
        return errors
    folgen = {sid: ([o["ziel"] for o in s["wahl"]["optionen"]] if "wahl" in s else
                    [s["weiter"]] if "weiter" in s else []) for sid, s in ids.items()}
    for sid, ziele in folgen.items():
        errors += [f"{wo}, scene '{sid}': unknown scene '{z}'" for z in ziele if z not in ids]
    if story.get("start") not in ids:
        errors.append(f"{wo}: 'start' names a scene")
    if errors:
        return errors
    erreicht: set[str] = set()

    def gehe(sid: str, weg: tuple[str, ...]) -> None:
        if sid in weg:
            errors.append(f"{wo}: the way {' → '.join([*weg, sid])} runs in a circle")
            return
        erreicht.add(sid)
        for ziel in folgen[sid]:
            gehe(ziel, (*weg, sid))

    gehe(story["start"], ())
    errors += [f"{wo}: scene '{sid}' cannot be reached from the start" for sid in ids if sid not in erreicht]
    if errors:
        return errors
    return _validate_enden(folgen, wo)


def geschichte_enden(folgen: dict[str, list[str]], sid: str) -> set[str]:
    """The endings (scenes without a next one) a way from scene `sid` can reach."""
    ziele = folgen[sid]
    return {sid} if not ziele else set().union(*(geschichte_enden(folgen, z) for z in ziele))


def _validate_enden(folgen: dict[str, list[str]], wo: str) -> list[str]:
    """Every decision changes the end (every interaction is at least a two-way switch):
    the endings reachable from the options of one choice never overlap — ways may not run together again
    into the same ending. With two options per choice a way with n choices ends in one of 2^n endings."""
    errors = []
    for sid, ziele in folgen.items():
        if len(ziele) < 2:
            continue
        enden = [geschichte_enden(folgen, z) for z in ziele]
        for i in range(len(enden)):
            for j in range(i + 1, len(enden)):
                gleich = sorted(enden[i] & enden[j])
                if gleich:
                    errors.append(f"{wo}, scene '{sid}': options {i + 1} and {j + 1} both lead to the ending "
                                  f"'{gleich[0]}' — every decision must change the end")
    return errors


def _validate_gespraech(g, wo: str, bilder: dict | None = None) -> list[str]:
    """A conversation file: decoded title and lines, roles A and B with a picture, steps with simple unique ids
    and 2–3 options; the roles take turns along every way (A starts), every target exists, every step is
    reached, no way runs in a circle and every way ends (an option without `ziel`)."""
    if not isinstance(g, dict):
        return [f"{wo}: not an object"]
    errors = unknown_fields(g, GESPRAECH_FELDER, wo) + _dekodiert(g.get("titel"), f"{wo}, title")
    rollen = g.get("rollen")
    if not isinstance(rollen, dict) or set(rollen) != set(ROLLEN) or not all(_text(v) for v in rollen.values()):
        errors.append(f"{wo}: 'rollen' gives A and B a picture")
    schritte = g.get("schritte")
    if not isinstance(schritte, list) or not schritte:
        return errors + [f"{wo}: needs a list 'schritte'"]
    ids: dict[str, dict] = {}
    for i, schritt in enumerate(schritte, 1):
        sid = schritt.get("id") if isinstance(schritt, dict) else None
        if not isinstance(sid, str) or not sid or not set(sid) <= ID_ZEICHEN:
            errors.append(f"{wo}, step {i}: 'id' is lowercase a–z, 0–9 or -")
            continue
        if sid in ids:
            errors.append(f"{wo}: step id '{sid}' is used twice")
            continue
        ids[sid] = schritt
        swo = f"{wo}, step '{sid}'"
        errors += unknown_fields(schritt, SCHRITT_FELDER, swo)
        if schritt.get("rolle") not in ROLLEN:
            errors.append(f"{swo}: 'rolle' is A or B")
        optionen = schritt.get("optionen")
        if not isinstance(optionen, list) or not 2 <= len(optionen) <= MAX_OPTIONEN:
            errors.append(f"{swo}: needs 2–{MAX_OPTIONEN} 'optionen'")
            continue
        for k, o in enumerate(optionen, 1):
            if isinstance(o, dict):
                errors += unknown_fields(o, SCHRITT_OPTION_FELDER, f"{swo}, option {k}")
            if not isinstance(o, dict) or ("ziel" in o and not _text(o["ziel"])):
                errors.append(f"{swo}, option {k}: needs 'text' and maybe 'ziel'")
                continue
            errors += _dekodiert(o.get("text"), f"{swo}, option {k}")
            if "bild" in o and not _text(o["bild"]):
                errors.append(f"{swo}, option {k}: 'bild' is a text")
    if errors:
        return errors
    if g.get("start") not in ids:
        return [f"{wo}: 'start' names a step"]
    if ids[g["start"]]["rolle"] != "A":
        errors.append(f"{wo}: the conversation starts with role A")
    for sid, schritt in ids.items():
        for o in schritt["optionen"]:
            ziel = o.get("ziel")
            if ziel is None:
                continue
            if ziel not in ids:
                errors.append(f"{wo}, step '{sid}': unknown step '{ziel}'")
            elif ids[ziel]["rolle"] == schritt["rolle"]:
                errors.append(f"{wo}, step '{sid}': '{ziel}' has the same role — the roles take turns")
    if errors:
        return errors
    erreicht: set[str] = set()

    def gehe(sid: str, weg: tuple[str, ...]) -> None:
        if sid in weg:
            errors.append(f"{wo}: the way {' → '.join([*weg, sid])} runs in a circle")
            return
        erreicht.add(sid)
        for o in ids[sid]["optionen"]:
            if "ziel" in o:
                gehe(o["ziel"], (*weg, sid))

    gehe(g["start"], ())
    errors += [f"{wo}: step '{sid}' cannot be reached from the start" for sid in ids if sid not in erreicht]
    if bilder is not None:
        for sid, schritt in ids.items():
            for k, o in enumerate(schritt["optionen"], 1):
                if not antwort_bild(o, bilder):
                    errors.append(f"{wo}, step '{sid}', option {k}: no picture — give the option a 'bild' or add its "
                                  f"words to data/app/bilder.json")
        for sid, schritt in ids.items():
            bilder_schritt = [antwort_bild(o, bilder) for o in schritt["optionen"]]
            if len(set(bilder_schritt)) < len(bilder_schritt):
                errors.append(f"{wo}, step '{sid}': two options have the same picture — a child who cannot read "
                              f"could not tell them apart; give one a 'bild' or add words to data/app/bilder.json")
    return errors


def _validate_anzahl(stufe: dict, wo: str, pflicht: bool, bis: int = 100) -> list[str]:
    anzahl = stufe.get("anzahl")
    if anzahl is None and not pflicht:
        return []
    if not _ganz(anzahl, 1, bis):
        return [f"{wo}: 'anzahl' is a whole number 1–{bis}"]
    return []


# Words whose picture cannot show the word (no thing, no action): the three-period lesson works with pictures only,
# so a child could not find „the“ or „is“ by seeing. They stay in the vocabulary cards, not in this lesson.
FUNKTIONSWOERTER = frozenset({"a", "am", "and", "are", "can", "in", "is", "it", "not", "on", "the", "this", "what",
                              "where"})


def dreistufenwoerter(sets: list[str], vocab: dict) -> list[dict]:
    """The words of vocabulary sets for the three-period lesson: picture, English, German and what is said
    (the very text of the vocabulary cards, so the MP3 files are the same)."""
    woerter = []
    for set_id in sets:
        for item in vocab[set_id]["items"]:
            if item["en"].lower() in FUNKTIONSWOERTER:
                continue
            karte = vokabelkarte(item)
            wort = {"en": item["en"], "de": item["de"], "bild": karte["bild"],
                    "sprechen": karte["zeilen"][0]["sprechen"]}
            if item.get("nah"):
                wort["nah"] = list(item["nah"])
            woerter.append(wort)
    return woerter


def nah_fehler(vocab: dict) -> list[str]:
    """Problems of the `nah` lists of vocabulary words: a near-set (e.g. house/home, whose pictures both fit either
    word) is an id listed on its words; the three-period lesson never puts two words of one near-set in a group."""
    fehler, wo = [], {}
    for set_id, s in vocab.items():
        items = s.get("items")
        for i in items if isinstance(items, list) else []:
            if not isinstance(i, dict) or "nah" not in i:
                continue
            nah = i["nah"]
            if not (isinstance(nah, list) and nah and all(_text(n) and n == n.strip() for n in nah)
                    and len(set(nah)) == len(nah)):
                fehler.append(f"vocabulary set '{set_id}', word '{i.get('en')}': 'nah' lists unique near-set ids")
                continue
            for n in nah:
                wo.setdefault(n, []).append(f"{set_id}/{i.get('en')}")
    fehler += [f"near-set '{n}' has only one word ({w[0]}) — it needs two or it does nothing"
               for n, w in wo.items() if len(w) < 2]
    return fehler


def _drei_verschieden(woerter: list[dict]) -> bool:
    """Whether three of the words differ pairwise in picture and English (the app builds its groups of three so)."""
    for i, a in enumerate(woerter):
        for j in range(i + 1, len(woerter)):
            b = woerter[j]
            if _gleich(a, b):
                continue
            if any(not _gleich(a, c) and not _gleich(b, c) for c in woerter[j + 1:]):
                return True
    return False


def _gleich(a: dict, b: dict) -> bool:
    """Whether two words cannot stand in one group: same picture, same word or a shared near-set."""
    return a["bild"] == b["bild"] or a["en"] == b["en"] or bool(set(a.get("nah", ())) & set(b.get("nah", ())))


def _validate_dreistufen(stufe: dict, wo: str, vocab: dict) -> list[str]:
    errors = _validate_anzahl(stufe, wo, pflicht=False)
    sets = stufe.get("sets")
    if not isinstance(sets, list) or not sets:
        return errors + [f"{wo}: 'sets' lists vocabulary sets"]
    fehlt = [x for x in sets if x not in vocab]
    if fehlt:
        return errors + [f"{wo}: unknown vocabulary set(s) {fehlt}"]
    anzahl = stufe.get("anzahl", 3)
    if not _ganz(anzahl, 3, 30) or anzahl % 3 != 0:
        errors.append(f"{wo}: 'anzahl' is 3, 6, 9 … 30 (groups of three words)")
    elif all(isinstance(vocab[x].get("items"), list) and vocab[x]["items"]
             and all(isinstance(i, dict) for i in vocab[x]["items"]) for x in sets) \
            and sum(1 for x in sets for i in vocab[x]["items"] if not (_text(i.get("en")) and i["en"].lower() in FUNKTIONSWOERTER)) < anzahl:  # a broken set is reported with the vocabulary
        errors.append(f"{wo}: the sets have fewer than {anzahl} words")
    elif not errors and all(isinstance(vocab[x].get("items"), list) and vocab[x]["items"] for x in sets) \
            and all(isinstance(i, dict) and _wort(i.get("en")) and _text(i.get("de")) and _text(i.get("emoji") or i.get("bild"))
                    for x in sets for i in vocab[x]["items"]) \
            and not _drei_verschieden(dreistufenwoerter(sets, vocab)):  # broken words are reported with the vocabulary
        errors.append(f"{wo}: no three words with different pictures and different words (the lesson would be empty)")
    return errors


PREIS_MUENZEN = (5, 10, 20, 50, 100, 200)  # pence: 5p 10p 20p 50p £1 £2
PREIS_MODI = ("ziehen", "tippen", "zahl", "sagen")  # lay by dragging, lay by tapping, choose the number, say it
PREIS_VERB = {"zahl": "wählt", "sagen": "sagt"}
MAX_PREIS = 2000


def preis_sprechen(pence: int) -> str:
    """An amount as said in a shop: 250 = two pounds fifty, 50 = fifty pence, 105 = one pound five."""
    pfund, rest = divmod(pence, 100)
    teile = []
    if pfund:
        teile.append(f"{zahlwort(pfund)} {'pound' if pfund == 1 else 'pounds'}")
    if rest:
        teile.append(zahlwort(rest) if pfund else f"{zahlwort(rest)} pence")
    return " ".join(teile)


def preisaufgaben(stufe: dict) -> list[dict]:
    """The amounts of a level, `von` to `bis` in steps of `schritt` pence, each with what is read aloud."""
    return [{"betrag": b, "sprechen": preis_sprechen(b)} for b in range(stufe["von"], stufe["bis"] + 1, stufe["schritt"])]


def _bezahlbar(betrag: int, muenzen: list[int]) -> bool:
    """Whether the amount is a sum of these coins (any number of each)."""
    erreichbar = [True] + [False] * betrag
    for summe in range(1, betrag + 1):
        erreichbar[summe] = any(summe >= m and erreichbar[summe - m] for m in muenzen)
    return erreichbar[betrag]


def _validate_preise(stufe: dict, wo: str) -> list[str]:
    errors = _validate_anzahl(stufe, wo, pflicht=False)
    modus = stufe.get("modus")
    if modus not in PREIS_MODI:
        errors.append(f"{wo}: 'modus' is one of {', '.join(PREIS_MODI)}")
    von, bis, schritt = stufe.get("von"), stufe.get("bis"), stufe.get("schritt")
    if not (_ganz(von, 5, MAX_PREIS) and _ganz(bis, 5, MAX_PREIS) and _ganz(schritt, 5, MAX_PREIS)
            and von <= bis and von % 5 == 0 and bis % 5 == 0 and schritt % 5 == 0):
        return errors + [f"{wo}: 'von', 'bis' and 'schritt' are pence, multiples of 5, 5–{MAX_PREIS}, von <= bis"]
    if modus in ("ziehen", "tippen"):
        muenzen = stufe.get("muenzen")
        if not isinstance(muenzen, list) or not muenzen or not all(m in PREIS_MUENZEN for m in muenzen):
            return errors + [f"{wo}: 'muenzen' lists coins in pence from {', '.join(map(str, PREIS_MUENZEN))}"]
        for betrag in range(von, bis + 1, schritt):
            if not _bezahlbar(betrag, muenzen):
                errors.append(f"{wo}: {betrag}p cannot be paid with these coins")
                break
    return errors


def _validate_rechnen(stufe: dict, wo: str) -> list[str]:
    errors = []
    rechenart = stufe.get("rechenart")
    if rechenart not in RECHENARTEN:
        errors.append(f"{wo}: 'rechenart' is one of {', '.join(RECHENARTEN)}")
    if not _paar(stufe.get("a"), 0, MAX_ZAHL):
        errors.append(f"{wo}: 'a' is [from, to], whole numbers 0–{MAX_ZAHL}")
    ab = 1 if rechenart in ("mal", "geteilt") else 0  # nothing is divided by 0
    if ("b" in stufe) == ("reihen" in stufe):
        errors.append(f"{wo}: give either 'b' [from, to] or 'reihen'")
    elif "b" in stufe and not _paar(stufe["b"], ab, MAX_ZAHL):
        errors.append(f"{wo}: 'b' is [from, to], whole numbers {ab}–{MAX_ZAHL}")
    elif "reihen" in stufe and not (isinstance(stufe["reihen"], list) and stufe["reihen"]
                                    and all(_ganz(r, max(ab, 1), 10) for r in stufe["reihen"])
                                    and len(set(stufe["reihen"])) == len(stufe["reihen"])):
        errors.append(f"{wo}: 'reihen' lists different times-table rows 1–10")
    for key, (von, bis) in (("schritt", (1, 500)), ("min", (0, MAX_ZAHL)), ("max", (0, MAX_ZAHL)),
                            ("auswahl", (1, 100))):
        if key in stufe and not _ganz(stufe[key], von, bis):
            errors.append(f"{wo}: '{key}' is a whole number {von}–{bis}")
    if "uebergang" in stufe and not isinstance(stufe["uebergang"], bool):
        errors.append(f"{wo}: 'uebergang' is true or false")
    elif "uebergang" in stufe and _ganz(stufe.get("schritt", 1), 1, 500) and stufe.get("schritt", 1) not in UEBERGANG_SCHRITTE:
        # with schritt 5, 5 + 5 = 10 would count as „no crossing“
        errors.append(f"{wo}: 'uebergang' needs 'schritt' 1, 10 or 100")
    errors += _validate_anzahl(stufe, wo, pflicht=True, bis=50)
    if not errors and not rechenaufgaben(stufe):
        errors.append(f"{wo}: no task fits these settings")
    return errors


def _validate_schreiben(stufe: dict, wo: str, vocab: dict, inhalte: dict) -> list[str]:
    inhalt = inhalte.get(stufe.get("datei"))
    if not isinstance(inhalt, dict):
        return [f"{wo}: no file data/app/{stufe.get('datei')}.json"]
    datei = f"data/app/{stufe['datei']}.json"
    errors = unknown_fields(inhalt, SCHREIBEN_FELDER, datei)
    if stufe.get("hilfen", "anfaenge") not in SCHREIB_HILFEN:
        errors.append(f"{wo}: 'hilfen' is one of {', '.join(SCHREIB_HILFEN)}")
    figuren = inhalt.get("figuren")
    if not isinstance(figuren, list) or not 1 <= len(figuren) <= MAX_FIGUREN or not all(
            isinstance(f, dict) and _text(f.get("name")) and len(f["name"]) <= MAX_NAME and _text(f.get("bild"))
            for f in figuren):
        errors.append(f"{datei}: 'figuren' lists 1–{MAX_FIGUREN} characters with 'name' (≤ {MAX_NAME}) and 'bild'")
    else:
        for i, f in enumerate(figuren, 1):
            errors += unknown_fields(f, FIGUR_FELDER, f"{datei} 'figuren', entry {i}")
        if len({f["name"].lower() for f in figuren}) != len(figuren):
            errors.append(f"{datei}: a character's name is used twice")
    anfaenge = inhalt.get("anfaenge")
    if not isinstance(anfaenge, dict) or not all(isinstance(anfaenge.get(a), list) and anfaenge[a]
                                                 for a in SCHREIB_ARTEN):
        errors.append(f"{datei}: 'anfaenge' has the lists {' and '.join(SCHREIB_ARTEN)}")
    else:
        errors += unknown_fields(anfaenge, SCHREIB_ARTEN, f"{datei} 'anfaenge'")
        for a in SCHREIB_ARTEN:
            for i, text in enumerate(anfaenge[a], 1):
                errors += _dekodiert(text, f"{datei} '{a}', entry {i}")
    sets = stufe.get("sets", [])
    if not isinstance(sets, list) or any(x not in vocab for x in sets):
        errors.append(f"{wo}: 'sets' lists known vocabulary sets for the word bank")
    elif stufe.get("hilfen", "anfaenge") != "keine" and not sets:
        errors.append(f"{wo}: the word bank needs 'sets'")
    return errors


def _liste(stufe: dict, inhalte: dict, wo: str, key: str) -> tuple[list | None, list[str]]:
    inhalt = inhalte.get(stufe.get("datei"))
    if inhalt is None:
        return None, [f"{wo}: no file data/app/{stufe.get('datei')}.json"]
    eintraege = inhalt.get(key) if isinstance(inhalt, dict) else None
    if not isinstance(eintraege, list) or not eintraege:
        return None, [f"{wo}: data/app/{stufe['datei']}.json needs a list '{key}'"]
    return eintraege, []


def _validate_stufe(stufe: dict, wo: str, docs_by_id: dict, vocab: dict, inhalte: dict,
                    geschichten: dict) -> list[str]:
    art = stufe.get("art", "lesen")
    if art not in ARTEN:
        return [f"{wo}: 'art' is one of {', '.join(ARTEN)}"]
    if art == "lesen":
        if stufe.get("verdecken") not in (None, *VERDECKEN):
            return [f"{wo}: 'verdecken' is en or de"]
        if ("quelle" in stufe) == ("geschichte" in stufe):
            return [f"{wo}: give either 'quelle' (a lesson) or 'geschichte' (a story file)"]
        if "geschichte" in stufe:
            story = geschichten.get(stufe["geschichte"])
            if story is None:
                return [f"{wo}: no story data/app/geschichten/{stufe['geschichte']}.json"]
            return _validate_geschichte(story, f"story '{stufe['geschichte']}'")
        quelle = docs_by_id.get(stufe["quelle"])
        if quelle is None:
            return [f"{wo}: unknown source '{stufe['quelle']}'"]
        if not quelle.get("story"):
            return [f"{wo}: source '{stufe['quelle']}' has no story"]
        return []
    if art == "rechnen":
        return _validate_rechnen(stufe, wo)
    if art == "preise":
        return _validate_preise(stufe, wo)
    if art == "dreistufen":
        return _validate_dreistufen(stufe, wo, vocab)
    if art == "gespraech":
        g = geschichten.get(stufe.get("gespraech"))
        if g is None:
            return [f"{wo}: no conversation data/app/gespraeche/{stufe.get('gespraech')}.json"]
        bilder = inhalte.get("bilder")
        if bilder is not None and not (isinstance(bilder, dict) and all(
                isinstance(k, str) and k == k.lower() and _text(v) for k, v in bilder.items())):
            return [f"{wo}: data/app/bilder.json maps lowercase English words to a picture each"]
        return _validate_gespraech(g, f"conversation '{stufe['gespraech']}'", bilder)
    if art == "schreiben":
        return _validate_schreiben(stufe, wo, vocab, inhalte)
    errors = _validate_anzahl(stufe, wo, pflicht=False)
    if "mischen" in stufe and not isinstance(stufe["mischen"], bool):
        errors.append(f"{wo}: 'mischen' is true or false")
    if art == "vokabeln":
        sets = stufe.get("sets")
        if not isinstance(sets, list) or not sets:
            return errors + [f"{wo}: 'sets' lists vocabulary sets"]
        fehlt = [x for x in sets if x not in vocab]
        if fehlt:
            return errors + [f"{wo}: unknown vocabulary set(s) {fehlt}"]
        if stufe.get("richtung", "en-de") not in RICHTUNGEN:
            errors.append(f"{wo}: 'richtung' is en-de or de-en")
        return errors
    key = INHALT_LISTE.get(art) or stufe.get("liste")
    if art in LISTEN_ARTEN and not _text(key):
        return errors + [f"{wo}: 'liste' names the list in data/app/{stufe.get('datei')}.json"]
    eintraege, fehler = _liste(stufe, inhalte, wo, key)
    if fehler:
        return errors + fehler
    errors += _validate_inhalt(art, f"data/app/{stufe['datei']}.json '{key}'", eintraege)
    if art == "verben":
        if "erste" in stufe and not _ganz(stufe["erste"], 1, len(eintraege)):
            errors.append(f"{wo}: 'erste' is a whole number 1–{len(eintraege)}")
        if stufe.get("modus", "eines") not in VERBEN_MODI:
            errors.append(f"{wo}: 'modus' is one of {', '.join(VERBEN_MODI)}")
    elif art == "erklaeren":
        saetze, verboten = stufe.get("saetze", 0), stufe.get("verboten", 0)
        hilfen = stufe.get("hilfen", True)
        if not _ganz(saetze, 0, MAX_SAETZE):
            errors.append(f"{wo}: 'saetze' is a whole number 0–{MAX_SAETZE}")
        elif saetze and any(len(e.get("saetze", [])) < saetze for e in eintraege if isinstance(e, dict)):
            errors.append(f"{wo}: every card needs at least {saetze} 'saetze'")
        if not isinstance(hilfen, bool):
            errors.append(f"{wo}: 'hilfen' is true or false")
        if verboten not in ("haelfte", "alle") and not _ganz(verboten, 0, MAX_HILFEN):
            errors.append(f"{wo}: 'verboten' is a number, haelfte or alle")
        elif verboten and hilfen is False:
            errors.append(f"{wo}: 'verboten' needs the helper words")
    elif art == "zeitformen":
        if "saetze" in stufe and not _paar(stufe["saetze"], 1, len(eintraege)):
            errors.append(f"{wo}: 'saetze' is [from, to] within 1–{len(eintraege)}")
        if stufe.get("sichtbar", "alle") not in SICHTBAR:
            errors.append(f"{wo}: 'sichtbar' is one of {', '.join(SICHTBAR)}")
        if not isinstance(stufe.get("deutsch", True), bool):
            errors.append(f"{wo}: 'deutsch' is true or false")
    elif art == "wortliste":
        if stufe.get("richtung", "en-de") not in RICHTUNGEN:
            errors.append(f"{wo}: 'richtung' is en-de or de-en")
    elif art == "satzliste":
        if stufe.get("verdecken") not in (None, *VERDECKEN):
            errors.append(f"{wo}: 'verdecken' is en or de")
    elif art == "dialog":
        if stufe.get("verdecken") not in (None, "antwort"):
            errors.append(f"{wo}: 'verdecken' is antwort")
    return errors


def stufen(uebung: dict, inhalte: dict) -> tuple[list[dict], list[str]]:
    """The levels of an exercise, each with the exercise's own fields as defaults."""
    name = uebung.get("id")
    basis = {k: v for k, v in uebung.items() if k not in ("id", "name", "level")}
    roh = uebung.get("level")
    if roh is None:
        return [basis], []
    if isinstance(roh, str):
        geteilt = inhalte.get(LEVEL_DATEI)
        liste = geteilt.get(roh) if isinstance(geteilt, dict) else None
        if not isinstance(liste, list):
            return [], [f"app exercise '{name}': no level list '{roh}' in data/app/{LEVEL_DATEI}.json"]
        roh = liste
    if not isinstance(roh, list) or not roh or not all(isinstance(s, dict) for s in roh):
        return [], [f"app exercise '{name}': 'level' is a list of levels or the name of one in "
                    f"data/app/{LEVEL_DATEI}.json"]
    if len(roh) > MAX_LEVEL:
        return [], [f"app exercise '{name}': at most {MAX_LEVEL} levels"]
    return [{**basis, **s} for s in roh], []


def _validate_uebung(uebung: dict, docs_by_id: dict[str, dict], vocab: dict[str, dict], inhalte: dict[str, dict],
                     geschichten: dict[str, dict]) -> list[str]:
    name = uebung.get("id")
    liste, errors = stufen(uebung, inhalte)
    if errors:
        return errors
    if not _text(uebung.get("name")) and not (len(liste) == 1 and liste[0].get("art", "lesen") == "lesen"):
        return [f"app exercise '{name}': needs 'name'"]
    errors += unknown_fields(uebung, UEBUNG_FELDER, f"app exercise '{name}'")
    if "name" in uebung and not _text(uebung["name"]):  # optional for one reading level, but never blank
        return [f"app exercise '{name}': 'name' is a non-empty text"]
    for nr, stufe in enumerate(liste, 1):
        wo = f"app exercise '{name}'" + (f", level {nr}" if len(liste) > 1 else "")
        # The exercise's own fields are the defaults of every level and are checked once, above.
        errors += unknown_fields({k: v for k, v in stufe.items() if k not in uebung}, STUFE_FELDER, wo)
        # Stories and conversations are named by their title.
        if len(liste) > 1 and stufe.get("art", "lesen") not in ("lesen", "gespraech") and not _text(stufe.get("name")):
            errors.append(f"{wo}: needs 'name'")
        elif "name" in stufe and not _text(stufe["name"]):
            errors.append(f"{wo}: 'name' is a non-empty text")
        if isinstance(stufe.get("name"), str) and not re.fullmatch(r"[^{}]*(\{[^{}]+\}[^{}]*)*", stufe["name"]):
            errors.append(f"{wo}: 'name' marks English parts with {{braces}}, each pair closed and not nested")
        elif _text(stufe.get("name")) and not _text(name_teile(stufe["name"])[0]):
            errors.append(f"{wo}: 'name' is a non-empty text")  # "{ }" leaves a blank label once the braces go
        errors += _validate_stufe(stufe, wo, docs_by_id, vocab, inhalte, geschichten)
    return list(dict.fromkeys(errors))  # levels sharing a file would repeat its faults


def _validate_vocab(vocab: dict[str, dict]) -> list[str]:
    """Every word of every set — the app reads sets no lesson uses, so no lesson check sees them."""
    errors = []
    for set_id, vocab_set in vocab.items():
        wo = f"vocabulary set '{set_id}'"
        errors += unknown_fields(vocab_set, SET_FELDER, wo)
        items = vocab_set.get("items")
        if not isinstance(items, list) or not items:
            errors.append(f"{wo}: needs a list 'items'")
            continue
        for nr, item in enumerate(items, 1):
            if isinstance(item, dict):
                errors += unknown_fields(item, WORD_FIELDS, f"{wo}, entry {nr}")
        errors += [f"{wo}, entry {nr}: needs 'emoji', 'en' and 'de'" for nr, item in enumerate(items, 1)
                   if not (isinstance(item, dict) and all(_text(item.get(k)) for k in ("emoji", "en", "de")))]
        errors += [f"{wo}, entry {nr}: 'en' needs a letter" for nr, item in enumerate(items, 1)
                   if isinstance(item, dict) and _text(item.get("en")) and not _wort(item["en"])]
    return errors + nah_fehler(vocab)


def validate_menu(menu: dict, docs_by_id: dict[str, dict], vocab: dict[str, dict] | None = None,
                  inhalte: dict[str, dict] | None = None, geschichten: dict[str, dict] | None = None) -> list[str]:
    errors = _validate_vocab(vocab or {}) + unknown_fields(menu, MENU_FELDER, "app")
    if not _text(menu.get("titel")):
        errors.append("app: missing 'titel'")
    ids = set()
    bereiche = menu.get("bereiche") or []
    if not bereiche:
        errors.append("app: needs at least one 'bereiche' entry")
    for bereich in bereiche:
        errors += unknown_fields(bereich, BEREICH_FELDER, f"app area '{bereich.get('id')}'")
        uebungen = bereich.get("uebungen") or []
        if not _text(bereich.get("name")) or not uebungen:
            errors.append(f"app area '{bereich.get('id')}': needs 'name' and 'uebungen'")
        for eintrag in [bereich, *uebungen]:
            eid = eintrag.get("id", "")
            if not eid or not set(eid) <= ID_ZEICHEN:
                errors.append(f"app: id '{eid}' must be lowercase a–z, 0–9 or -")
            elif eid in ids:
                errors.append(f"app: id '{eid}' is used twice")
            ids.add(eid)
        for uebung in uebungen:
            errors += _validate_uebung(uebung, docs_by_id, vocab or {}, inhalte or {}, geschichten or {})
    return errors


# --- export ---

def _karten(stufe: dict, vocab: dict, inhalte: dict) -> list[dict]:
    art = stufe.get("art", "lesen")
    if art == "rechnen":
        return [rechenkarte(stufe["rechenart"], a, b) for a, b in rechenaufgaben(stufe)]
    if art == "vokabeln":
        richtung = stufe.get("richtung", "en-de")
        return [vokabelkarte(item, richtung) for set_id in stufe["sets"] for item in vocab[set_id]["items"]]
    eintraege = inhalte[stufe["datei"]][INHALT_LISTE.get(art) or stufe["liste"]]
    if art == "verben":
        return [verbkarte(e, stufe.get("modus", "eines")) for e in eintraege[:stufe.get("erste")]]
    if art == "erklaeren":
        return [erklaerkarte(e, stufe.get("saetze", 0), stufe.get("hilfen", True), stufe.get("verboten", 0))
                for e in eintraege]
    if art == "zeitformen":
        von, bis = stufe.get("saetze", [1, len(eintraege)])
        return [zeitformenkarte(e, stufe.get("sichtbar", "alle"), stufe.get("deutsch", True), nr)
                for nr, e in enumerate(eintraege[von - 1:bis])]
    if art == "wortliste":
        return [vokabelkarte(e, stufe.get("richtung", "en-de")) for e in eintraege]
    if art == "satzliste":
        return [satzkarte(e["text"], e.get("bild"), stufe.get("verdecken")) for e in eintraege]
    return [dialogkarte(e, stufe.get("verdecken") == "antwort") for e in eintraege]


def schreib_daten(inhalt: dict, hilfen: str, woerter: list[dict]) -> dict:
    """The characters; by `hilfen` the sentence starters (decoded, „It is …“) and the word bank, each a word pair."""
    daten = {"figuren": [{"name": f["name"], "bild": f["bild"]} for f in inhalt["figuren"]]}
    if hilfen == "anfaenge":
        daten["anfaenge"] = {a: [_tokens(t) for t in inhalt["anfaenge"][a]] for a in SCHREIB_ARTEN}
    if hilfen != "keine":
        gesehen: dict[str, dict] = {}
        for item in woerter:
            gesehen.setdefault(item["en"].lower(), {"en": item["en"], "de": item["de"]})
        daten["woerter"] = list(gesehen.values())
    return daten


def name_teile(roh: str) -> tuple[str, list[dict]]:
    """A level name from the menu: English parts stand in braces („{Where is Bobo?} – mit 2 Entscheidungen“).
    Returns the plain name and its parts `{"t": text, "en": True}` (the app puts lang="en" on the English ones);
    no parts when nothing is English. The marks are the data's, never guessed from the words."""
    teile = [{"t": t, **({"en": True} if i % 2 else {})} for i, t in enumerate(re.split(r"[{}]", roh)) if t]
    return "".join(t["t"] for t in teile), (teile if any(t.get("en") for t in teile) else [])


def _mit_teilen(stufe_name: str | None, standard: str, englisch: bool = False) -> dict:
    """`name` (and `nameTeile` when part of it is English) of a level: the menu's name, else the default
    (a story's or conversation's title is English)."""
    if stufe_name is None:
        return {"name": standard, **({"nameTeile": [{"t": standard, "en": True}]} if englisch else {})}
    name, teile = name_teile(stufe_name)
    return {"name": name, **({"nameTeile": teile} if teile else {})}


def _stufe(stufe: dict, uebung_name: str | None, docs_by_id: dict, vocab: dict, inhalte: dict,
           geschichten: dict) -> dict:
    art = stufe.get("art", "lesen")
    kopf = {"verb": VERB[art]}
    if art == "gespraech":
        daten = gespraech_daten(geschichten[stufe["gespraech"]], inhalte.get("bilder"))
        return {**_mit_teilen(stufe.get("name"), satz_text(daten["titel"]), True), **kopf, **daten}
    if art == "schreiben":
        woerter = [item for set_id in stufe.get("sets", []) for item in vocab[set_id]["items"]]
        return {**_mit_teilen(stufe.get("name"), uebung_name), **kopf, "art": "schreiben",
                **schreib_daten(inhalte[stufe["datei"]], stufe.get("hilfen", "anfaenge"), woerter)}
    if art == "lesen":
        if "geschichte" in stufe:
            daten = geschichte_daten(geschichten[stufe["geschichte"]], stufe.get("verdecken"))
            titel = satz_text(daten["titel"])
        else:
            story = docs_by_id[stufe["quelle"]]["story"]
            daten = {"art": "karten", "titel": _tokens(story["title"]),
                     "karten": _lese_karten(story, stufe.get("verdecken"))}
            titel = story["plainTitle"]
        return {**_mit_teilen(stufe.get("name"), titel, True), **kopf, **daten}
    if art == "dreistufen":
        return {**_mit_teilen(stufe.get("name"), uebung_name), **kopf, "art": "begriffe",
                "begriffe": dreistufenwoerter(stufe["sets"], vocab), "anzahl": stufe.get("anzahl", 3)}
    if art == "preise":
        return {**_mit_teilen(stufe.get("name"), uebung_name), "verb": PREIS_VERB.get(stufe["modus"], VERB[art]),
                "art": "muenzen", "modus": stufe["modus"],
                **({"muenzen": list(stufe["muenzen"])} if stufe["modus"] in ("ziehen", "tippen") else {}),
                "aufgaben": preisaufgaben(stufe), **({"anzahl": stufe["anzahl"]} if stufe.get("anzahl") else {})}
    mischen = stufe.get("mischen", art in GEMISCHT)
    mehr = {"anzahl": stufe["anzahl"]} if mischen and stufe.get("anzahl") else {}
    return {**_mit_teilen(stufe.get("name"), uebung_name), **kopf, "art": "karten",
            "karten": _karten(stufe, vocab, inhalte), **mehr, **({"mischen": True} if mischen else {}),
            # Tabu: the card names the word to guess, so only the child who explains may see it.
            **({"geheim": True} if art == "erklaeren" else {})}


def app_daten(menu: dict, docs_by_id: dict[str, dict], vocab: dict[str, dict] | None = None,
              inhalte: dict[str, dict] | None = None, geschichten: dict[str, dict] | None = None) -> dict:
    """The app's data; call only after validate_menu returned no errors."""
    vocab, inhalte, geschichten = vocab or {}, inhalte or {}, geschichten or {}

    def uebung(u: dict) -> dict:
        level = [_stufe(s, u.get("name"), docs_by_id, vocab, inhalte, geschichten) for s in stufen(u, inhalte)[0]]
        return {"id": u["id"], "name": u.get("name") or level[0]["name"], "level": level}

    return {
        "titel": menu["titel"],
        "bereiche": [{"id": b["id"], "name": b["name"], "uebungen": [uebung(u) for u in b["uebungen"]]}
                     for b in menu["bereiche"]],
    }


def level_zeilen(level: dict) -> list[dict]:
    """Every row a level can show: its cards' rows, and in a story every scene's cards, questions and options."""
    karten = list(level.get("karten", [])) + [k for s in level.get("szenen", []) for k in s["karten"]]
    zeilen = [z for k in karten for z in k["zeilen"]]
    # Coin levels (Zahlen und Preise): what is said for an amount, like a row without words.
    zeilen += [{"tokens": [], "sprechen": a["sprechen"]} for a in level.get("aufgaben", [])]
    zeilen += [{"tokens": [], "sprechen": w["sprechen"]} for w in level.get("begriffe", [])]  # three-period lesson
    for szene in level.get("szenen", []):
        if "wahl" in szene:
            frage = [szene["wahl"]["frage"]] if "frage" in szene["wahl"] else []
            zeilen += [*frage, *(o["zeile"] for o in szene["wahl"]["optionen"])]
    return zeilen


def sprechtexte(daten: dict) -> list[str]:
    """Every text the app may read aloud, once each, in a stable order — the list for the MP3 files."""
    texte: dict[str, None] = {}
    for bereich in daten["bereiche"]:
        for uebung in bereich["uebungen"]:
            for level in uebung["level"]:
                for token in level.get("titel", []):
                    if token.get("wort"):
                        texte.setdefault(token["wort"])
                for zeile in level_zeilen(level):
                    for key in ("sprechen", "sprechenVerdeckt"):
                        if zeile.get(key):
                            texte.setdefault(zeile[key])
                    for token in zeile["tokens"]:
                        if token.get("wort"):
                            texte.setdefault(token["wort"])
    return list(texte)
