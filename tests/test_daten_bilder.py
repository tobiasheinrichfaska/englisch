"""Data audit 5: consistent prices, fitting pictures and no duplicate Tabu cards."""
import json
from pathlib import Path

import pytest

from src.logic.app_export import validate_menu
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
    assert start["king"] == "👑" and start["queen"] not in ("👸", "🤴")
    assert satz["big"] != start["elephant"]
    assert INHALTE["bilder"]["rubber"] != "🧽"
    figuren = [f["bild"] for f in _json("data/app/schreiben.json")["figuren"]]
    assert "🤴" not in figuren and "👸" not in figuren
