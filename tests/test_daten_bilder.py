"""Data audit 5: consistent prices, fitting pictures and no duplicate Tabu cards."""
import json
import re
from pathlib import Path

import pytest

from src.logic.app_export import MAX_BILDER, validate_menu
from tests.test_app_export import DOCS, INHALTE, VOCAB, eintrag, menu_mit, uebung_mit

ROOT = Path(__file__).resolve().parent.parent


def _json(pfad):
    return json.loads((ROOT / pfad).read_text(encoding="utf-8"))


def _karte(wort, de="Fußball", bild="⚽"):
    return {"wort": wort, "de": de, "bild": bild, "hilfen": [{"en": "ball", "de": "Ball"}]}


@pytest.mark.parametrize("karten,fehler", [
    ([_karte("football"), _karte("Football", "Anderes", "🏈")], "duplicate 'wort' 'Football' (see entry 1)"),
    ([_karte("football"), _karte("soccer")], "same 'de' and 'bild' as entry 1"),
])
def test_tabu_menu_refuses_duplicate_words_and_duplicate_german_word_with_picture(karten, fehler):
    menu = menu_mit(eintrag("erklaeren", datei="probe"))
    meldungen = validate_menu(menu, DOCS, VOCAB, {"probe": {"karten": karten}})
    assert any(fehler in m for m in meldungen), meldungen


def test_tabu_allows_the_same_german_word_with_a_different_picture():
    menu = menu_mit(eintrag("erklaeren", datei="probe"))
    karten = [_karte("football"), _karte("rugby", "Fußball", "🏉")]
    assert validate_menu(menu, DOCS, VOCAB, {"probe": {"karten": karten}}) == []


def test_real_tabu_cards_have_no_duplicates():
    karten = INHALTE["erklaeren"]["karten"]
    assert len({k["wort"].lower() for k in karten}) == len(karten)
    assert len({(k["de"].lower(), k["bild"]) for k in karten}) == len(karten)


def test_shop_conversation_prices_are_consistent_and_fifty_has_a_picture():
    assert INHALTE["bilder"]["fifty"] == "5️⃣0️⃣"
    text = (ROOT / "data/app/gespraeche/d10-shop.json").read_text(encoding="utf-8")
    assert "three pounds" not in text  # a sandwich costs two pounds fifty, two cost five
    szenen = [s for u in uebung_mit("gespraeche")["level"] for s in u["szenen"]]
    fifty = [o for s in szenen for o in s["wahl"]["optionen"] if "fifty" in o["zeile"]["sprechen"]]
    assert fifty and all("5️⃣0️⃣" in o["bild"] for o in fifty)


def test_market_conversation_uses_pounds_like_the_rest():
    text = (ROOT / "data/app/gespraeche/d7-market.json").read_text(encoding="utf-8").lower()
    assert "euro" not in text and "pound" in text


def test_king_queen_big_and_rubber_pictures_are_not_misleading():
    start = {w["en"]: w["emoji"] for w in _json("data/vocab/START.json")["items"]}
    satz = {w["en"]: w["emoji"] for w in _json("data/vocab/SATZ.json")["items"]}
    assert start["king"] == "👑" and start["queen"] == "👸"  # the only queen-like emoji up to Unicode 13
    assert satz["big"] != start["elephant"]
    assert INHALTE["bilder"]["rubber"] != "🧽"
    figuren = [f["bild"] for f in _json("data/app/schreiben.json")["figuren"]]
    assert "🤴" not in figuren


# Emoji of Unicode 14 and later cannot be drawn on iOS 15.3 and older (old iPads); codepoint ranges added since 14.
NEUE_EMOJI = [(0x1F6DC, 0x1F6DF), (0x1F7F0, 0x1F7F0), (0x1F979, 0x1F979), (0x1F9CC, 0x1F9CC), (0x1FA75, 0x1FA77),
              (0x1FA7B, 0x1FA7C), (0x1FA87, 0x1FA8F), (0x1FAA9, 0x1FAAF), (0x1FAB7, 0x1FABF), (0x1FAC3, 0x1FACF),
              (0x1FAD7, 0x1FADF), (0x1FAE0, 0x1FAFF)]


def _neue(text):
    return [c for c in text if any(a <= ord(c) <= b for a, b in NEUE_EMOJI)]


def test_no_emoji_newer_than_unicode_13_in_data():
    funde = [(str(p.relative_to(ROOT)), _neue(p.read_text(encoding="utf-8")))
             for p in sorted((ROOT / "data").rglob("*")) if p.is_file()]
    assert [f for f in funde if f[1]] == []


def test_denylist_catches_known_new_emoji():
    assert _neue("🫅🟰🫵🛝🫠") == list("🫅🟰🫵🛝🫠") and _neue("👸⚖️🎠🥲🪙") == []


def test_banana_prices_are_consistent_on_every_path():
    text = (ROOT / "data/app/gespraeche/d7-market.json").read_text(encoding="utf-8")
    assert "Seven=Sieben pounds" not in text and "fifty=fünfzig pence" in text
    schritte = {s["id"]: s for s in json.loads(text)["schritte"]}
    # "Ten bananas are five pounds" is only said after ten bananas were asked for
    # every way into "koenig" and "affe-a" names the ten bananas (or comes from a step that ordered them)
    for s in schritte.values():
        for o in s["optionen"]:
            if o.get("ziel") in ("koenig", "affe-a") and s["id"] not in ("affe", "bananen-ja"):
                raise AssertionError(s["id"])
    assert all("Ten=Zehn bananas" in o["text"] for o in schritte["bananen-ja"]["optionen"])


def test_affirmative_i_know_option_does_not_use_the_shrug_picture():
    # bilder.json maps `know` to the shrug, which only fits "I do not know"
    from src.logic.app_export import antwort_bild
    bilder = INHALTE["bilder"]
    gepruefte = 0
    for pfad in sorted((ROOT / "data/app/gespraeche").glob("*.json")):
        for schritt in _json(pfad.relative_to(ROOT)).get("schritte", []):
            for o in schritt.get("optionen", []):
                en = " ".join(t.split("=")[0] for t in o["text"].split()).lower()
                if re.search(r"\bknow\b", en) and not re.search(r"\b(not|don't)\b", en):
                    gepruefte += 1
                    assert "🤷" not in antwort_bild(o, bilder), (pfad.name, o["text"])
    assert gepruefte >= 1


def _gespraech_optionen():
    szenen = [s for u in uebung_mit("gespraeche")["level"] for s in u["szenen"]]
    return [o for s in szenen for o in s["wahl"]["optionen"]]


def _woerter(option):
    return re.findall(r"[a-z']+", option["zeile"]["sprechen"].lower())


def test_oh_no_is_an_exclamation_not_a_negation_in_the_pictures():
    # "Oh no! Drink water!" must not read as "do not drink water": the cross belongs only to a real "no/not/don't"
    optionen = [o for o in _gespraech_optionen() if "oh no" in " ".join(_woerter(o))]
    assert len(optionen) >= 15
    for o in optionen:
        woerter = _woerter(o)
        i = next(k for k in range(len(woerter) - 1) if woerter[k:k + 2] == ["oh", "no"])
        rest = woerter[:i] + woerter[i + 2:]
        if not {"no", "not", "don't"} & set(rest):
            assert "\u274c" not in o["bild"].split(), (o["zeile"]["sprechen"], o["bild"])


def test_here_as_place_is_not_the_handing_over_hand():
    # "Here you are" hands something over (the open hands); "The teacher is here" does not
    optionen = _gespraech_optionen()
    ort = [o for o in optionen if re.search(r"\b(is|are) here\b|\bpay here\b", o["zeile"]["sprechen"].lower())]
    assert len(ort) >= 6
    assert all("\U0001f932" not in o["bild"] for o in ort), [(o["zeile"]["sprechen"], o["bild"]) for o in ort]
    # (an option at the four-picture limit may have lost its last picture, that is a different matter)
    geben = [o for o in optionen if "here you are" in o["zeile"]["sprechen"].lower() and len(o["bild"].split()) < 4]
    assert geben and all("\U0001f932" in o["bild"] for o in geben)


def _bild(text):
    from src.logic.app_export import antwort_bild
    return antwort_bild({"text": text}, INHALTE["bilder"])


def test_refusing_short_answer_does_not_cross_out_the_affirmed_picture():
    # "No, it is very near." must not read "not near": the cross stays only where the denied thing is named
    assert _bild("No,=Nein, it=es is=ist very=sehr near.=nah.") == "\U0001f4cd"
    assert _bild("No,=Nein, I=ich do=tue not.=nicht. I=Ich like=mag cats.=Katzen.") == "\U0001f431"
    assert _bild("Sorry,=Tut mir leid, no.=nein. We=Wir have=haben water=Wasser and=und juice.=Saft.").split()[:3] == [
        "\U0001f647", "\U0001f4a7", "\U0001f9c3"]
    # still crossed out: a refusal without an affirmed statement, a polite refusal, a question, a "no" inside a sentence
    assert _bild("No!=Nein! It=Es is=ist mine!=meins!") == "❌"
    assert _bild("No,=Nein, thank=danke you.=du. I=Ich am=bin thirsty.=durstig.").split()[0] == "❌"
    assert _bild("No,=Nein, it=es is=ist not.=nicht. Can=Kann I=ich have=haben your=dein rubber?=Radiergummi?").split()[0] == "❌"
    assert _bild("I=Ich have=habe no=kein pencil!=Stift!").split()[0] == "❌"


def test_refusing_answer_keeps_the_cross_of_a_later_negated_statement():
    # "Run? No! I do not run. I swim!": only the refusing "No" loses its cross, "not run" keeps it
    assert _bild("Run?=Rennen? No!=Nein! I=Ich do=tue not=nicht run.=rennen. I=Ich swim!=schwimme!") == (
        "\U0001f3c3 ❌ \U0001f3ca")
    # a later short negation without a picture of its own still goes, as before
    assert "❌" not in _bild("No,=Nein, I=ich do=tue not.=nicht. I=Ich like=mag cats.=Katzen.")


def test_no_conversation_option_puts_the_cross_before_an_affirmed_picture():
    # over ALL options: a first sentence "No, ..." / "No! ..." followed by an affirmation shows no cross at all
    # (kept: the polite "No, thank you", a following question and a negated rest)
    gepruefte = 0
    for o in _gespraech_optionen():
        text = o["zeile"]["sprechen"]
        treffer = re.match(r"(?:No[,.!]|Nothing\.)\s+(.*)", text, re.S)
        if not treffer or treffer.group(1).lower().startswith(("thank", "you.")) or text.startswith("No, thank"):
            continue
        saetze = [s for s in re.split(r"(?<=[.!?])\s+", treffer.group(1)) if s]
        bejaht = [s for s in saetze if not s.endswith("?") and not re.search(r"\b(no|not|nothing)\b", s.lower())]
        if not any(w in INHALTE["bilder"] for s in bejaht for w in re.findall(r"[a-z']+", s.lower())
                   if w not in ("thank", "thanks", "sorry", "please")):
            continue
        gepruefte += 1
        assert "❌" not in o["bild"].split(), (text, o["bild"])
    assert gepruefte >= 20


def test_cut_at_four_pictures_leaves_no_orphan_cross():
    # "I am not very hungry" lost its picture to the limit; the cross must go with it
    bild = _bild("One=Ein apple,=Apfel, please.=bitte. I=Ich am=bin not=nicht very=sehr hungry.=hungrig.").split()
    assert bild == ["1️⃣", "\U0001f34e", "\U0001f64f"]
    for o in _gespraech_optionen():
        bilder = o["bild"].split()
        if len(bilder) == MAX_BILDER:
            assert bilder[-1] != "❌", (o["zeile"]["sprechen"], o["bild"])


def test_rubber_and_welcome_pictures_are_unambiguous():
    bilder = INHALTE["bilder"]
    assert "❌" not in bilder["rubber"] and bilder["rubber"] != bilder["pencil"]
    assert bilder["welcome"] != bilder["goodbye"] and bilder["welcome"] != bilder["hello"]
    # "I have no pencil" and "my rubber" read differently
    assert _bild("I=Ich have=habe no=kein pencil!=Stift!") != _bild("Here,=Hier, my=mein rubber.=Radiergummi.")
