import copy
import json
import re
from collections import Counter
from functools import cache

import pytest

from build import APP_MENU, load_app_inhalte, load_documents, load_geschichten, load_vocab_store
from src.logic.app_export import (satzkarte, name_teile, antwort_bild, nah_fehler, ALLEIN_GESPROCHEN, RECHENARTEN, app_daten, dialogkarte, gespraech_daten, schreib_daten, erklaerkarte, geschichte_daten, level_zeilen,
                                  dreistufenwoerter, preis_sprechen, preisaufgaben, rechenaufgaben, rechenkarte, satz_text, satzzeile, sprech_text, sprechtexte, validate_menu, verbkarte,
                                  verboten_anzahl, vokabelkarte, wort_text, zahlwort, zeitformenkarte)

VOCAB = load_vocab_store()
INHALTE = load_app_inhalte()
GESCHICHTEN = load_geschichten()
DOCS = {d["id"]: d for d in load_documents(VOCAB)}
MENU = json.loads(APP_MENU.read_text(encoding="utf-8"))


@cache
def daten():
    """The real app data (built once, only by the tests that need the real content)."""
    return app_daten(MENU, DOCS, VOCAB, INHALTE, GESCHICHTEN)


def lesen(id_="zoo", quelle="day-at-the-zoo"):
    return {"id": id_, "name": "Im Zoo", "quelle": quelle}


def rechnen(rechenart="mal", **mehr):
    return {"id": "e", "name": "Mal", "art": "rechnen", "rechenart": rechenart, "a": [2, 4], "b": [2, 4], "anzahl": 5,
            **mehr}


def menu_mit(*uebungen):
    return {"titel": "T", "bereiche": [{"id": "b", "name": "B", "uebungen": list(uebungen)}]}


def erste(menu, geschichten=None, inhalte=None):
    return app_daten(menu, DOCS, VOCAB, inhalte or INHALTE, geschichten)["bereiche"][0]["uebungen"][0]


def erstes_level(menu, **mehr):
    return erste(menu, **mehr)["level"][0]


def rechnung(karte):
    return " ".join(t["de"] for t in karte["zeilen"][0]["tokens"])


def alle_level(d):
    return [lv for b in d["bereiche"] for u in b["uebungen"] for lv in u["level"]]


def uebung_mit(id_):
    return next(u for b in daten()["bereiche"] for u in b["uebungen"] if u["id"] == id_)


def test_real_menu_is_valid():
    assert validate_menu(MENU, DOCS, VOCAB, INHALTE, GESCHICHTEN) == []


def test_reading_exercise_one_card_per_line_with_picture_and_what_to_read():
    uebung = erste(menu_mit(lesen("g", "feelings")))
    assert set(uebung) == {"id", "name", "level"}
    level = uebung["level"][0]
    assert set(level) == {"name", "nameTeile", "verb", "art", "titel", "karten"}
    assert level["verb"] == "liest" and level["art"] == "karten"
    assert level["karten"][0] == {"bild": "😊", "zeilen": [{"sprechen": "I am happy.", "tokens": [
        {"en": "I", "de": "Ich", "wort": "I"},
        {"en": "am", "de": "bin", "wort": "am"},
        {"en": "happy.", "de": "glücklich.", "wort": "happy"}]}]}
    assert len(level["karten"]) == len(DOCS["feelings"]["story"]["lines"])
    assert "anzahl" not in level and "mischen" not in level  # a story: every card, in order


def test_teacher_pages_never_reach_the_app():
    blatt = {
        "id": "probe", "footer": "SECRET-FOOTER", "plan": ["SECRET-PLAN"],
        "teacher": {"title": "SECRET-TITLE", "subtitle": "SECRET-SUBTITLE",
                    "timeline": [{"kind": "input", "time": "0", "title": "SECRET-STEP", "detail": "SECRET-DETAIL"}],
                    "notes": [{"color": "blue", "title": "SECRET-NOTE", "items": ["SECRET-ITEM"]}]},
        "story": {"title": "A=Ein Test=Test", "plainTitle": "A Test", "subtitle": "SECRET-STORY-SUBTITLE",
                  "roles": {"N": {"name": "SECRET-ROLE", "color": "grey"}},
                  "lines": [{"role": "N", "text": "Hi=Hallo"}]},
    }
    text = json.dumps(app_daten(menu_mit(lesen(quelle="probe")), {"probe": blatt}), ensure_ascii=False)
    assert "Hallo" in text and "SECRET" not in text
    assert "TEACHER" not in json.dumps(daten(), ensure_ascii=False)


def test_no_chorus_roles_or_turn_numbers_in_the_app():
    """No turn numbers, roles or chorus marks reach the app. A word pair may of course say „alle“ (all=alle) —
    the structure is checked, not the text (pytest would spend minutes diffing the whole app data)."""
    def gehe(x, schluessel=None):
        if isinstance(x, dict):
            for k, v in x.items():
                assert k not in ("alle", "nummer", "role", "chorusRoles"), k
                gehe(v, k)
        elif isinstance(x, list):
            for v in x:
                gehe(v, schluessel)
        elif isinstance(x, str) and x.strip(" .,!?“”").lower() == "alle":
            assert schluessel in ("en", "de"), f"„alle“ under '{schluessel}'"

    gehe(daten())


def test_name_defaults_to_the_story_title():
    eintrag = lesen()
    del eintrag["name"]
    uebung = erste(menu_mit(eintrag))
    assert uebung["name"] == uebung["level"][0]["name"] == "A Day at the Zoo"


def test_unknown_source_and_source_without_story_are_reported():
    assert validate_menu(menu_mit(lesen(quelle="nope")), DOCS) == ["app exercise 'zoo': unknown source 'nope'"]
    assert validate_menu(menu_mit(lesen(quelle="blatt")), {"blatt": {"id": "blatt"}}) == [
        "app exercise 'zoo': source 'blatt' has no story"]


def test_ids_must_be_simple_and_unique():
    menu = menu_mit(lesen("zoo"), lesen("zoo"))
    assert "app: id 'zoo' is used twice" in validate_menu(menu, DOCS)
    assert "app: id 'Zoo 1' must be lowercase a–z, 0–9 or -" in validate_menu(menu_mit(lesen("Zoo 1")), DOCS)


def test_unknown_kind_is_reported():
    assert validate_menu(menu_mit({"id": "x", "name": "X", "art": "quiz"}), DOCS) == [
        "app exercise 'x': 'art' is one of lesen, rechnen, vokabeln, verben, erklaeren, zeitformen, wortliste, "
        "satzliste, dialog, schreiben, gespraech, preise, dreistufen"]


def test_menu_needs_title_and_areas():
    assert validate_menu({"bereiche": []}, DOCS) == ["app: missing 'titel'", "app: needs at least one 'bereiche' entry"]


def test_export_does_not_change_the_lessons():
    vorher = copy.deepcopy(DOCS["feelings"])
    daten.cache_clear()
    daten()
    assert DOCS["feelings"] == vorher


# --- levels (rising very gently) ---

def test_exercise_fields_are_the_defaults_of_its_levels():
    uebung = erste(menu_mit(rechnen("plus", level=[{"name": "Leicht"}, {"name": "Schwer", "a": [6, 9], "b": [6, 9]}])))
    leicht, schwer = uebung["level"]
    assert (leicht["name"], schwer["name"]) == ("Leicht", "Schwer")
    assert rechnung(leicht["karten"][0]) == "2 + 2 = 4" and rechnung(schwer["karten"][0]) == "6 + 6 = 12"
    assert leicht["anzahl"] == schwer["anzahl"] == 5 and leicht["verb"] == "rechnet"


def test_a_level_list_can_be_shared_by_name():
    inhalte = {"level": {"leiter": [{"name": "Eins", "a": [1, 2], "b": [1, 2]}, {"name": "Zwei", "a": [3, 4], "b": [3, 4]}]}}
    plus = erste(menu_mit(rechnen("plus", level="leiter")), inhalte=inhalte)
    assert [lv["name"] for lv in plus["level"]] == ["Eins", "Zwei"]
    assert validate_menu(menu_mit(rechnen("plus", level="nope")), DOCS, VOCAB, inhalte) == [
        "app exercise 'e': no level list 'nope' in data/app/level.json"]


@pytest.mark.parametrize("level,fehler", [
    ([], "'level' is a list of levels"),
    ([{"name": "A"}] * 17, "at most 16 levels"),
    ([{"name": "A"}, {"a": [1, 2]}], "app exercise 'e', level 2: needs 'name'"),
    ([{"name": "A"}, {"name": "B", "rechenart": "hoch"}], "app exercise 'e', level 2: 'rechenart' is one of"),
])
def test_level_faults_name_the_level(level, fehler):
    meldungen = validate_menu(menu_mit(rechnen("plus", level=level)), DOCS)
    assert any(fehler in m for m in meldungen), meldungen


def test_real_exercises_climb_in_gentle_levels():
    anzahl = {u["id"]: len(u["level"]) for b in daten()["bereiche"] for u in b["uebungen"]}
    # New levels only at the end — a device remembers its
    # level by number, so the old numbers keep their meaning.
    assert anzahl == {"geschichten": 8, "zeitformen": 9, "schreiben": 3, "gefuehle": 9, "gespraeche": 10, "erklaeren": 7,
                      "plus": 10, "minus": 10, "einmaleins": 8, "geteilt": 8, "basis": 14, "verben": 5,
                      "preise": 6, "dreistufen": 7}
    for level in alle_level(daten()):
        assert level["name"] and level["verb"]


# A device remembers its level by number (`englisch-level`), so level n must stay what it is — new levels
# only at the end.
FESTE_LEVEL = {
    "geschichten": ["A Day at the Zoo", "A Picnic in the Park", "A Cake for Tom", "A Night in the Tent – mit 1 Entscheidung",
                    "Where is Bobo? – mit 2 Entscheidungen", "The New Boy – mit 3 Entscheidungen"],
    "zeitformen": ["Drei Zeitformen mit Deutsch", "Neue Sätze", "Deutsch verdeckt", "Present gegeben – Past und Future selbst sagen",
                   "Past gegeben – Present und Future selbst sagen", "Eine Zeitform gegeben – die anderen selbst sagen"],
    "schreiben": ["Mit Satzanfängen und Wörtern", "Mit Wörtern", "Frei schreiben"],
    "gefuehle": ["Gefühle-Wörter", "Sätze: I am happy", "Sätze selbst sagen", "Fragen und Antworten", "Antwort selbst sagen",
                 "Warum? – because"],
    "gespraeche": ["Hello!", "Do you like it?", "Can I have a pencil?", "Can I help you?", "After school", "At the weekend"],
    "erklaeren": ["Ganze Sätze als Hilfe", "Zwei Sätze und Hilfswörter", "Nur Hilfswörter", "Zwei Wörter verboten",
                  "Die Hälfte verboten", "Alle Wörter verboten"],
    **{id_: ["Zahlen 1 bis 5", "Bis 10, auch mit null", "Bis 20, ohne Zehnerübergang", "Bis 20, mit Zehnerübergang",
             "Zehnerzahlen bis 100", "Bis 100, ohne Übergang", "Bis 100, mit Übergang"] for id_ in ("plus", "minus")},
    **{id_: ["Zahlen 1 bis 5", "Einer-, Zweier- und Zehnerreihe", "Fünferreihe", "Dreier- und Viererreihe",
             "Sechser- und Siebenerreihe", "Achter- und Neunerreihe", "Das ganze Einmaleins"] for id_ in ("einmaleins", "geteilt")},
    "basis": ["Start-Wörter: Englisch → Deutsch", "Satz-Wörter: Englisch → Deutsch", "Start-Wörter: Deutsch → Englisch",
              "Satz-Wörter: Deutsch → Englisch", "Schule: Englisch → Deutsch", "Schule: Deutsch → Englisch",
              "Zuhause: Englisch → Deutsch", "Zuhause: Deutsch → Englisch",
              "Start, Satz, Schule, Zuhause: Deutsch → Englisch"],
    "verben": ["Die 10 wichtigsten – alle drei Formen sehen", "Die 10 wichtigsten – eine Form gegeben", "25 Verben – eine Form gegeben",
               "Alle 70 – eine Form gegeben", "Alle 70 – nur Deutsch gegeben"],
    "preise": ["Pfund legen", "Pence legen", "Pfund und Pence legen", "Pfund und Pence antippen", "Welche Zahl ist es?",
               "Preis selbst sagen"],
    "dreistufen": ["Start-Wörter", "Satz-Wörter", "Schule", "Zuhause", "Essen", "Freizeit", "Alle Wörter gemischt"],
}


def test_levels_keep_their_numbers():
    alle = {u["id"] for b in daten()["bereiche"] for u in b["uebungen"]}
    assert set(FESTE_LEVEL) == alle
    for id_, namen in FESTE_LEVEL.items():
        assert [lv["name"] for lv in uebung_mit(id_)["level"]][:len(namen)] == namen, id_
    # The stories and conversations of these levels are the same files, in the same order.
    menu = {u["id"]: u["level"] for b in MENU["bereiche"] for u in b["uebungen"]}
    assert [lv.get("quelle") or lv.get("geschichte") for lv in menu["geschichten"]][:6] == [
        "day-at-the-zoo", "g2-picnic", "g3-birthday-cake", "g4-night-in-the-tent", "g5-where-is-bobo", "g6-the-new-boy"]
    assert [lv["gespraech"] for lv in menu["gespraeche"]][:6] == [
        "d1-hello", "d2-likes", "d3-school", "d4-cafe", "d5-plans", "d6-weekend"]


# --- arithmetic ---

def test_rechnen_every_task_of_its_range_shuffled_by_the_app():
    assert validate_menu(menu_mit(rechnen()), DOCS) == []
    level = erstes_level(menu_mit(rechnen()))
    assert {k: level[k] for k in ("name", "verb", "anzahl", "mischen")} == {
        "name": "Mal", "verb": "rechnet", "anzahl": 5, "mischen": True}
    assert [rechnung(k) for k in level["karten"]][:4] == ["2 · 2 = 4", "2 · 3 = 6", "2 · 4 = 8", "3 · 2 = 6"]
    assert len(level["karten"]) == 9


@pytest.mark.parametrize("rechenart,a,b,satz,summe", [
    ("plus", 3, 4, "Three plus four is seven", "3 + 4 = 7"),
    ("minus", 3, 4, "Seven minus four is three", "7 − 4 = 3"),
    ("mal", 3, 4, "Three times four is twelve", "3 · 4 = 12"),
    ("geteilt", 3, 4, "Twelve divided by four is three", "12 : 4 = 3"),
    ("minus", 1, 1, "Two minus one is one", "2 − 1 = 1"),
    ("plus", 38, 47, "Thirty-eight plus forty-seven is eighty-five", "38 + 47 = 85"),
])
def test_each_kind_of_sum_in_words_and_as_written_at_school(rechenart, a, b, satz, summe):
    karte = rechenkarte(rechenart, a, b)
    zeile = karte["zeilen"][0]
    assert zeile["sprechen"] == satz
    assert zeile["sprechenVerdeckt"] == satz.rsplit(" is ", 1)[0] + " is"
    assert rechnung(karte) == summe
    # The result hides with its number (12 under „twelve“ would give it away).
    assert [t.get("verdeckt") for t in zeile["tokens"]] == [None, None, None, None, "beide"]


def test_no_negative_or_broken_results_in_any_range():
    for rechenart in RECHENARTEN:
        for a in range(1, 11):
            for b in range(1, 11):
                ergebnis = rechenkarte(rechenart, a, b)["zeilen"][0]["tokens"][4]["de"]
                assert ergebnis.isdigit(), (rechenart, a, b, ergebnis)


def test_tasks_cross_ten_or_not_as_the_level_says():
    stufe = {"rechenart": "plus", "a": [5, 7], "b": [3, 5]}
    assert rechenaufgaben({**stufe, "uebergang": True}) == [(5, 5), (6, 4), (6, 5), (7, 3), (7, 4), (7, 5)]
    assert rechenaufgaben({**stufe, "uebergang": False}) == [(5, 3), (5, 4), (6, 3)]
    minus = [rechnung(rechenkarte("minus", a, b)) for a, b in rechenaufgaben({**stufe, "rechenart": "minus", "uebergang": True})]
    assert minus[0] == "10 − 5 = 5" and minus[-1] == "12 − 5 = 7"


def test_tens_rows_bounds_and_an_even_choice():
    assert rechenaufgaben({"rechenart": "plus", "a": [10, 30], "b": [10, 30], "schritt": 10, "max": 40}) == [
        (10, 10), (10, 20), (10, 30), (20, 10), (20, 20), (30, 10)]
    assert rechenaufgaben({"rechenart": "mal", "a": [1, 3], "reihen": [2, 5]}) == [
        (1, 2), (1, 5), (2, 2), (2, 5), (3, 2), (3, 5)]
    assert rechenaufgaben({"rechenart": "plus", "a": [2, 9], "b": [2, 9], "min": 17}) == [(8, 9), (9, 8), (9, 9)]
    # The number words end at one thousand: larger results never appear.
    assert max(a * b for a, b in rechenaufgaben({"rechenart": "mal", "a": [1, 50], "b": [1, 50]})) == 1000
    zehn = rechenaufgaben({"rechenart": "mal", "a": [1, 10], "b": [1, 10], "auswahl": 10})
    assert zehn == rechenaufgaben({"rechenart": "mal", "a": [1, 10], "b": [1, 10], "auswahl": 10})  # every build
    assert sorted(a for a, _ in zehn) == list(range(1, 11)) and sorted(b for _, b in zehn) == list(range(1, 11))


def test_the_choice_covers_both_ranges_evenly():
    """R81-U1: the whole times table chose b only from 1, 3, 6, 8 (ten cards „÷ 1“), 2, 4, 5, 7, 9, 10 never."""
    for rechenart in ("mal", "geteilt"):
        paare = rechenaufgaben({"rechenart": rechenart, "a": [1, 10], "b": [1, 10], "auswahl": 40})
        assert len(paare) == len(set(paare)) == 40
        for seite in (0, 1):
            assert Counter(p[seite] for p in paare) == {x: 4 for x in range(1, 11)}, (rechenart, seite)
    # Hundreds and tens with carry: every ten from 10 to 90 appears as b, none more than a fair share.
    zehner = Counter(b for _, b in rechenaufgaben({"rechenart": "plus", "a": [110, 890], "b": [10, 90], "schritt": 10,
                                                  "max": 990, "uebergang": True, "auswahl": 30}))
    assert set(zehner) == set(range(10, 100, 10)) and max(zehner.values()) <= 4


def test_the_choice_covers_every_result():
    """R82-D1: „Bis 20, mit Zehnerübergang“ dropped exactly the six biggest sums (16 − 8, 17 − 9, 18 − 9 never
    came); „Bis 10, auch mit null“ never asked 2, 3, 5 and had 9 of 30 results 10."""
    zwanzig = rechenaufgaben({"rechenart": "plus", "a": [2, 9], "b": [2, 9], "min": 11, "auswahl": 30})
    assert {a + b for a, b in zwanzig} == set(range(11, 19))
    assert {a for a, _ in zwanzig} == {b for _, b in zwanzig} == set(range(2, 10))
    zehn = rechenaufgaben({"rechenart": "plus", "a": [0, 10], "b": [0, 10], "min": 1, "max": 10, "auswahl": 30})
    summen = Counter(a + b for a, b in zehn)
    assert set(summen) == set(range(1, 11)) and max(summen.values()) <= 5
    assert {a for a, _ in zehn} == {b for _, b in zehn} == set(range(11))


def test_the_whole_times_table_has_every_task():
    """R83-D1: with `auswahl` 40 the whole times table never asked 5 · 7, 6 · 7, 7 · 8, 6 · 10, 9 · 10 (35, 42,
    56, 60, 90) — every tweak of the balance dropped something else. It takes all 100 tasks now."""
    level = {id_: next(lv for lv in uebung_mit(id_)["level"] if lv["name"] == "Das ganze Einmaleins")
             for id_ in ("einmaleins", "geteilt")}
    alle = [(a, b) for a in range(1, 11) for b in range(1, 11)]
    assert {rechnung(k) for k in level["einmaleins"]["karten"]} == {f"{a} · {b} = {a * b}" for a, b in alle}
    assert {rechnung(k) for k in level["geteilt"]["karten"]} == {f"{a * b} : {b} = {a}" for a, b in alle}


def test_only_big_levels_choose():
    """A level whose tasks are 100 or fewer takes them all (complete by construction; a round still draws its
    `anzahl` from them): `auswahl` is for the big levels only, where a balanced choice is needed."""
    for key, stufen in INHALTE["level"].items():
        rechenart = "mal" if key.startswith("mal") else "plus"
        for stufe in stufen:
            alle = rechenaufgaben({k: v for k, v in stufe.items() if k != "auswahl"} | {"rechenart": rechenart})
            assert ("auswahl" in stufe) == (len(alle) > 100), stufe["name"]


def test_crossing_at_the_scale_of_the_step():
    """`uebergang` with schritt 10: do the tens cross the hundred (110 + 90 = 200 yes, 110 + 10 = 120 no)?"""
    stufe = {"rechenart": "plus", "a": [110, 110], "b": [10, 90], "schritt": 10}
    assert (110, 90) in rechenaufgaben({**stufe, "uebergang": True})
    assert (110, 10) not in rechenaufgaben({**stufe, "uebergang": True})
    assert (110, 10) in rechenaufgaben({**stufe, "uebergang": False})
    assert (110, 90) not in rechenaufgaben({**stufe, "uebergang": False})
    # schritt 1: the ones cross ten.
    assert rechenaufgaben({"rechenart": "plus", "a": [8, 8], "b": [1, 3], "uebergang": True}) == [(8, 2), (8, 3)]


def test_rechnen_settings_are_checked():
    assert validate_menu(menu_mit(rechnen("hoch", a=[0, 1001], b=[3, 2], anzahl=True)), DOCS) == [
        "app exercise 'e': 'rechenart' is one of plus, minus, mal, geteilt",
        "app exercise 'e': 'a' is [from, to], whole numbers 0–1000",
        "app exercise 'e': 'b' is [from, to], whole numbers 0–1000",
        "app exercise 'e': 'anzahl' is a whole number 1–50",
    ]
    assert validate_menu(menu_mit(rechnen(reihen=[2])), DOCS) == ["app exercise 'e': give either 'b' [from, to] or 'reihen'"]
    assert validate_menu(menu_mit(rechnen("geteilt", b=[0, 3])), DOCS) == [
        "app exercise 'e': 'b' is [from, to], whole numbers 1–1000"]  # nothing is divided by 0
    ohne_b = {k: v for k, v in rechnen().items() if k != "b"}
    assert validate_menu(menu_mit({**ohne_b, "reihen": [2, 2]}), DOCS) == [
        "app exercise 'e': 'reihen' lists different times-table rows 1–10"]
    assert validate_menu(menu_mit(rechnen("plus", min=50)), DOCS) == ["app exercise 'e': no task fits these settings"]
    assert validate_menu(menu_mit(rechnen(uebergang="ja", auswahl=0)), DOCS) == [
        "app exercise 'e': 'auswahl' is a whole number 1–100", "app exercise 'e': 'uebergang' is true or false"]


def test_crossing_only_at_a_step_the_rule_can_count():
    """`uebergang` counts one place up from `schritt`: with schritt 5, 5 + 5 = 10 would pass as „no crossing“."""
    assert validate_menu(menu_mit(rechnen("plus", a=[5, 15], b=[5, 15], schritt=5, uebergang=False)), DOCS) == [
        "app exercise 'e': 'uebergang' needs 'schritt' 1, 10 or 100"]
    assert validate_menu(menu_mit(rechnen("plus", a=[20, 80], b=[20, 80], schritt=20, uebergang=True)), DOCS) == [
        "app exercise 'e': 'uebergang' needs 'schritt' 1, 10 or 100"]
    for schritt in (1, 10, 100):
        assert validate_menu(menu_mit(rechnen("plus", a=[100, 900], b=[100, 900], schritt=schritt, uebergang=True)), DOCS) == []
    assert validate_menu(menu_mit(rechnen("plus", a=[5, 9], b=[5, 9], uebergang=True)), DOCS) == []  # without schritt: 1
    assert validate_menu(menu_mit(rechnen("plus", schritt=0, uebergang=True)), DOCS) == [
        "app exercise 'e': 'schritt' is a whole number 1–500"]  # one fault, not two


def test_real_arithmetic_levels_get_harder_and_stay_whole():
    for id_ in ("plus", "minus", "einmaleins", "geteilt"):
        levels = uebung_mit(id_)["level"]
        groesste = []
        for level in levels:
            # 100 at most: a level of 100 tasks or fewer takes them all (R83-D1), a bigger one chooses 30 or 40.
            assert 10 <= len(level["karten"]) <= 100 and level["anzahl"] == 10
            zahlen = []
            for k in level["karten"]:
                tokens = k["zeilen"][0]["tokens"]
                assert all(tokens[i]["de"].isdigit() for i in (0, 2, 4))  # whole and never negative
                zahlen += [int(tokens[i]["de"]) for i in (0, 2, 4)]
            assert max(zahlen) <= 1000
            groesste.append(max(zahlen))
        assert groesste[0] == (10 if id_ in ("plus", "minus") else 25)  # level 1 = „Zahlen 1–5“
        if id_ in ("plus", "minus"):
            # Levels 1–7 stay within the hundred; 8–10 climb into the hundreds.
            assert max(groesste[:7]) <= 100 and min(groesste[7:]) >= 500
        else:
            assert max(groesste) <= 100 and groesste[-1] >= 80  # the times table stays within the hundred


# --- the card model ---

def test_every_card_has_rows_with_word_pairs_and_only_known_hiding():
    for level in alle_level(daten()):
        if level["art"] in ("muenzen", "begriffe"):
            continue  # their „rows“ are only what is said (checked with the coin and three-period levels)
        for zeile in level_zeilen(level):
            assert zeile["tokens"] and all(t["en"] and t["de"] for t in zeile["tokens"])
            assert {t.get("verdeckt") for t in zeile["tokens"]} <= {None, "en", "de", "beide"}
            # A hidden result reads the sum without it; hidden English to be said reads nothing until uncovered
            # — also a tense to be said without German (`beide`), where no word is left to hear.
            if any(t.get("verdeckt") == "beide" for t in zeile["tokens"]):
                sichtbar = [t for t in zeile["tokens"] if t.get("wort") and not t.get("verdeckt")]
                assert bool(zeile.get("sprechenVerdeckt")) == bool(sichtbar)


def test_words_the_voice_says_wrong_alone_are_respelled_for_the_tap():
    """„lives“ alone sounds like the plural of „life“: the tap plays „livs“, the sentence stays as it is."""
    zeile = satzzeile("It=Es lives=lebt on=auf a=einem farm.=Bauernhof.")
    assert zeile["sprechen"] == "It lives on a farm."
    assert [t["wort"] for t in zeile["tokens"]] == ["It", "livs", "on", "a", "farm"]
    assert [t["en"] for t in zeile["tokens"]][1] == "lives"
    assert satzzeile("Where=Wo do=tust they=sie live?=leben?")["tokens"][3]["wort"] == "liv"
    assert satzzeile("A=Ein Dragon=Drache Lives=lebt Here=hier")["tokens"][2]["wort"] == "livs"  # a title in title case


def test_no_text_of_the_real_data_says_live_or_lives_alone():
    """Every tap on live/lives plays the respelling — also for words not made by `_token` (verbs, rows of one word)."""
    assert not set(ALLEIN_GESPROCHEN) & {t.lower() for t in sprechtexte(daten())}


def test_no_word_the_voice_would_spell_out():
    """The voice spells a word without a vowel letter as letters: „Mmm“ comes out „em em em“, „Shh“ „es aitch aitch“.
    These were checked with the phonemizer and are said right; a new one must be checked first."""
    vokallos = {w for t in sprechtexte(daten()) for w in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)*", t) if not re.search(r"[aeiouyAEIOUY]", w)}
    assert vokallos <= {"Mrs", "Mr", "TV", "Psst", "Hmm"}, vokallos


def test_no_dots_inside_a_spoken_line():
    """„Beep… apple!“ ran together into one word (the voice drops „…“ without a pause) — two sentences instead.
    Three plain dots do the same (phonemizer: „Beep... apple!“ = „bˈiːpˈapəl!“)."""
    punkte = re.compile(r"(?:…|\.{2,})\s*\w")
    assert punkte.search("Beep... apple!") and punkte.search("Beep … apple!") and not punkte.search("ice cream…")
    assert not [t for t in sprechtexte(daten()) if punkte.search(t)]


def test_a_colon_is_spoken_as_a_comma_and_shown_as_it_is():
    """Before speech the voice gives „:“ no pause and an extra sound. The card keeps the colon."""
    tokens = [{"en": "Mia"}, {"en": "says:"}, {"en": "“Look"}, {"en": "at"}, {"en": "your"}, {"en": "shoe!”"}]
    assert satz_text(tokens) == "Mia says: Look at your shoe!" and sprech_text(tokens) == "Mia says, Look at your shoe!"
    zeile = satzzeile("Mia=Mia says:=sagt: “Look=“Schau at=auf your=deinen shoe!”=Schuh!”")
    assert zeile["sprechen"] == "Mia says, Look at your shoe!" and zeile["tokens"][1]["en"] == "says:"
    uhr = [{"en": "We"}, {"en": "go"}, {"en": "at"}, {"en": "4:30."}]
    assert sprech_text(uhr) == "We go at 4:30."  # only a colon that ends a word — this one the guard below catches
    assert not [t for t in sprechtexte(daten()) if ":" in t]


# Whole sentences the voice garbles in every take: „The end.“ (noise; „This is the end.“ is right), „Cool!“
# alone loses its /k/ („Ooh!“; „So cool!“ keeps it; after a comma it is fine: „Yes, cool!“), „Five!“ alone
# comes out „fave“ („Yes! It is five!“ is right).
UNSPRECHBAR = ("The end.", "Cool!", "Five!")


def test_no_sentence_the_voice_garbles():
    satz = re.compile(r"(?:^|(?<=[.!?] ))(" + "|".join(re.escape(u) for u in UNSPRECHBAR) + r")(?= |$)")
    assert satz.search("Cool! When?") and satz.search("Oh, it is small! Cool!") and satz.search("The end.")
    assert not satz.search("So cool! When?") and not satz.search("This is the end.") and not satz.search("It is cool!")
    assert not [t for t in sprechtexte(daten()) if satz.search(t)]


def test_every_sentence_with_live_or_lives_was_checked_with_the_voice():
    """In a sentence the voice decides live/lives by the words around it: „Lions and monkeys live there.“ comes out
    /laɪv/. These were checked with the phonemizer of en_GB-cori-high (lˈɪv, lˈɪvz) — a new sentence with live
    or lives: check it the same way, then add it here."""
    muster = re.compile(r"\b(?:live|lives)\b", re.IGNORECASE)
    assert {t for t in sprechtexte(daten()) if muster.search(t)} == {
        "It lives in Africa.", "It lives on the ice.", "It lives in Australia.", "It lives on a farm.",
        "Lions and monkeys live in it.", "It lives in a nest."}


def test_every_sentence_with_use_or_close_was_checked_with_the_voice():
    """Alone „use“ is the noun (jˈuːs) and „close“ the adjective (klˈəʊs); the tap plays the respellings „yooz“
    (jˈuːz) and „cloze“ (klˈəʊz) instead. In a sentence the voice decides by the words around: „They use it.“
    jˈuːz, but „Police cars … use it.“ jˈuːs — so the siren card says „can use it“ (jˈuːz). Checked with the
    phonemizer of en_GB-cori-high; check a new sentence with use or close the same way, then add it here."""
    assert ALLEIN_GESPROCHEN["use"] == "yooz" and ALLEIN_GESPROCHEN["close"] == "cloze"
    muster = re.compile(r"\b(?:use|close)\b", re.IGNORECASE)
    assert {t for t in sprechtexte(daten()) if muster.search(t) and " " in t} == {
        "Police cars and fire engines can use it.", "Mrs Green says, Now we close the cage!"}
    assert {"yooz", "cloze"} <= set(sprechtexte(daten()))


def test_sentence_text_drops_quote_marks_and_lone_dashes():
    tokens = [{"en": "Mia"}, {"en": "laughs:"}, {"en": "“Look,"}, {"en": "–"}, {"en": "Tom!”"}]
    assert satz_text(tokens) == "Mia laughs: Look, Tom!"


@pytest.mark.parametrize("en,wort", [
    ("“Look,", "Look"), ("Tom!”", "Tom"), ("Mia's", "Mia's"), ("twenty-one", "twenty-one"),
    ("happy.", "happy"), ("–", None), ("…", None), ("Mmm!", "Mmm"), ("divided by", "divided by"),
])
def test_word_text_strips_the_punctuation_around_it(en, wort):
    assert wort_text(en) == wort


@pytest.mark.parametrize("n,wort", [
    (0, "zero"), (4, "four"), (12, "twelve"), (15, "fifteen"), (20, "twenty"), (21, "twenty-one"),
    (40, "forty"), (49, "forty-nine"), (64, "sixty-four"), (81, "eighty-one"), (90, "ninety"), (100, "one hundred"),
    # British, with „and“
    (101, "one hundred and one"), (110, "one hundred and ten"), (300, "three hundred"),
    (340, "three hundred and forty"), (999, "nine hundred and ninety-nine"), (1000, "one thousand"),
    (111, "one hundred and eleven"), (219, "two hundred and nineteen"), (905, "nine hundred and five"),
    (990, "nine hundred and ninety"),
])
def test_number_words_up_to_one_thousand(n, wort):
    assert zahlwort(n) == wort


def test_number_words_below_one_hundred_have_no_hundred_or_and():
    # The MP3 names depend on the texts.
    assert not any("hundred" in zahlwort(n) or " and " in zahlwort(n) for n in range(100))


@pytest.mark.parametrize("n", [-1, 1001, 2.5, "3", True])
def test_number_words_refuse_other_values(n):
    with pytest.raises(ValueError):
        zahlwort(n)


def test_every_text_the_app_reads_is_in_the_list_once():
    texte = sprechtexte(daten())
    assert len(texte) == len(set(texte))
    assert "" not in texte
    gebraucht = set()
    for level in alle_level(daten()):
        gebraucht |= {t["wort"] for t in level.get("titel", []) if "wort" in t}
        for zeile in level_zeilen(level):
            gebraucht |= {zeile[k] for k in ("sprechen", "sprechenVerdeckt") if zeile.get(k)}
            gebraucht |= {t["wort"] for t in zeile["tokens"] if "wort" in t}
    assert set(texte) == gebraucht
    assert "It is a hot day. The sun is very hot." in texte
    assert "Five times four is" in texte and "Five times four is twenty" in texte
    assert "Twelve divided by three is four" in texte


# --- vocabulary and irregular verbs ---

def eintrag(art, **mehr):
    return {"id": "x", "name": "X", "art": art, **mehr}


def test_vocabulary_card_word_big_german_hidden():
    karte = vokabelkarte({"emoji": "🍎", "en": "apple", "de": "Apfel"})
    assert karte == {"bild": "🍎", "zeilen": [{
        "tokens": [{"en": "apple", "de": "Apfel", "wort": "apple", "verdeckt": "de"}],
        "sprechen": "apple", "gross": True}]}


def test_vocabulary_german_to_english_hides_the_english_and_reads_nothing_before():
    zeile = vokabelkarte({"emoji": "🍎", "en": "apple", "de": "Apfel"}, "de-en")["zeilen"][0]
    assert zeile["tokens"] == [{"en": "apple", "de": "Apfel", "wort": "apple", "verdeckt": "en"}]
    assert zeile["sprechen"] == "apple" and "sprechenVerdeckt" not in zeile


def test_real_vocabulary_levels_from_both_sides_and_new_sets():
    levels = uebung_mit("basis")["level"]
    assert len(levels[0]["karten"]) == len(VOCAB["START"]["items"]) == 30
    richtung = [lv["karten"][0]["zeilen"][0]["tokens"][0]["verdeckt"] for lv in levels]
    assert richtung == ["de", "de", "en", "en", "de", "en", "de", "en", "en", "de", "en", "de", "en", "en"]
    assert len(VOCAB["SCHULE"]["items"]) == len(VOCAB["ZUHAUSE"]["items"]) == 40
    assert len(VOCAB["ESSEN"]["items"]) == len(VOCAB["FREIZEIT"]["items"]) == 30
    assert len(levels[8]["karten"]) == 140 and levels[8]["anzahl"] == 20
    assert len(levels[-1]["karten"]) == 200 and levels[-1]["anzahl"] == 20
    # No English word twice across the sets of the levels (a card would come twice in „Alle 200 Wörter“).
    woerter = [i["en"].lower() for s in ("START", "SATZ", "SCHULE", "ZUHAUSE", "ESSEN", "FREIZEIT") for i in VOCAB[s]["items"]]
    assert len(woerter) == len(set(woerter))
    assert all(lv["mischen"] is True and lv["verb"] == "übt" for lv in levels)


def test_verb_card_one_of_three_and_the_three_in_a_row():
    karte = verbkarte({"de": "sein", "formen": ["be", "was / were", "been"]})
    zeile = karte["zeilen"][0]
    assert zeile["einesZeigen"] is True and zeile["label"] == "sein" and zeile["knopf"] == "Alle drei anhören"
    assert [(t["en"], t["de"], t["wort"]) for t in zeile["tokens"]] == [
        ("be", "Infinitive", "be"), ("was / were", "Simple Past", "was, were"), ("been", "Past Participle", "been")]
    assert zeile["sprechen"] == zeile["sprechenVerdeckt"] == "be, was, were, been"  # hearable at any time


def test_verb_card_all_three_shown_or_only_the_german():
    alle = verbkarte({"de": "gehen", "formen": ["go", "went", "gone"]}, "alle")["zeilen"][0]
    assert "einesZeigen" not in alle and all("verdeckt" not in t for t in alle["tokens"])
    deutsch = verbkarte({"de": "gehen", "formen": ["go", "went", "gone"]}, "deutsch")["zeilen"][0]
    assert [t["verdeckt"] for t in deutsch["tokens"]] == ["en", "en", "en"] and deutsch["label"] == "gehen"
    assert "sprechenVerdeckt" not in deutsch  # said first, heard once uncovered


def test_read_sounds_red_in_past_and_participle():
    zeile = verbkarte({"de": "lesen", "formen": ["read", "read", "read"], "sprechen": ["read", "red", "red"]})["zeilen"][0]
    assert [t["wort"] for t in zeile["tokens"]] == ["read", "red", "red"]
    assert zeile["sprechen"] == "read, red, red"
    lesen_ = next(v for v in INHALTE["verben"]["verben"] if v["formen"][0] == "read")
    assert lesen_["sprechen"] == ["read", "red", "red"]


def test_real_verb_levels_from_ten_to_all():
    levels = uebung_mit("verben")["level"]
    assert [len(lv["karten"]) for lv in levels] == [10, 10, 25, 70, 70]
    formen = [v["formen"][0] for v in INHALTE["verben"]["verben"]]
    assert len(formen) == len(set(formen))
    assert [lv["karten"][0]["zeilen"][0]["tokens"][0]["en"] for lv in levels] == ["be"] * 5


# --- Tabu: sentences, helper words, forbidden words ---

KARTE = {"wort": "elephant", "de": "Elefant", "bild": "🐘",
         "saetze": ["It=Es is=ist an=ein animal.=Tier.", "It=Es is=ist big.=groß.", "It=Es is=ist grey.=grau.",
                    "It=Es has=hat a=eine long=lange nose.=Nase."],
         "hilfen": [{"en": "nose", "de": "Nase"}, {"en": "grey", "de": "grau"}, {"en": "big", "de": "groß"},
                    {"en": "Africa", "de": "Afrika"}, {"en": "water", "de": "Wasser"}]}


def zeilen_von(karte):
    return [(z.get("label"), [t["en"] for t in z["tokens"]], bool(z.get("verboten"))) for z in karte["zeilen"]]


def test_explain_card_word_big_and_helper_words_as_a_list():
    karte = erklaerkarte({"wort": "elephant", "de": "Elefant", "bild": "🐘",
                          "hilfen": [{"en": "big", "de": "groß"}, {"en": "grey", "de": "grau"}]})
    assert karte["bild"] == "🐘"
    gross, hilfen = karte["zeilen"]
    assert gross == {"tokens": [{"en": "elephant", "de": "Elefant", "wort": "elephant"}], "sprechen": "elephant",
                     "gross": True, "name": "Das Wort"}
    assert hilfen["liste"] is True and hilfen["label"] == "Hilfswörter"
    assert [t["wort"] for t in hilfen["tokens"]] == ["big", "grey"]


def test_explain_with_whole_sentences_first_then_words():
    satz = erklaerkarte(KARTE, saetze=4, hilfen=False)
    assert zeilen_von(satz) == [
        (None, ["elephant"], False),
        ("So kannst du es erklären", ["It", "is", "an", "animal."], False),
        (None, ["It", "is", "big."], False), (None, ["It", "is", "grey."], False),
        (None, ["It", "has", "a", "long", "nose."], False)]
    assert satz["zeilen"][4]["sprechen"] == "It has a long nose."
    # Screen-reader names: the word, then the sentences numbered among themselves (regression: the word was
    # „Satz 1“, the sentences after the first „Satz 3“, „Satz 4“…).
    assert [z.get("name") for z in satz["zeilen"]] == ["Das Wort", "Satz 1", "Satz 2", "Satz 3", "Satz 4"]
    beides = erklaerkarte(KARTE, saetze=2)
    assert [z[0] for z in zeilen_von(beides)] == [None, "So kannst du es erklären", None, "Hilfswörter"]


@pytest.mark.parametrize("verboten,rot,rest", [
    (2, ["nose", "grey"], ["big", "Africa", "water"]),
    ("haelfte", ["nose", "grey", "big"], ["Africa", "water"]),
    ("alle", ["nose", "grey", "big", "Africa", "water"], None),
])
def test_the_most_telling_helper_words_turn_red_first(verboten, rot, rest):
    zeilen = zeilen_von(erklaerkarte(KARTE, verboten=verboten))
    assert zeilen[1] == ("Verboten – diese Wörter nicht sagen!", rot, True)
    assert (zeilen[2] if rest else None) == (("Hilfswörter", rest, False) if rest else None)
    assert len(zeilen) == (3 if rest else 2)


def test_forbidden_count():
    assert [verboten_anzahl(v, 9) for v in (0, 2, 20, "haelfte", "alle")] == [0, 2, 9, 5, 9]


@pytest.mark.parametrize("stufe,karte,fehler", [
    ({"saetze": 4}, {**KARTE, "saetze": KARTE["saetze"][:2]}, "every card needs at least 4 'saetze'"),
    ({"saetze": 2, "hilfen": False, "verboten": 2}, KARTE, "'verboten' needs the helper words"),
    ({"verboten": "viele"}, KARTE, "'verboten' is a number, haelfte or alle"),
    ({}, {**KARTE, "saetze": ["Elephants=Elefanten are=sind big.=groß."]}, "sentence 1: names the word itself"),
    ({}, {**KARTE, "saetze": ["It=Es is=ist"] * 7}, "'saetze' lists up to 6 decoded sentences"),
])
def test_tabu_faults_are_reported(stufe, karte, fehler):
    menu = menu_mit(eintrag("erklaeren", datei="probe", **stufe))
    meldungen = validate_menu(menu, DOCS, VOCAB, {"probe": {"karten": [karte]}})
    assert any(fehler in m for m in meldungen), meldungen


def test_real_tabu_in_three_variants_over_the_levels():
    levels = uebung_mit("erklaeren")["level"]
    karten = INHALTE["erklaeren"]["karten"]
    assert len(karten) == 46 and all(len(k["saetze"]) == 4 for k in karten)
    assert len({k["wort"].lower() for k in karten}) == len(karten)
    erste_karte = [zeilen_von(lv["karten"][0]) for lv in levels]
    assert [len(z) for z in erste_karte[:1]] == [5]  # the word + four sentences
    assert all(not rot for _, _, rot in erste_karte[0]) and erste_karte[2][1][0] == "Hilfswörter"
    assert [sum(len(w) for _, w, rot in z if rot) for z in erste_karte[2:6]] == [
        0, 2, (len(karten[0]["hilfen"]) + 1) // 2, len(karten[0]["hilfen"])]
    assert len(erste_karte[6]) == 1  # level 7: only the word and its picture — explained freely
    assert all(lv["anzahl"] == 12 and lv["mischen"] is True for lv in levels)


def test_tabu_levels_are_secret_so_other_ipads_never_show_the_card():
    # Regression: in a shared round the other iPads showed the word to guess and the forbidden words.
    assert all(lv["geheim"] is True for lv in uebung_mit("erklaeren")["level"])
    assert all("geheim" not in lv for lv in uebung_mit("zeitformen")["level"])


# --- tenses ---

SATZ = {"bild": "⚽",
        "past": "Yesterday=Gestern I=ich played=spielte football.=Fußball.",
        "present": "Today=Heute I=ich play=spiele football.=Fußball.",
        "future": "Tomorrow=Morgen I=ich will=werde play=spielen football.=Fußball."}


def test_tenses_card_three_decoded_rows_with_labels():
    karte = zeitformenkarte(SATZ)
    assert [z["label"] for z in karte["zeilen"]] == ["Past · Vergangenheit", "Present · Gegenwart", "Future · Zukunft"]
    assert [z["sprechen"] for z in karte["zeilen"]] == [
        "Yesterday I played football.", "Today I play football.", "Tomorrow I will play football."]
    assert karte["zeilen"][2]["tokens"][3] == {"en": "play", "de": "spielen", "wort": "play"}


def verdeckt_je_zeile(karte):
    return [{t.get("verdeckt") for t in z["tokens"]} for z in karte["zeilen"]]


def test_tenses_one_given_the_others_said_in_english():
    assert verdeckt_je_zeile(zeitformenkarte(SATZ, "present")) == [{"en"}, {None}, {"en"}]
    assert [verdeckt_je_zeile(zeitformenkarte(SATZ, "wechselnd", nr=n)) for n in (0, 1, 2, 3)] == [
        [{None}, {"en"}, {"en"}], [{"en"}, {None}, {"en"}], [{"en"}, {"en"}, {None}], [{None}, {"en"}, {"en"}]]
    assert verdeckt_je_zeile(zeitformenkarte(SATZ, deutsch=False)) == [{"de"}, {"de"}, {"de"}]
    # Without German the rows to be said hide it too (regression: it stayed under the „?“).
    assert verdeckt_je_zeile(zeitformenkarte(SATZ, "past", deutsch=False)) == [{"de"}, {"beide"}, {"beide"}]
    assert verdeckt_je_zeile(zeitformenkarte(SATZ, "wechselnd", deutsch=False, nr=2)) == [{"beide"}, {"beide"}, {"de"}]
    assert all("sprechenVerdeckt" not in z for z in zeitformenkarte(SATZ, "past")["zeilen"])


def test_real_tenses_and_verbs_reach_the_app_in_order_or_shuffled():
    erstes, zweites, *rest = uebung_mit("zeitformen")["level"]
    saetze = INHALTE["zeitformen"]["saetze"]
    assert len(saetze) == 40 and len(erstes["karten"]) == 8
    assert "mischen" not in erstes and erstes["karten"][0] == zeitformenkarte(saetze[0])
    # Level 2 brings the new statements 9–32 with all three tenses and German before levels 3–6 use them.
    assert len(zweites["karten"]) == 24 and zweites["mischen"] is True and zweites["anzahl"] == 8
    assert zweites["karten"][0] == zeitformenkarte(saetze[8]) and zweites["karten"][-1] == zeitformenkarte(saetze[31])
    gemischt, fragen, fragen_eine, alle = rest[:4], rest[4], rest[5], rest[6]
    # Levels 3–6 draw 8 of the 32 statements; the questions 33–40 come in levels of their own.
    assert all(len(lv["karten"]) == 32 and lv["mischen"] is True and lv["anzahl"] == 8 for lv in gemischt)
    assert all(s["present"].endswith("?") for s in saetze[32:])
    assert not any(s["present"].endswith("?") for s in saetze[:32])
    assert "mischen" not in fragen and fragen["karten"] == [zeitformenkarte(s) for s in saetze[32:]]
    assert len(fragen_eine["karten"]) == 8 and fragen_eine["mischen"] is True
    assert len(alle["karten"]) == 40 and alle["anzahl"] == 10
    # No German at all: the given row hides it behind a tap (`de`), the two rows to be said hide it with the „?“.
    for k in alle["karten"]:
        assert sorted(verdeckt_je_zeile(k), key=str) == [{"beide"}, {"beide"}, {"de"}]
    assert uebung_mit("verben")["level"][0]["mischen"] is True


@pytest.mark.parametrize("art,inhalt,fehler", [
    ("verben", {"verben": [{"de": "gehen", "formen": ["go", "went"]}]}, "needs 'de' and three 'formen'"),
    ("verben", {"verben": [{"de": "lesen", "formen": ["read"] * 3, "sprechen": ["read"]}]}, "'sprechen' gives three"),
    ("erklaeren", {"karten": [{"wort": "cat", "de": "Katze", "bild": "🐱", "hilfen": [{"en": "Cat", "de": "Katze"}]}]},
     "a helper word is the word itself"),
    ("erklaeren", {"karten": [{"wort": "cat", "de": "Katze", "bild": "🐱", "hilfen": []}]}, "needs 1–12 'hilfen'"),
    ("zeitformen", {"saetze": [{"past": "I=ich went=", "present": "I=ich go=gehe", "future": "I=ich will=werde"}]},
     "incomplete token"),
    ("zeitformen", {"saetze": []}, "needs a list 'saetze'"),
])
def test_broken_content_files_are_reported(art, inhalt, fehler):
    menu = menu_mit(eintrag(art, datei="probe"))
    meldungen = validate_menu(menu, DOCS, VOCAB, {"probe": inhalt})
    assert any(fehler in m for m in meldungen), meldungen


def test_level_settings_of_the_kinds_are_checked():
    zeit = {"probe": {"saetze": [SATZ, SATZ]}}
    assert validate_menu(menu_mit(eintrag("zeitformen", datei="probe", saetze=[2, 3], sichtbar="gestern")), DOCS,
                         VOCAB, zeit) == ["app exercise 'x': 'saetze' is [from, to] within 1–2",
                                          "app exercise 'x': 'sichtbar' is one of alle, past, present, future, wechselnd"]
    assert validate_menu(menu_mit(eintrag("vokabeln", sets=["START"], richtung="hin")), DOCS, VOCAB) == [
        "app exercise 'x': 'richtung' is en-de or de-en"]
    verben = {"probe": {"verben": [{"de": "gehen", "formen": ["go", "went", "gone"]}]}}
    assert validate_menu(menu_mit(eintrag("verben", datei="probe", erste=2, modus="zwei")), DOCS, VOCAB, verben) == [
        "app exercise 'x': 'erste' is a whole number 1–1", "app exercise 'x': 'modus' is one of eines, alle, deutsch"]
    assert validate_menu(menu_mit(lesen() | {"verdecken": "beide"}), DOCS) == ["app exercise 'zoo': 'verdecken' is en or de"]


def test_missing_content_file_and_unknown_vocabulary_set_are_reported():
    assert validate_menu(menu_mit(eintrag("verben", datei="fehlt")), DOCS, VOCAB, {}) == [
        "app exercise 'x': no file data/app/fehlt.json"]
    assert validate_menu(menu_mit(eintrag("vokabeln", sets=["START", "NOPE"])), DOCS, VOCAB, {}) == [
        "app exercise 'x': unknown vocabulary set(s) ['NOPE']"]
    assert validate_menu(menu_mit(eintrag("vokabeln", sets=["START"], anzahl=0)), DOCS, VOCAB, {}) == [
        "app exercise 'x': 'anzahl' is a whole number 1–100"]


# --- lists: words, sentences, question and answer; reading with a hidden language ---

def test_reading_with_the_english_hidden_shows_the_german_and_reads_nothing_before():
    level = erstes_level(menu_mit(lesen("g", "feelings") | {"verdecken": "en"}))
    zeile = level["karten"][0]["zeilen"][0]
    assert [t["verdeckt"] for t in zeile["tokens"]] == ["en", "en", "en"]
    assert zeile["sprechen"] == "I am happy." and "sprechenVerdeckt" not in zeile


def test_question_and_answer_card():
    karte = dialogkarte({"frage": "How=Wie are=bist you?=du?", "antwort": "I=Ich am=bin tired.=müde.", "bild": "😴"},
                        antwort_verdeckt=True)
    frage, antwort = karte["zeilen"]
    assert (frage["label"], frage["sprechen"], antwort["label"], antwort["sprechen"]) == (
        "Frage", "How are you?", "Antwort", "I am tired.")
    assert {t.get("verdeckt") for t in frage["tokens"]} == {None} and {t["verdeckt"] for t in antwort["tokens"]} == {"en"}
    assert karte["bild"] == "😴"


def test_lists_from_a_content_file():
    inhalte = {"probe": {"woerter": [{"en": "sad", "de": "traurig", "bild": "😢"}],
                         "weil": [{"text": "I=Ich am=bin sad.=traurig.", "bild": "😢"}],
                         "fragen": [{"frage": "Are=Bist you=du sad?=traurig?", "antwort": "No.=Nein."}]}}
    menu = menu_mit({"id": "x", "name": "X", "datei": "probe", "level": [
        {"name": "W", "art": "wortliste", "liste": "woerter", "richtung": "de-en"},
        {"name": "S", "art": "satzliste", "liste": "weil"},
        {"name": "D", "art": "dialog", "liste": "fragen"}]})
    assert validate_menu(menu, DOCS, VOCAB, inhalte) == []
    wort, satz, dialog = erste(menu, inhalte=inhalte)["level"]
    assert wort["karten"] == [vokabelkarte({"en": "sad", "de": "traurig", "bild": "😢"}, "de-en")] and wort["verb"] == "übt"
    assert satz["karten"][0]["zeilen"][0]["sprechen"] == "I am sad." and satz["verb"] == "liest"
    assert dialog["karten"][0]["zeilen"][1]["sprechen"] == "No." and dialog["verb"] == "spricht"
    assert all(lv["mischen"] is True for lv in (wort, satz, dialog))
    kaputt = {"probe": {"woerter": [{"en": "sad"}], "weil": [{"text": "I=Ich am="}], "fragen": [{"frage": "Hi"}]}}
    meldungen = validate_menu(menu, DOCS, VOCAB, kaputt)
    assert "data/app/probe.json 'woerter', entry 1: needs 'en', 'de' and 'bild'" in meldungen
    assert any("'weil', entry 1 'text': incomplete token" in m for m in meldungen)
    assert "data/app/probe.json 'fragen', entry 1 'antwort': needs a decoded text" in meldungen
    assert validate_menu(menu_mit(eintrag("satzliste", datei="probe")), DOCS, VOCAB, inhalte) == [
        "app exercise 'x': 'liste' names the list in data/app/probe.json"]


def test_real_feelings_levels():
    levels = uebung_mit("gefuehle")["level"]
    assert [lv["verb"] for lv in levels] == ["übt", "liest", "liest", "spricht", "spricht", "liest",
                                             "spricht", "spricht", "liest"]
    assert len(levels[0]["karten"]) == 18 and levels[0]["anzahl"] == 12
    assert [len(INHALTE["gefuehle"][k]) for k in ("fragen", "weil", "warum")] == [16, 20, 10]
    # Why? – Because …: the answer said first on level 8, the whole because-sentence from the German on level 9.
    assert all(z["tokens"][0]["en"].startswith("Why") for z in (k["zeilen"][0] for k in levels[6]["karten"]))
    assert all(t.get("verdeckt") == "en" for k in levels[7]["karten"] for t in k["zeilen"][1]["tokens"] if t.get("wort"))
    assert all(t.get("verdeckt") == "en" for k in levels[8]["karten"] for t in k["zeilen"][0]["tokens"] if t.get("wort"))


# --- stories with choices (at higher levels the reader picks between different reactions) ---

LINEAR = {"titel": "A=Ein Test=Test", "start": "a", "szenen": [
    {"id": "a", "zeilen": [{"text": "Mia=Mia runs.=rennt.", "bild": "🏃"}, {"text": "Tom=Tom sits.=sitzt."}]}]}
VERZWEIGT = {"titel": "A=Eine Choice=Wahl", "start": "a", "szenen": [
    {"id": "a", "zeilen": [{"text": "Tom=Tom sees=sieht a=einen dog.=Hund."}],
     "wahl": {"frage": "What=Was does=tut Tom=Tom do?=tun?", "optionen": [
         {"text": "He=Er says=sagt hello.=hallo.", "ziel": "b"}, {"text": "He=Er runs.=rennt.", "ziel": "c"}]}},
    {"id": "b", "zeilen": [{"text": "The=Der dog=Hund is=ist happy.=glücklich."}], "weiter": "d"},
    {"id": "c", "zeilen": [{"text": "The=Der dog=Hund runs=rennt too.=auch."}], "weiter": "e"},
    {"id": "d", "zeilen": [{"text": "The=Das end.=Ende."}]},
    {"id": "e", "zeilen": [{"text": "Bye,=Tschüss, dog!=Hund!"}]}]}


def geschichte_menu():
    return menu_mit({"id": "g", "name": "Geschichten", "level": [{"geschichte": "linear"}, {"geschichte": "v"}]})


def test_a_story_file_without_choices_is_a_list_of_cards():
    daten_ = geschichte_daten(LINEAR)
    assert daten_["art"] == "karten" and satz_text(daten_["titel"]) == "A Test"
    assert daten_["karten"][0] == {"bild": "🏃", "zeilen": [{"sprechen": "Mia runs.", "tokens": [
        {"en": "Mia", "de": "Mia", "wort": "Mia"}, {"en": "runs.", "de": "rennt.", "wort": "runs"}]}]}


def test_a_story_with_choices_keeps_its_scenes_questions_and_reactions():
    geschichten = {"linear": LINEAR, "v": VERZWEIGT}
    assert validate_menu(geschichte_menu(), DOCS, VOCAB, INHALTE, geschichten) == []
    linear, verzweigt = erste(geschichte_menu(), geschichten=geschichten)["level"]
    assert (linear["name"], linear["art"], verzweigt["name"], verzweigt["art"]) == ("A Test", "karten", "A Choice", "geschichte")
    assert verzweigt["start"] == "a" and [s["id"] for s in verzweigt["szenen"]] == ["a", "b", "c", "d", "e"]
    wahl = verzweigt["szenen"][0]["wahl"]
    assert wahl["frage"]["sprechen"] == "What does Tom do?"
    assert [(o["zeile"]["sprechen"], o["ziel"]) for o in wahl["optionen"]] == [("He says hello.", "b"), ("He runs.", "c")]
    assert verzweigt["szenen"][1]["weiter"] == "d" and "weiter" not in verzweigt["szenen"][3]
    texte = sprechtexte({"bereiche": [{"uebungen": [{"level": [verzweigt]}]}]})
    assert {"What does Tom do?", "He says hello.", "He runs.", "The end.", "Choice"} <= set(texte)


def kaputt(**aendern):
    story = copy.deepcopy(VERZWEIGT)
    for sid, neu in aendern.items():
        szene = next(s for s in story["szenen"] if s["id"] == sid)
        szene.clear()
        szene.update({"id": sid, **neu}) if neu is not None else story["szenen"].remove(szene)
    return story


@pytest.mark.parametrize("story,fehler", [
    (kaputt(b={"zeilen": [{"text": "Hi"}], "weiter": "x"}), "scene 'b': unknown scene 'x'"),
    (kaputt(d={"zeilen": [{"text": "Hi"}], "weiter": "a"}), "the way a → b → d → a runs in a circle"),
    (kaputt(c={"zeilen": [{"text": "Hi"}], "weiter": "d"}, e=None),
     "scene 'a': options 1 and 2 both lead to the ending 'd' — every decision must change the end"),
    (kaputt(b={"zeilen": [{"text": "Hi"}], "weiter": "d", "wahl": {}}), "either 'wahl' or 'weiter', not both"),
    (kaputt(a={"zeilen": [{"text": "Hi"}], "wahl": {"frage": "Hm?", "optionen": [{"text": "Ja.", "ziel": "b"}]}}),
     "'wahl' needs 'frage' and 2–3 'optionen'"),
    (kaputt(c={"zeilen": [{"text": "Tom="}]}), "scene 'c', line 1: incomplete token"),
    (kaputt(c={"zeilen": []}), "scene 'c': needs 'zeilen'"),
    ({**VERZWEIGT, "start": "z"}, "'start' names a scene"),
    ({**VERZWEIGT, "szenen": [*VERZWEIGT["szenen"], {"id": "x", "zeilen": [{"text": "Hi"}]}]}, "scene 'x' cannot be reached"),
    ({**VERZWEIGT, "szenen": [*VERZWEIGT["szenen"], VERZWEIGT["szenen"][3]]}, "scene id 'd' is used twice"),
])
def test_story_faults_are_reported(story, fehler):
    meldungen = validate_menu(geschichte_menu(), DOCS, VOCAB, INHALTE, {"linear": LINEAR, "v": story})
    assert any(fehler in m for m in meldungen), meldungen


def test_a_missing_story_file_and_two_sources_are_reported():
    menu = menu_mit({"id": "g", "name": "G", "level": [{"geschichte": "fehlt"}, {"geschichte": "v", "quelle": "feelings"}]})
    assert validate_menu(menu, DOCS, VOCAB, INHALTE, {"v": VERZWEIGT}) == [
        "app exercise 'g', level 1: no story data/app/geschichten/fehlt.json",
        "app exercise 'g', level 2: give either 'quelle' (a lesson) or 'geschichte' (a story file)"]


def wege(level):
    """Every way through a story level: the number of lines and of choices on it."""
    szenen = {s["id"]: s for s in level["szenen"]}

    def gehe(sid):
        szene = szenen[sid]
        if "wahl" in szene:
            folgen = [(z, w + 1) for o in szene["wahl"]["optionen"] for z, w in gehe(o["ziel"])]
        elif "weiter" in szene:
            folgen = gehe(szene["weiter"])
        else:
            folgen = [(0, 0)]
        return [(len(szene["karten"]) + z, w) for z, w in folgen]

    return gehe(level["start"])


def test_real_stories_first_read_then_steered_by_choices():
    levels = uebung_mit("geschichten")["level"]
    assert levels[0]["name"] == "A Day at the Zoo"
    assert [lv["art"] for lv in levels] == ["karten"] * 3 + ["geschichte"] * 5
    # Number of cards in the stories without choices.
    assert [len(level["karten"]) for level in levels[:3]] == [26, 40, 38]
    fuer = {nr: wege(levels[nr]) for nr in (3, 4, 5)}
    assert [{w for _, w in fuer[nr]} for nr in (3, 4, 5)] == [{1}, {2}, {3}]  # every way: 1, 2, 3 decisions
    for nr, alle in fuer.items():
        assert all(35 <= zeilen <= 50 for zeilen, _ in alle), (nr, alle)
    # Every interaction is at least a two-way switch — every way its own ending: 2, 4, 8.
    assert [len(enden_von(levels[nr])) for nr in (3, 4, 5)] == [2, 4, 8]
    assert [len(wege(levels[nr])) for nr in (3, 4, 5)] == [2, 4, 8]
    # Levels 7 and 8: three decisions on every way like level 6, but longer ways; level 8 is read with the
    # German hidden (a tap on a word shows it).
    for nr in (6, 7):
        alle = wege(levels[nr])
        assert {w for _, w in alle} == {3} and len(alle) == len(enden_von(levels[nr])) == 8
        assert all(55 <= zeilen <= 65 for zeilen, _ in alle), (nr, alle)
    woerter = [t for s in levels[7]["szenen"] for k in s["karten"] for z in k["zeilen"] for t in z["tokens"] if t.get("wort")]
    assert woerter and all(t.get("verdeckt") == "de" for t in woerter)
    assert not any(t.get("verdeckt") for s in levels[6]["szenen"] for k in s["karten"] for z in k["zeilen"] for t in z["tokens"])


def enden_von(level):
    szenen = {s["id"]: s for s in level["szenen"]}
    return {sid for sid, s in szenen.items() if "wahl" not in s and "weiter" not in s}


def test_every_decision_changes_the_end_and_endings_multiply():
    # Two options per decision and no way running together again: 2 ** decisions endings.
    baum = {"titel": "T=T", "start": "a", "szenen": [
        {"id": "a", "zeilen": [{"text": "Go!=Los!"}], "wahl": {"frage": "Now?=Jetzt?", "optionen": [
            {"text": "Left.=Links.", "ziel": "b"}, {"text": "Right.=Rechts.", "ziel": "c"}]}},
        *({"id": x, "zeilen": [{"text": "Go!=Los!"}], "wahl": {"frage": "Now?=Jetzt?", "optionen": [
            {"text": "Up.=Hoch.", "ziel": f"{x}1"}, {"text": "Down.=Runter.", "ziel": f"{x}2"}]}} for x in "bc"),
        *({"id": f"{x}{n}", "zeilen": [{"text": "End.=Ende."}]} for x in "bc" for n in "12")]}
    assert validate_menu(menu_mit({"id": "g", "name": "G", "level": [{"geschichte": "baum"}]}), DOCS, VOCAB, INHALTE,
                         {"baum": baum}) == []
    level = erste(menu_mit({"id": "g", "name": "G", "level": [{"geschichte": "baum"}]}), geschichten={"baum": baum})["level"][0]
    assert len(enden_von(level)) == len(wege(level)) == 4
    # A middle part may be shared only if the ways part again before the end — the same ending twice is refused.
    zusammen = copy.deepcopy(baum)
    zusammen["szenen"][2]["wahl"]["optionen"][0]["ziel"] = "b1"
    zusammen["szenen"] = [s for s in zusammen["szenen"] if s["id"] != "c1"]
    meldungen = validate_menu(menu_mit({"id": "g", "name": "G", "level": [{"geschichte": "z"}]}), DOCS, VOCAB, INHALTE,
                              {"z": zusammen})
    assert any("options 1 and 2 both lead to the ending 'b1'" in m for m in meldungen), meldungen


# --- writing a story in turns (type a description, or let a character say something) ---

SCHREIBEN = {"figuren": [{"name": "Mia", "bild": "👧"}, {"name": "Rex", "bild": "🐶"}],
             "anfaenge": {"beschreibung": ["It=Es is=ist …"], "rede": ["Hello!=Hallo!"]}}


def test_writing_levels_give_characters_and_fewer_helps_each_level():
    woerter = [{"en": "dog", "de": "Hund"}, {"en": "Dog", "de": "Hund"}, {"en": "sun", "de": "Sonne"}]
    voll = schreib_daten(SCHREIBEN, "anfaenge", woerter)
    assert voll["figuren"] == SCHREIBEN["figuren"]
    assert [t["en"] for t in voll["anfaenge"]["beschreibung"][0]] == ["It", "is", "…"]
    assert voll["woerter"] == [{"en": "dog", "de": "Hund"}, {"en": "sun", "de": "Sonne"}]  # each word once
    assert set(schreib_daten(SCHREIBEN, "woerter", woerter)) == {"figuren", "woerter"}
    assert set(schreib_daten(SCHREIBEN, "keine", woerter)) == {"figuren"}


def test_real_writing_exercise_reads_nothing_aloud():
    levels = uebung_mit("schreiben")["level"]
    assert [lv["art"] for lv in levels] == ["schreiben"] * 3 and levels[0]["verb"] == "schreibt"
    assert len(levels[0]["woerter"]) == 60 and "anfaenge" not in levels[1] and "woerter" not in levels[2]
    assert all(level_zeilen(lv) == [] for lv in levels)  # typed text has no MP3, and no device voice ever speaks


@pytest.mark.parametrize("stufe,inhalt,fehler", [
    ({"hilfen": "viele"}, SCHREIBEN, "'hilfen' is one of anfaenge, woerter, keine"),
    ({}, {**SCHREIBEN, "figuren": [{"name": "Mia", "bild": "👧"}, {"name": "mia", "bild": "🐶"}]}, "name is used twice"),
    ({}, {**SCHREIBEN, "figuren": []}, "'figuren' lists 1–12 characters"),
    ({}, {**SCHREIBEN, "anfaenge": {"rede": ["Hi"]}}, "'anfaenge' has the lists beschreibung and rede"),
    ({}, {**SCHREIBEN, "anfaenge": {"beschreibung": ["It=Es is="], "rede": ["Hi"]}}, "'beschreibung', entry 1: incomplete"),
    ({"sets": ["NOPE"]}, SCHREIBEN, "'sets' lists known vocabulary sets"),
    ({"sets": []}, SCHREIBEN, "the word bank needs 'sets'"),
])
def test_writing_faults_are_reported(stufe, inhalt, fehler):
    menu = menu_mit(eintrag("schreiben", datei="probe", sets=["START"]) | stufe)
    meldungen = validate_menu(menu, DOCS, VOCAB, {"probe": inhalt})
    assert any(fehler in m for m in meldungen), meldungen
    assert validate_menu(menu_mit(eintrag("schreiben", datei="probe", sets=[], hilfen="keine")), DOCS, VOCAB,
                         {"probe": SCHREIBEN}) == []


# --- guided conversations (the other side gets options again) ---

GESPRAECH = {"titel": "Hello!=Hallo!", "rollen": {"A": "👧", "B": "👦"}, "start": "a1", "schritte": [
    {"id": "a1", "rolle": "A", "optionen": [{"text": "Hello!=Hallo!", "ziel": "b1"}, {"text": "Hi!=Hi!", "ziel": "b1", "bild": "🙂"}]},
    {"id": "b1", "rolle": "B", "optionen": [{"text": "Hello!=Hallo! How=Wie are=bist you?=du?", "ziel": "a2"},
                                            {"text": "Bye!=Tschüss!"}]},
    {"id": "a2", "rolle": "A", "optionen": [{"text": "I=Ich am=bin fine.=gut."}, {"text": "I=Ich am=bin tired.=müde."}]}]}


def gespraech_menu():
    return menu_mit({"id": "gespraeche", "name": "Gespräche", "art": "gespraech", "level": [{"gespraech": "d"}]})


def test_a_conversation_is_a_story_of_choices_with_roles():
    assert validate_menu(gespraech_menu(), DOCS, VOCAB, INHALTE, {"d": GESPRAECH}) == []
    level = erste(gespraech_menu(), geschichten={"d": GESPRAECH})["level"][0]
    assert (level["name"], level["verb"], level["art"], level["rollen"]) == ("Hello!", "spricht", "geschichte", {"A": "👧", "B": "👦"})
    a1, b1, a2 = level["szenen"]
    assert (a1["rolle"], a1["karten"], [o["zeile"]["sprechen"] for o in a1["wahl"]["optionen"]]) == ("A", [], ["Hello!", "Hi!"])
    assert "frage" not in a1["wahl"] and "ziel" not in b1["wahl"]["optionen"][1]
    assert [o.get("ziel") for o in a2["wahl"]["optionen"]] == [None, None]  # both end the conversation
    assert {"Hello! How are you?", "Bye!", "I am tired."} <= set(sprechtexte({"bereiche": [{"uebungen": [{"level": [level]}]}]}))


BILDER = {"hello": "👋", "hi": "👋", "tired": "😴", "bye": "👋", "how": "❓", "you": "🧑"}


def test_every_conversation_option_gets_pictures_from_its_words():
    inhalte = {**INHALTE, "bilder": {**BILDER, "fine": "👍"}}
    assert validate_menu(gespraech_menu(), DOCS, VOCAB, inhalte, {"d": GESPRAECH}) == []
    level = erste(gespraech_menu(), geschichten={"d": GESPRAECH}, inhalte=inhalte)["level"][0]
    bilder = [[o["bild"] for o in s["wahl"]["optionen"]] for s in level["szenen"]]
    assert bilder[1][0] == "👋 ❓ 🧑"  # in the order the words are said, no repeats
    assert gespraech_daten(GESPRAECH, BILDER)["szenen"][0]["wahl"]["optionen"][0]["bild"] == "👋"


def test_an_option_may_bring_its_own_picture_and_one_without_any_is_refused():
    inhalte = {**INHALTE, "bilder": BILDER}
    eigen = gespraech_mit(a2={"optionen": [{"text": "I=Ich am=bin fine.=gut.", "bild": "🙂"}, {"text": "I=Ich am=bin tired.=müde."}]})
    assert validate_menu(gespraech_menu(), DOCS, VOCAB, inhalte, {"d": eigen}) == []
    assert gespraech_daten(eigen, BILDER)["szenen"][2]["wahl"]["optionen"][0]["bild"] == "🙂"
    meldungen = validate_menu(gespraech_menu(), DOCS, VOCAB, inhalte, {"d": GESPRAECH})
    assert any("step 'a2', option 1: no picture" in m for m in meldungen)
    schlecht = {**INHALTE, "bilder": {"Hello": "👋"}}
    assert any("bilder.json maps lowercase English words" in m
               for m in validate_menu(gespraech_menu(), DOCS, VOCAB, schlecht, {"d": GESPRAECH}))


def test_the_real_conversations_have_a_picture_on_every_option():
    daten = [s for u in uebung_mit("gespraeche")["level"] for s in u["szenen"]]
    optionen = [o for s in daten for o in s["wahl"]["optionen"]]
    assert len(optionen) > 600 and all(o.get("bild") for o in optionen)


def test_two_options_of_a_step_with_the_same_picture_are_refused_and_phrases_and_directions_are_kept():
    inhalte = {**INHALTE, "bilder": {**BILDER, "left": "⬅️", "go": "🚶", "park": "🌳", "zoo": "🦁", "see you": "🔜", "see": "👀"}}
    gleich = gespraech_mit(a1={"optionen": [{"text": "Hello!=Hallo!", "ziel": "b1"}, {"text": "Hi!=Hi!", "ziel": "b1"}]})
    assert any("a1': two options have the same picture" in m
               for m in validate_menu(gespraech_menu(), DOCS, VOCAB, inhalte, {"d": gleich}))
    # a phrase wins over its single words ("see you" is not "see"), and a left arrow never falls off the end
    assert antwort_bild({"text": "Bye!=Tschüss! See=Bis you!=bald!"}, inhalte["bilder"]) == "👋 🔜"
    assert antwort_bild({"text": "I=Ich can=kann see=sehen it.=es."}, inhalte["bilder"]) == "👀"
    lang = {"text": "Go=Geh to=zum the=den zoo,=Zoo, park,=Park, left.=links. hello=hallo hi=hi"}
    assert antwort_bild(lang, inhalte["bilder"]).endswith("⬅️") and len(antwort_bild(lang, inhalte["bilder"]).split()) == 4


def gespraech_mit(**aenderung):
    g = copy.deepcopy(GESPRAECH)
    for sid, neu in aenderung.items():
        schritt = next(x for x in g["schritte"] if x["id"] == sid)
        schritt.update(neu)
    return g


@pytest.mark.parametrize("g,fehler", [
    (gespraech_mit(b1={"rolle": "A"}), "the roles take turns"),
    (gespraech_mit(a1={"rolle": "B"}, b1={"rolle": "A"}, a2={"rolle": "B"}), "starts with role A"),
    (gespraech_mit(a2={"optionen": [{"text": "OK.=OK."}]}), "needs 2–3 'optionen'"),
    (gespraech_mit(a2={"optionen": [{"text": "OK.=OK.", "ziel": "a1"}, {"text": "No.=Nein."}]}), "has the same role"),
    (gespraech_mit(b1={"optionen": [{"text": "Hi!=Hi!", "ziel": "x"}, {"text": "Bye!=Tschüss!"}]}), "unknown step 'x'"),
    (gespraech_mit(b1={"optionen": [{"text": "Hi!=", "ziel": "a2"}, {"text": "Bye!=Tschüss!"}]}), "incomplete token"),
    ({**GESPRAECH, "rollen": {"A": "👧"}}, "'rollen' gives A and B a picture"),
    ({**GESPRAECH, "schritte": [*GESPRAECH["schritte"], {"id": "b9", "rolle": "B", "optionen": [{"text": "Hi!=Hi!"}, {"text": "Bye!=Tschüss!"}]}]},
     "step 'b9' cannot be reached"),
])
def test_conversation_faults_are_reported(g, fehler):
    meldungen = validate_menu(gespraech_menu(), DOCS, VOCAB, INHALTE, {"d": g})
    assert any(fehler in m for m in meldungen), meldungen


def test_a_conversation_running_in_a_circle_is_refused():
    kreis = copy.deepcopy(GESPRAECH)
    kreis["schritte"][2]["optionen"][0] = {"text": "Hi!=Hi!", "ziel": "b1"}
    assert any("runs in a circle" in m for m in validate_menu(gespraech_menu(), DOCS, VOCAB, INHALTE, {"d": kreis}))
    assert validate_menu(menu_mit({"id": "g", "name": "G", "art": "gespraech", "level": [{"gespraech": "nope"}]}),
                         DOCS, VOCAB, INHALTE, {}) == ["app exercise 'g': no conversation data/app/gespraeche/nope.json"]


def test_real_conversations_two_roles_in_turn_every_way_ends():
    levels = uebung_mit("gespraeche")["level"]
    assert [lv["name"] for lv in levels][:2] == ["Hello!", "Do you like it?"]
    for level in levels:
        assert level["art"] == "geschichte" and level["verb"] == "spricht" and set(level["rollen"]) == {"A", "B"}
        szenen = {s["id"]: s for s in level["szenen"]}
        assert all(s["karten"] == [] and "wahl" in s and s["rolle"] in ("A", "B") for s in szenen.values())

        def laengen(sid, n=1):
            s = szenen[sid]
            for o in s["wahl"]["optionen"]:
                if "ziel" in o:
                    assert szenen[o["ziel"]]["rolle"] != s["rolle"]  # the roles take turns
                    yield from laengen(o["ziel"], n + 1)
                else:
                    yield n

        alle = list(laengen(level["start"]))
        # The first eight are full conversations (6–10 lines a way); the practice ones (asking for help,
        # buying something) have short ways too: a way is at least 3 lines.
        untere = 6 if levels.index(level) < 8 else 3
        assert untere <= min(alle) and max(alle) <= 10, (level["name"], min(alle), max(alle))


def test_practice_conversations_for_asking_and_ordering_exist_and_use_the_help_sentences():
    levels = {lv["name"]: lv for lv in uebung_mit("gespraeche")["level"]}
    assert list(levels)[-2:] == ["Sorry? Slowly, please.", "How much is it?"]
    # Regression of the aim: every way of the help conversation can ask „Slowly, please.“ and the shop can ask a price.
    def zeilen(level):
        return {"".join(t["en"] + " " for t in o["zeile"]["tokens"]).strip()
                for s in level["szenen"] for o in s["wahl"]["optionen"]}
    assert any("Slowly" in z for z in zeilen(levels["Sorry? Slowly, please."]))
    assert any(z.startswith("How much is") for z in zeilen(levels["How much is it?"]))


def test_a_story_and_a_conversation_of_the_same_name_are_refused(tmp_path):
    # Regression: one name space for both folders — the conversation silently replaced the story.
    for ordner in ("geschichten", "gespraeche"):
        (tmp_path / ordner).mkdir()
        (tmp_path / ordner / "gleich.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError, match="both named 'gleich'"):
        load_geschichten(tmp_path)
    (tmp_path / "gespraeche" / "gleich.json").rename(tmp_path / "gespraeche" / "anders.json")
    assert sorted(load_geschichten(tmp_path)) == ["anders", "gleich"]


def test_tabu_without_any_help_shows_only_word_and_picture():
    """The highest Tabu level: neither sentences nor helper words — the word is explained freely."""
    menu = menu_mit(eintrag("erklaeren", datei="probe", hilfen=False))
    assert validate_menu(menu, DOCS, VOCAB, {"probe": {"karten": [KARTE]}}) == []
    karte = erklaerkarte(KARTE, saetze=0, hilfen=False)
    assert karte["bild"] == KARTE["bild"] and len(karte["zeilen"]) == 1 and karte["zeilen"][0]["gross"] is True


@pytest.mark.parametrize("key", ["emoji", "en", "de"])
@pytest.mark.parametrize("value", [None, "", " "], ids=["missing", "empty", "blank"])
def test_incomplete_word_of_a_set_only_the_app_uses_is_reported(key, value):
    """The build stopped with a bare KeyError, or an empty German word made a card without German."""
    vocab = copy.deepcopy(VOCAB)
    if value is None:
        del vocab["ESSEN"]["items"][1][key]
    else:
        vocab["ESSEN"]["items"][1][key] = value
    assert validate_menu(MENU, DOCS, vocab, INHALTE, GESCHICHTEN) == [
        "vocabulary set 'ESSEN', entry 2: needs 'emoji', 'en' and 'de'"]


@pytest.mark.parametrize("items", [None, [], "bread"], ids=["missing", "empty", "text"])
def test_a_set_without_a_word_list_is_reported(items):
    vocab = {**VOCAB, "ESSEN": {**VOCAB["ESSEN"], "items": items}}
    assert validate_menu(MENU, DOCS, vocab, INHALTE, GESCHICHTEN) == ["vocabulary set 'ESSEN': needs a list 'items'"]


@pytest.mark.parametrize("value", [None, 5, ["bread"]], ids=["none", "number", "list"])
def test_a_set_word_with_a_non_text_english_is_reported_for_a_three_period_lesson(value):
    """`.lower()` ran on the 'en' of every word before its type was checked: AttributeError, not a message."""
    vocab = copy.deepcopy(VOCAB)
    vocab["ZUHAUSE"]["items"][7]["en"] = value
    menu = copy.deepcopy(MENU)
    fehler = validate_menu(menu, DOCS, vocab, INHALTE, GESCHICHTEN)
    assert "vocabulary set 'ZUHAUSE', entry 8: needs 'emoji', 'en' and 'de'" in fehler


def test_a_word_that_is_not_an_object_is_reported():
    vocab = {**VOCAB, "ESSEN": {**VOCAB["ESSEN"], "items": ["bread"]}}
    assert validate_menu(MENU, DOCS, vocab, INHALTE, GESCHICHTEN) == [
        "vocabulary set 'ESSEN', entry 1: needs 'emoji', 'en' and 'de'"]


# --- Zahlen und Preise (coins) ---

PREIS = {"modus": "ziehen", "muenzen": [100, 200], "von": 100, "bis": 500, "schritt": 100}


@pytest.mark.parametrize("pence,text", [
    (5, "five pence"), (50, "fifty pence"), (100, "one pound"), (105, "one pound five"), (200, "two pounds"),
    (250, "two pounds fifty"), (995, "nine pounds ninety-five"), (110, "one pound ten"),
])
def test_price_is_spoken_the_british_way(pence, text):
    assert preis_sprechen(pence) == text


def test_price_tasks_run_from_to_in_steps_with_what_is_spoken():
    assert preisaufgaben(PREIS) == [{"betrag": b, "sprechen": preis_sprechen(b)} for b in (100, 200, 300, 400, 500)]


def preis_menu(**stufe):
    return menu_mit({"id": "p", "name": "Preise", "art": "preise", "anzahl": 3, "level": [{"name": "L", **PREIS, **stufe}]})


def preis_level(**stufe):
    return erste(preis_menu(**stufe))["level"][0]


def test_price_level_holds_coins_mode_and_tasks_and_no_cards():
    level = preis_level()
    assert level["art"] == "muenzen" and level["verb"] == "legt" and level["modus"] == "ziehen"
    assert level["muenzen"] == [100, 200] and level["anzahl"] == 3
    assert [a["betrag"] for a in level["aufgaben"]] == [100, 200, 300, 400, 500]
    assert "karten" not in level


def test_price_modes_without_coins_have_their_own_verbs():
    assert preis_level(modus="zahl")["verb"] == "wählt" and preis_level(modus="sagen")["verb"] == "sagt"


@pytest.mark.parametrize("stufe,fehler", [
    ({"modus": "werfen"}, "'modus' is one of"),
    ({"muenzen": [3]}, "'muenzen' lists coins"),
    ({"muenzen": []}, "'muenzen' lists coins"),
    ({"von": 3}, "'von', 'bis' and 'schritt'"),
    ({"von": 600}, "'von', 'bis' and 'schritt'"),
    ({"schritt": 7}, "'von', 'bis' and 'schritt'"),
    ({"muenzen": [200], "von": 100}, "cannot be paid with these coins"),
    ({"muenzen": [5, 10], "von": 110, "bis": 120, "schritt": 5}, ""),
])
def test_price_faults_are_reported(stufe, fehler):
    meldungen = validate_menu(preis_menu(**stufe), DOCS, VOCAB, INHALTE)
    if fehler:
        assert any(fehler in m for m in meldungen), meldungen
    else:
        assert meldungen == []


def test_price_texts_are_read_aloud_so_they_get_their_mp3():
    texte = sprechtexte(app_daten(preis_menu(), DOCS, VOCAB, INHALTE))
    assert "two pounds" in texte and "five pounds" in texte
    assert level_zeilen(preis_level()) == [{"tokens": [], "sprechen": preis_sprechen(b)} for b in (100, 200, 300, 400, 500)]


def test_real_prices_climb_from_laying_to_saying_and_every_amount_is_paid_with_its_coins():
    levels = uebung_mit("preise")["level"]
    assert [lv["modus"] for lv in levels] == ["ziehen", "ziehen", "ziehen", "tippen", "zahl", "sagen"]
    assert all(lv["art"] == "muenzen" for lv in levels)
    assert all(a["sprechen"] == preis_sprechen(a["betrag"]) for lv in levels for a in lv["aufgaben"])


# --- Wörter in drei Schritten (three-period lesson) ---

def drei_menu(**stufe):
    return menu_mit({"id": "d", "name": "Drei", "art": "dreistufen", "level": [{"name": "L", "sets": ["START"], **stufe}]})


def test_three_period_level_holds_the_words_with_picture_and_what_is_said():
    level = erste(drei_menu())["level"][0]
    assert level["art"] == "begriffe" and level["verb"] == "übt" and level["anzahl"] == 3
    assert len(level["begriffe"]) == len(VOCAB["START"]["items"])
    erstes = level["begriffe"][0]
    assert erstes == {"en": "apple", "de": "Apfel", "bild": "🍎", "sprechen": "apple"}
    assert dreistufenwoerter(["START"], VOCAB) == level["begriffe"]


def test_three_period_lesson_leaves_out_words_a_picture_cannot_show():
    satz = {"id": "SATZ", "items": [{"en": "the", "de": "der", "bild": "👆"}, {"en": "is", "de": "ist", "bild": "🟰"}, {"en": "big", "de": "groß", "bild": "🐘"}]}
    assert [w["en"] for w in dreistufenwoerter(["SATZ"], {"SATZ": satz})] == ["big"]
    echt = [w["en"] for u in daten()["bereiche"] for x in u["uebungen"] if x["id"] == "dreistufen"
            for l in x["level"] for w in l["begriffe"]]
    assert echt and not {"the", "is", "am", "are", "a", "in", "it", "what", "where"} & set(echt)


def test_three_period_words_are_said_with_the_same_text_as_the_vocabulary_cards():
    # No new MP3: what is said here is exactly what the vocabulary exercise already has.
    gesprochen = {z["sprechen"] for u in daten()["bereiche"] for lv in u["uebungen"] if lv["id"] == "basis"
                  for l in lv["level"] for k in l["karten"] for z in k["zeilen"]}
    assert {w["sprechen"] for w in uebung_mit("dreistufen")["level"][-1]["begriffe"]} <= gesprochen


@pytest.mark.parametrize("stufe,fehler", [
    ({"sets": []}, "'sets' lists vocabulary sets"),
    ({"sets": ["GIBTSNICHT"]}, "unknown vocabulary set"),
    ({"anzahl": 4}, "'anzahl' is 3, 6, 9"),
    ({"anzahl": 0}, "'anzahl' is 3, 6, 9"),
    ({"anzahl": 60}, "'anzahl' is 3, 6, 9"),
])
def test_three_period_faults_are_reported(stufe, fehler):
    meldungen = validate_menu(drei_menu(**stufe), DOCS, VOCAB, INHALTE)
    assert any(fehler in m for m in meldungen), meldungen


def test_three_period_level_needs_three_words_of_different_pictures():
    # Three words but one picture: the lesson would build no group and jump to „Geschafft“.
    gleich = {"X": {"id": "X", "items": [{"en": w, "de": w, "bild": "🍎"} for w in ("a1", "b2", "c3")]}}
    menu = menu_mit({"id": "d", "name": "Drei", "art": "dreistufen", "level": [{"name": "L", "sets": ["X"]}]})
    meldungen = validate_menu(menu, DOCS, {**VOCAB, **gleich}, INHALTE)
    assert any("no three words with different pictures" in m for m in meldungen), meldungen
    assert not any("no three words" in m for m in validate_menu(drei_menu(), DOCS, VOCAB, INHALTE))


def test_three_period_words_need_no_new_clip_and_the_real_levels_follow_the_vocabulary_sets():
    levels = uebung_mit("dreistufen")["level"]
    assert [lv["name"] for lv in levels][:6] == ["Start-Wörter", "Satz-Wörter", "Schule", "Zuhause", "Essen", "Freizeit"]
    assert all(lv["art"] == "begriffe" for lv in levels)
    assert all("karten" not in lv for lv in levels)


# --- near-sets: words whose pictures both fit either heard word (house/home, drink/juice/water, …) ---

def test_near_sets_of_the_real_vocabulary_are_valid_and_carried_into_the_lesson_words():
    assert nah_fehler(VOCAB) == []  # every id on at least two words, lists of unique non-empty ids
    ids = {n for s in VOCAB.values() for i in s["items"] for n in i.get("nah", [])}
    assert {"haus", "getraenk", "heissgetraenk", "buch", "bad", "wetter", "kalt", "stift", "familie"} <= ids
    nah = {w["en"]: w.get("nah", []) for u in daten()["bereiche"] for x in u["uebungen"] if x["id"] == "dreistufen"
           for l in x["level"] for w in l["begriffe"]}
    assert set(nah["house"]) & set(nah["home"]) and set(nah["tea"]) & set(nah["coffee"])
    assert set(nah["drink"]) & set(nah["juice"]) & set(nah["water"]) & set(nah["milk"]) & set(nah["tea"]) & set(nah["coffee"])
    assert set(nah["game"]) & set(nah["video game"]) and set(nah["birthday"]) & set(nah["cake"])
    assert set(nah["hot"]) & set(nah["sun"]) and set(nah["meat"]) & set(nah["chicken"])
    assert not set(nah["house"]) & set(nah["kitchen"])


def _bildfamilie(emoji: str) -> str:
    """The emoji without variation selector, ZWJ, skin tones and gender signs: 👩‍🏫 and 🧑‍🏫 share one family."""
    ohne = {0xFE0F, 0x200D, 0x2640, 0x2642} | set(range(0x1F3FB, 0x1F400))
    return "".join(c for c in emoji if ord(c) not in ohne)


# Pictures that look alike to a child although they are different emoji (maintained by hand): each group of words
# must share a near-set id, else the three-period lesson may show them together although both fit.
BILD_AEHNLICH = [
    {"friend", "sister", "brother"},  # people holding hands or standing together
    {"morning", "sun"},  # sunrise and sun
    {"listen", "headphones", "music"},  # ear, headphones, note: all fit „zuhören“
    {"we", "they", "friend", "sister", "brother", "family"},  # several people together
    {"he", "child", "brother"}, {"she", "child", "sister"},  # a boy, a girl
    {"he", "dad", "grandpa"}, {"she", "mum", "grandma", "queen", "dance"},  # a man, a woman
    {"bag", "pencil case"},  # the pouch is a small bag
    {"egg", "kitchen"},  # the pan holds a fried egg
    {"clean", "soap", "toothbrush"},  # all fit „putzen“
    {"eat", "hungry"},  # empty plate and licking lips
    {"play", "game", "video game", "playground"}, {"play", "sport", "tennis", "basketball"},  # the football
    {"sport", "run", "skateboard"},
    {"music", "guitar"}, {"talk", "sing"},  # the speaking head also sings
    {"homework", "pencil", "pen", "write", "draw"},  # the sheet shows a pencil writing
    {"art", "picture"}, {"art", "paint", "draw"},
    {"cool", "cold"},  # „cool, kühl“ and the freezing face
    {"water", "rain"},  # a drop
    {"big", "elephant"}, {"big", "fish"},  # the whale is a big animal and looks like a fish
]


# Step 2 is heard only: a word that sounds like another English word (British) whose meaning stands on another
# word's picture (maintained by hand). The word must share a near-set id with each of those pictures' words.
GLEICHKLANG = {
    "I": {"see"},  # „eye“: the picture of „see“ is a pair of eyes
    "sun": {"he", "child"},  # „son“: the boy, the child
    "write": {"yes", "you", "your"},  # „right“: the tick, the hand pointing right
    "pear": {"friend", "sister", "brother", "they", "we"},  # „pair“: two people together
}


def test_look_alike_pictures_share_a_near_set_in_every_vocabulary_set():
    woerter = {i["en"]: i for s in VOCAB.values() for i in s["items"]}
    gruppen = [{en for en, i in woerter.items() if _bildfamilie(i["emoji"]) == fam}
               for fam in {_bildfamilie(i["emoji"]) for i in woerter.values()}]
    gruppen = [g for g in gruppen if len(g) > 1] + BILD_AEHNLICH
    fehler = []
    for g in gruppen:
        for a in sorted(g):
            for b in sorted(g):
                if a < b and woerter[a]["emoji"] != woerter[b]["emoji"] and not set(woerter[a].get("nah", ())) & set(woerter[b].get("nah", ())):
                    fehler.append(f"{a} {woerter[a]['emoji']} / {b} {woerter[b]['emoji']}")
    assert fehler == [], fehler


def test_words_that_sound_like_the_meaning_of_another_picture_share_a_near_set():
    woerter = {i["en"]: i for v in VOCAB.values() for i in v["items"]}
    fehler = [f"{wort} / {anderes} {woerter[anderes]['emoji']}"
              for wort, andere in GLEICHKLANG.items() for anderes in sorted(andere)
              if not set(woerter[wort].get("nah", ())) & set(woerter[anderes].get("nah", ()))]
    assert fehler == [], fehler


def test_near_set_faults_are_reported():
    def vocab(*nah):
        return {"X": {"items": [{"emoji": "🍎", "en": f"w{i}", "de": "x", **({"nah": n} if n is not None else {})}
                                for i, n in enumerate(nah)]}}
    assert nah_fehler(vocab(["a"], ["a", "b"], ["b"])) == []
    assert any("only one word" in m for m in nah_fehler(vocab(["a"], None)))
    assert any("unique near-set ids" in m for m in nah_fehler(vocab([], ["a"], ["a"])))
    assert any("unique near-set ids" in m for m in nah_fehler(vocab("a", ["a"], ["a"])))
    assert any("unique near-set ids" in m for m in nah_fehler(vocab(["a", "a"], ["a"])))
    assert any("unique near-set ids" in m for m in nah_fehler(vocab([" a"], ["a"], ["a"])))  # whitespace in an id


def test_three_period_level_needs_three_words_outside_one_near_set():
    store = {"X": {"id": "X", "items": [{"emoji": f"e{i}", "en": f"w{i}", "de": "x", "nah": ["s"]} for i in range(3)]}}
    menu = menu_mit({"id": "d", "name": "Drei", "art": "dreistufen", "level": [{"name": "L", "sets": ["X"]}]})
    assert any("no three words" in m for m in validate_menu(menu, DOCS, {**VOCAB, **store}, INHALTE))
    store["X"]["items"][2].pop("nah")
    store["X"]["items"].append({"emoji": "e9", "en": "w9", "de": "x"})
    assert not any("no three words" in m for m in validate_menu(menu, DOCS, {**VOCAB, **store}, INHALTE))


def test_three_period_group_needs_the_second_and_third_word_to_differ_too():
    # a differs from b and c, but b and c share a picture (or a near-set): no group of three exists.
    def meldungen(b, c):
        items = [{"emoji": "🍎", "en": "a1", "de": "x"}, {"en": "b2", "de": "x", **b}, {"en": "c3", "de": "x", **c}]
        menu = menu_mit({"id": "d", "name": "Drei", "art": "dreistufen", "level": [{"name": "L", "sets": ["X"]}]})
        return validate_menu(menu, DOCS, {**VOCAB, "X": {"id": "X", "items": items}}, INHALTE)
    assert any("no three words" in m for m in meldungen({"emoji": "🍌"}, {"emoji": "🍌"}))
    assert any("no three words" in m for m in meldungen({"emoji": "🍌", "nah": ["s"]}, {"emoji": "🍇", "nah": ["s"]}))
    assert not any("no three words" in m for m in meldungen({"emoji": "🍌"}, {"emoji": "🍇"}))


# English parts of a level name carry lang="en" in the app: the data says which ones (never a guess from " – ").
def test_name_teile_marks_english_parts_in_braces():
    assert name_teile("{Where is Bobo?} – mit 2 Entscheidungen") == (
        "Where is Bobo? – mit 2 Entscheidungen",
        [{"t": "Where is Bobo?", "en": True}, {"t": " – mit 2 Entscheidungen"}])
    assert name_teile("{Present} gegeben – {Past} und {Future}")[1][-1] == {"t": "Future", "en": True}
    assert name_teile("Zahlen 1 bis 5") == ("Zahlen 1 bis 5", [])


def test_level_names_of_stories_and_conversations_are_english_parts():
    for uebung in ("geschichten", "gespraeche"):
        for level in next(u for b in daten()["bereiche"]
                          for u in b["uebungen"] if u["id"] == uebung)["level"]:
            assert level["nameTeile"][0] == {"t": level["nameTeile"][0]["t"], "en": True}
            assert "".join(t["t"] for t in level["nameTeile"]) == level["name"]


def test_mixed_level_name_splits_english_title_from_german_suffix():
    stufen = next(u for b in daten()["bereiche"]
                  for u in b["uebungen"] if u["id"] == "geschichten")["level"]
    bobo = next(l for l in stufen if l["name"].startswith("Where is Bobo?"))
    assert bobo["name"] == "Where is Bobo? – mit 2 Entscheidungen"
    assert bobo["nameTeile"] == [{"t": "Where is Bobo?", "en": True}, {"t": " – mit 2 Entscheidungen"}]


def test_level_name_with_unclosed_brace_is_refused():
    menu = menu_mit({**lesen(), "level": [{"quelle": "day-at-the-zoo", "name": "{Zoo – kaputt"}]})
    assert any("braces" in f for f in validate_menu(menu, DOCS))


# --- validator guards: one failing input per guard, each with its own message (audit r37) ---

def story_fehler(story):
    return validate_menu(geschichte_menu(), DOCS, VOCAB, INHALTE, {"linear": LINEAR, "v": story})


def gespraech_fehler(g, bilder=None):
    inhalte = INHALTE if bilder is None else {**INHALTE, "bilder": bilder}
    return validate_menu(gespraech_menu(), DOCS, VOCAB, inhalte, {"d": g})


@pytest.mark.parametrize("story", ["nope", [], 5], ids=["text", "list", "number"])
def test_a_story_file_that_is_not_an_object_is_reported(story):
    assert story_fehler(story) == ["story 'v': not an object"]


@pytest.mark.parametrize("szenen", [[], "a", None], ids=["empty", "text", "missing"])
def test_a_story_without_a_list_of_scenes_is_reported(szenen):
    assert story_fehler({**VERZWEIGT, "szenen": szenen}) == ["story 'v': needs a list 'szenen'"]


@pytest.mark.parametrize("szene", ["a", {"zeilen": [{"text": "Hi"}]}, {"id": "Bad", "zeilen": [{"text": "Hi"}]},
                                   {"id": "", "zeilen": [{"text": "Hi"}]}, {"id": 5, "zeilen": [{"text": "Hi"}]}])
def test_a_story_scene_needs_a_simple_id(szene):
    story = {**VERZWEIGT, "szenen": [*VERZWEIGT["szenen"], szene]}
    assert story_fehler(story) == ["story 'v', scene 6: 'id' is lowercase a–z, 0–9 or -"]


def test_a_story_scene_id_used_twice_is_reported_once_and_the_copy_is_not_read():
    kopie = {"id": "d", "zeilen": []}  # read as a scene it would add „needs 'zeilen'“
    story = {**VERZWEIGT, "szenen": [*VERZWEIGT["szenen"], kopie]}
    assert story_fehler(story) == ["story 'v': scene id 'd' is used twice"]


def test_a_story_line_that_is_not_an_object_is_reported():
    assert story_fehler(kaputt(c={"zeilen": ["Hi", {"text": "Tom="}], "weiter": "e"})) == [
        "story 'v', scene 'c', line 1: not an object", "story 'v', scene 'c', line 2: incomplete token 'Tom=' in 'Tom='"]


@pytest.mark.parametrize("bild", [5, "", " ", None])
def test_a_story_line_picture_must_be_text(bild):
    assert story_fehler(kaputt(c={"zeilen": [{"text": "Hi", "bild": bild}], "weiter": "e"})) == [
        "story 'v', scene 'c', line 1: 'bild' is one picture (emoji)"]
    assert story_fehler(kaputt(c={"zeilen": [{"text": "Hi", "bild": "🐕"}], "weiter": "e"})) == []


def test_a_story_question_is_checked_as_decoded_text():
    wahl = {"frage": "What=", "optionen": VERZWEIGT["szenen"][0]["wahl"]["optionen"]}
    assert story_fehler(kaputt(a={"zeilen": [{"text": "Hi"}], "wahl": wahl})) == [
        "story 'v', scene 'a', question: incomplete token 'What=' in 'What='"]


@pytest.mark.parametrize("option", [{"text": "Hi!=Hi!"}, {"text": "Hi!=Hi!", "ziel": ""}, "Hi", None],
                         ids=["no ziel", "blank ziel", "text", "none"])
def test_a_story_option_needs_text_and_target(option):
    optionen = [VERZWEIGT["szenen"][0]["wahl"]["optionen"][0], option]
    assert story_fehler(kaputt(a={"zeilen": [{"text": "Hi"}], "wahl": {"frage": "Hm?", "optionen": optionen}})) == [
        "story 'v', scene 'a', option 2: needs 'text' and 'ziel'"]


def test_a_story_option_text_is_checked_as_decoded_text():
    optionen = [VERZWEIGT["szenen"][0]["wahl"]["optionen"][0], {"text": "Ja.=", "ziel": "c"}]
    assert story_fehler(kaputt(a={"zeilen": [{"text": "Hi"}], "wahl": {"frage": "Hm?", "optionen": optionen}})) == [
        "story 'v', scene 'a', option 2: incomplete token 'Ja.=' in 'Ja.='"]


@pytest.mark.parametrize("weiter", ["", " ", 5])
def test_a_story_scene_must_name_the_next_scene(weiter):
    assert story_fehler(kaputt(b={"zeilen": [{"text": "Hi"}], "weiter": weiter})) == [
        "story 'v', scene 'b': 'weiter' names a scene"]


@pytest.mark.parametrize("g", ["nope", [], 5], ids=["text", "list", "number"])
def test_a_conversation_file_that_is_not_an_object_is_reported(g):
    assert gespraech_fehler(g) == ["conversation 'd': not an object"]


@pytest.mark.parametrize("schritte", [[], "a1", None], ids=["empty", "text", "missing"])
def test_a_conversation_without_a_list_of_steps_is_reported(schritte):
    assert gespraech_fehler({**GESPRAECH, "schritte": schritte}) == ["conversation 'd': needs a list 'schritte'"]


@pytest.mark.parametrize("schritt", ["a", {"rolle": "B"}, {"id": "Bad", "rolle": "B"}, {"id": "", "rolle": "B"}, {"id": 5}])
def test_a_conversation_step_needs_a_simple_id(schritt):
    g = {**GESPRAECH, "schritte": [*GESPRAECH["schritte"], schritt]}
    assert gespraech_fehler(g) == ["conversation 'd', step 4: 'id' is lowercase a–z, 0–9 or -"]


def test_a_conversation_step_id_used_twice_is_reported_once_and_the_copy_is_not_read():
    kopie = {"id": "a2", "rolle": "C", "optionen": []}  # read as a step it would add two more faults
    g = {**GESPRAECH, "schritte": [*GESPRAECH["schritte"], kopie]}
    assert gespraech_fehler(g) == ["conversation 'd': step id 'a2' is used twice"]


@pytest.mark.parametrize("rolle", ["C", "a", None, ""])
def test_a_conversation_step_belongs_to_role_a_or_b(rolle):
    assert gespraech_fehler(gespraech_mit(a2={"rolle": rolle})) == ["conversation 'd', step 'a2': 'rolle' is A or B"]


@pytest.mark.parametrize("optionen", [None, "text"], ids=["missing", "text"])
def test_a_conversation_step_without_options_stops_at_its_own_message(optionen):
    assert gespraech_fehler(gespraech_mit(a2={"optionen": optionen})) == [
        "conversation 'd', step 'a2': needs 2–3 'optionen'"]


@pytest.mark.parametrize("option", ["Hi", None, {"text": "Hi!=Hi!", "ziel": ""}, {"text": "Hi!=Hi!", "ziel": 5}],
                         ids=["text", "none", "blank ziel", "number ziel"])
def test_a_conversation_option_is_an_object_with_text_and_maybe_a_target(option):
    optionen = [{"text": "I=Ich am=bin fine.=gut."}, option]
    assert gespraech_fehler(gespraech_mit(a2={"optionen": optionen})) == [
        "conversation 'd', step 'a2', option 2: needs 'text' and maybe 'ziel'"]


@pytest.mark.parametrize("bild", [5, "", " ", None])
def test_a_conversation_option_picture_must_be_text(bild):
    optionen = [{"text": "I=Ich am=bin fine.=gut.", "bild": bild}, {"text": "I=Ich am=bin tired.=müde."}]
    assert gespraech_fehler(gespraech_mit(a2={"optionen": optionen})) == [
        "conversation 'd', step 'a2', option 1: 'bild' is a text"]


@pytest.mark.parametrize("start", ["zz", None, ""])
def test_a_conversation_start_must_name_a_step_instead_of_crashing(start):
    """Without the check the next line looked the start up and raised a KeyError."""
    assert gespraech_fehler({**GESPRAECH, "start": start}) == ["conversation 'd': 'start' names a step"]


def test_a_fault_in_a_conversation_step_stops_before_the_start_is_read():
    # a fault of the options stops before the start is read: one message, not a second one about the start
    g = {**gespraech_mit(a2={"rolle": "C"}), "start": "zz"}
    assert gespraech_fehler(g) == ["conversation 'd', step 'a2': 'rolle' is A or B"]


INHALTE_STUFE = {"probe": {
    "woerter": [{"en": "sad", "de": "traurig", "bild": "😢"}],
    "weil": [{"text": "I=Ich am=bin sad.=traurig."}],
    "fragen": [{"frage": "Are=Bist you=du sad?=traurig?", "antwort": "No.=Nein."}],
    "verben": [{"de": "gehen", "formen": ["go", "went", "gone"]}],
    "karten": [KARTE],
}}


def stufe_fehler(art, **stufe):
    return validate_menu(menu_mit({"id": "x", "name": "X", "art": art, "datei": "probe", **stufe}), DOCS, VOCAB, INHALTE_STUFE)


@pytest.mark.parametrize("art,stufe", [
    ("vokabeln", {"sets": ["START"]}), ("verben", {"liste": "verben"}), ("erklaeren", {}),
    ("wortliste", {"liste": "woerter"}), ("satzliste", {"liste": "weil"}), ("dialog", {"liste": "fragen"})])
@pytest.mark.parametrize("mischen", ["ja", 1, None])
def test_shuffling_is_true_or_false_for_every_kind_of_list(art, stufe, mischen):
    assert stufe_fehler(art, mischen=mischen, **stufe) == ["app exercise 'x': 'mischen' is true or false"]
    assert stufe_fehler(art, mischen=False, **stufe) == []


@pytest.mark.parametrize("sets", [None, [], "START"], ids=["missing", "empty", "text"])
def test_vocabulary_needs_a_list_of_sets(sets):
    assert stufe_fehler("vokabeln", sets=sets) == ["app exercise 'x': 'sets' lists vocabulary sets"]


@pytest.mark.parametrize("saetze", [7, -1, 1.5, "2", True])
def test_tabu_sentence_count_is_a_whole_number(saetze):
    assert stufe_fehler("erklaeren", saetze=saetze) == ["app exercise 'x': 'saetze' is a whole number 0–6"]


@pytest.mark.parametrize("hilfen", ["ja", 1, None])
def test_tabu_helper_words_are_true_or_false(hilfen):
    assert stufe_fehler("erklaeren", hilfen=hilfen) == ["app exercise 'x': 'hilfen' is true or false"]


def test_tenses_german_is_true_or_false():
    inhalte = {"probe": {"saetze": [SATZ]}}
    menu = menu_mit(eintrag("zeitformen", datei="probe", deutsch="ja"))
    assert validate_menu(menu, DOCS, VOCAB, inhalte) == ["app exercise 'x': 'deutsch' is true or false"]
    assert validate_menu(menu_mit(eintrag("zeitformen", datei="probe", deutsch=False)), DOCS, VOCAB, inhalte) == []


@pytest.mark.parametrize("art,liste,schluessel,wert,fehler", [
    ("wortliste", "woerter", "richtung", "hin", "'richtung' is en-de or de-en"),
    ("satzliste", "weil", "verdecken", "beide", "'verdecken' is en or de"),
    ("dialog", "fragen", "verdecken", "frage", "'verdecken' is antwort"),
    ("dialog", "fragen", "verdecken", "en", "'verdecken' is antwort"),
])
def test_a_list_exercise_checks_the_setting_of_its_own_kind(art, liste, schluessel, wert, fehler):
    assert stufe_fehler(art, liste=liste, **{schluessel: wert}) == [f"app exercise 'x': {fehler}"]


def test_each_list_kind_takes_its_own_settings_only():
    assert stufe_fehler("wortliste", liste="woerter", richtung="de-en") == []
    assert stufe_fehler("satzliste", liste="weil", verdecken="de") == []
    assert stufe_fehler("dialog", liste="fragen", verdecken="antwort") == []
    # the settings of another kind are not read: a conversation list is not checked for a direction
    assert stufe_fehler("dialog", liste="fragen", richtung="hin") == []
    assert stufe_fehler("satzliste", liste="weil", richtung="hin") == []


@pytest.mark.parametrize("art,liste", [("wortliste", "woerter"), ("satzliste", "weil"), ("dialog", "fragen"),
                                       ("verben", "verben")])
def test_a_list_entry_that_is_not_an_object_is_reported(art, liste):
    inhalte = {"probe": {liste: ["sad"]}}
    assert validate_menu(menu_mit(eintrag(art, datei="probe", liste=liste)), DOCS, VOCAB, inhalte) == [
        f"data/app/probe.json '{liste}', entry 1: not an object"]


def test_a_tabu_card_needs_word_german_and_picture():
    for fehlt in ("wort", "de", "bild"):
        karte = {k: v for k, v in KARTE.items() if k != fehlt}
        meldungen = validate_menu(menu_mit(eintrag("erklaeren", datei="probe")), DOCS, VOCAB, {"probe": {"karten": [karte]}})
        assert meldungen == ["data/app/probe.json 'karten', entry 1: needs 'wort', 'de' and 'bild'"]


def test_a_writing_exercise_without_its_file_is_reported():
    assert validate_menu(menu_mit(eintrag("schreiben", datei="fehlt", sets=["START"])), DOCS, VOCAB, {}) == [
        "app exercise 'x': no file data/app/fehlt.json"]
    assert validate_menu(menu_mit(eintrag("schreiben", datei="probe", sets=["START"])), DOCS, VOCAB,
                         {"probe": ["kein", "Objekt"]}) == ["app exercise 'x': no file data/app/probe.json"]


def test_three_period_group_needs_three_words_that_all_differ_pairwise():
    # a and b share a picture, c differs from both: there are still only two kinds of word
    def meldungen(items, **stufe):
        menu = menu_mit({"id": "d", "name": "Drei", "art": "dreistufen", "level": [{"name": "L", "sets": ["X"], **stufe}]})
        return validate_menu(menu, DOCS, {**VOCAB, "X": {"id": "X", "items": items}}, INHALTE)
    wort = lambda n, emoji: {"emoji": emoji, "en": f"w{n}", "de": "x"}
    assert meldungen([wort(1, "🍎"), wort(2, "🍎"), wort(3, "🍌")]) == [
        "app exercise 'd': no three words with different pictures and different words (the lesson would be empty)"]
    assert meldungen([wort(1, "🍎"), wort(2, "🍇"), wort(3, "🍌")]) == []
    # fewer words than one lesson of `anzahl` asks for
    assert meldungen([wort(i, f"e{i}") for i in range(4)], anzahl=6) == ["app exercise 'd': the sets have fewer than 6 words"]
    assert meldungen([wort(i, f"e{i}") for i in range(6)], anzahl=6) == []


def test_an_exercise_without_a_name_is_reported_unless_it_is_a_single_reading_level():
    assert validate_menu(menu_mit({"id": "x", "art": "rechnen", "rechenart": "mal", "a": [2, 4], "b": [2, 4], "anzahl": 5}),
                         DOCS) == ["app exercise 'x': needs 'name'"]
    assert validate_menu(menu_mit({"id": "x", "level": [{"quelle": "day-at-the-zoo"}, {"quelle": "day-at-the-zoo"}]}),
                         DOCS) == ["app exercise 'x': needs 'name'"]
    assert validate_menu(menu_mit({"id": "x", "quelle": "day-at-the-zoo"}), DOCS) == []


@pytest.mark.parametrize("name", ["", "   ", 5])
def test_a_level_name_that_is_present_must_be_a_text(name):
    level = [{"quelle": "day-at-the-zoo"}, {"quelle": "day-at-the-zoo", "name": name}]
    assert validate_menu(menu_mit({"id": "x", "name": "X", "level": level}), DOCS) == [
        "app exercise 'x', level 2: 'name' is a non-empty text"]


def test_a_broken_level_list_is_reported_before_the_name():
    assert validate_menu(menu_mit({"id": "x", "level": "gibts-nicht"}), DOCS, VOCAB, INHALTE) == [
        "app exercise 'x': no level list 'gibts-nicht' in data/app/level.json"]


@pytest.mark.parametrize("bereich", [{"id": "b", "uebungen": [lesen()]}, {"id": "b", "name": "B", "uebungen": []},
                                     {"id": "b", "name": "B"}, {"id": "b", "name": "", "uebungen": [lesen()]}])
def test_an_area_needs_a_name_and_exercises(bereich):
    meldungen = validate_menu({"titel": "T", "bereiche": [bereich]}, DOCS)
    assert "app area 'b': needs 'name' and 'uebungen'" in meldungen


def test_a_refusal_with_a_comma_after_not_is_no_refusal_of_what_follows():
    """„I am not, thank you.“ leaves the picture of „I like dogs“ with its own ❌ only where a refusal governs it."""
    bilder = {"not": "❌", "thank": "🙏", "dog": "🐶"}
    assert antwort_bild({"text": "I=Ich am=bin not,=nicht thank=danke you.=du. I=Ich like=mag dog.=Hund."}, bilder) == "❌ 🙏 🐶"
    assert antwort_bild({"text": "No,=Nein, I=Ich like=mag dog.=Hund."}, bilder | {"no": "❌"}) == "🐶"


@pytest.mark.parametrize("bilder", [None, {}])
def test_without_any_known_pictures_an_option_has_none_and_nothing_crashes(bilder):
    """`inhalte.get("bilder")` is None when data/app/bilder.json is missing; a lookup in it raised an AttributeError."""
    assert antwort_bild({"text": "Hello!=Hallo!"}, bilder) == ""
    assert antwort_bild({"text": "Hello!=Hallo!", "bild": "👋"}, bilder) == "👋"
    assert "bild" not in gespraech_daten(GESPRAECH)["szenen"][1]["wahl"]["optionen"][0]
    assert gespraech_daten(GESPRAECH, bilder)["szenen"][0]["wahl"]["optionen"][1]["bild"] == "🙂"


def test_a_short_refusal_keeps_its_cross_when_the_statement_after_it_is_negated_too():
    """„No, I do not like dogs.“ is no refusal followed by an affirmed statement: both negations stay."""
    bilder = {"no": "🚫", "not": "❌", "dog": "🐶", "like": "👍"}
    assert antwort_bild({"text": "No,=Nein, I=Ich do=tue not=nicht like=mag dog.=Hund."}, bilder) == "🚫 ❌ 👍 🐶"
    assert antwort_bild({"text": "No,=Nein, I=Ich like=mag dog.=Hund."}, bilder) == "👍 🐶"


# --- numeric limits of the validators, pinned at both sides of each boundary ---


def schreib_fehler(figuren):
    menu = menu_mit(eintrag("schreiben", datei="probe", sets=[], hilfen="keine"))
    return validate_menu(menu, DOCS, VOCAB, {"probe": {**SCHREIBEN, "figuren": figuren}})


FIGUREN_FEHLER = ["data/app/probe.json: 'figuren' lists 1–12 characters with 'name' (≤ 20) and 'bild'"]


def figuren(n):
    return [{"name": f"Figur{i}", "bild": "🙂"} for i in range(n)]


def test_a_character_name_is_at_most_twenty_characters():
    assert schreib_fehler([{"name": "x" * 20, "bild": "👧"}]) == []
    assert schreib_fehler([{"name": "x" * 21, "bild": "👧"}]) == FIGUREN_FEHLER
    assert schreib_fehler([{"name": "Mia", "bild": "👧"}, {"name": "x" * 50, "bild": "🐶"}]) == FIGUREN_FEHLER


def test_a_writing_story_has_one_to_twelve_characters():
    assert schreib_fehler(figuren(1)) == []
    assert schreib_fehler(figuren(12)) == []
    assert schreib_fehler(figuren(13)) == FIGUREN_FEHLER
    assert schreib_fehler([]) == FIGUREN_FEHLER
    assert schreib_fehler([{"name": "Mia"}]) == FIGUREN_FEHLER  # a picture is needed


def tabu_fehler(hilfen):
    karte = {**KARTE, "hilfen": hilfen}
    menu = menu_mit(eintrag("erklaeren", datei="probe"))
    return validate_menu(menu, DOCS, VOCAB, {"probe": {"karten": [karte]}})


def test_a_tabu_card_has_one_to_twelve_helper_words():
    wort = [{"en": f"help{i}", "de": f"Hilfe{i}"} for i in range(13)]
    fehler = ["data/app/probe.json 'karten', entry 1: needs 1–12 'hilfen' with 'en' and 'de'"]
    assert tabu_fehler(wort[:1]) == [] and tabu_fehler(wort[:12]) == []
    assert tabu_fehler(wort) == fehler and tabu_fehler([]) == fehler


def test_a_conversation_step_has_two_to_three_options():
    option = {"text": "I=Ich am=bin fine.=gut."}
    fehler = ["conversation 'd', step 'a2': needs 2–3 'optionen'"]
    assert gespraech_fehler(gespraech_mit(a2={"optionen": [option] * 4})) == fehler
    assert gespraech_fehler(gespraech_mit(a2={"optionen": [option]})) == fehler
    assert fehler[0] not in gespraech_fehler(gespraech_mit(a2={"optionen": [option] * 3}))
    assert fehler[0] not in gespraech_fehler(gespraech_mit(a2={"optionen": [option] * 2}))


def test_a_story_choice_has_two_to_three_options():
    gut = VERZWEIGT["szenen"][0]["wahl"]["optionen"][0]
    fehler = ["story 'v', scene 'a': 'wahl' needs 'frage' and 2–3 'optionen'"]
    for anzahl in (1, 4):
        wahl = {"frage": "Hm?", "optionen": [gut] * anzahl}
        assert story_fehler(kaputt(a={"zeilen": [{"text": "Hi=Hi"}], "wahl": wahl})) == fehler
    for anzahl in (2, 3):
        wahl = {"frage": "Hm?", "optionen": [gut] * anzahl}
        assert fehler[0] not in story_fehler(kaputt(a={"zeilen": [{"text": "Hi=Hi"}], "wahl": wahl}))


PREIS_GRENZEN = "'von', 'bis' and 'schritt' are pence, multiples of 5, 5–2000, von <= bis"


@pytest.mark.parametrize("stufe", [{"von": 0}, {"von": 0, "bis": 0}, {"schritt": 0}, {"bis": 2005}, {"von": 2005, "bis": 2005}])
def test_price_pence_stay_within_five_to_two_thousand(stufe):
    assert validate_menu(preis_menu(modus="zahl", **stufe), DOCS, VOCAB, INHALTE) == [
        f"app exercise 'p': {PREIS_GRENZEN}"]


def test_price_pence_boundaries_are_valid():
    assert validate_menu(preis_menu(modus="zahl", von=5, bis=5, schritt=5), DOCS, VOCAB, INHALTE) == []
    assert validate_menu(preis_menu(modus="zahl", von=2000, bis=2000, schritt=2000), DOCS, VOCAB, INHALTE) == []


@pytest.mark.parametrize("muenzen", [[3], [100, 3], [5, 1000], [1], "100", 100, None])
def test_every_price_coin_must_be_a_known_coin(muenzen):
    meldungen = validate_menu(preis_menu(muenzen=muenzen), DOCS, VOCAB, INHALTE)
    assert meldungen == ["app exercise 'p': 'muenzen' lists coins in pence from 5, 10, 20, 50, 100, 200"]


def test_every_known_price_coin_is_accepted():
    assert validate_menu(preis_menu(muenzen=[5, 10, 20, 50, 100, 200], von=5, bis=100, schritt=5), DOCS, VOCAB, INHALTE) == []


def rechnen_fehler(**stufe):
    ohne_b = {k: v for k, v in rechnen().items() if k != "b"}
    return validate_menu(menu_mit({**ohne_b, **stufe}), DOCS)


REIHEN = "app exercise 'e': 'reihen' lists different times-table rows 1–10"


@pytest.mark.parametrize("reihen", [[11], [2, 11], [0], [], "2", [2, 2], [True]])
def test_times_table_rows_are_one_to_ten_and_different(reihen):
    assert rechnen_fehler(reihen=reihen) == [REIHEN]


def test_times_table_rows_up_to_ten_are_valid():
    assert rechnen_fehler(reihen=[1, 10]) == []
    assert rechnen_fehler(reihen=[10]) == []


@pytest.mark.parametrize("key", ["min", "max"])
def test_rechnen_min_and_max_are_whole_numbers_up_to_a_thousand(key):
    fehler = [f"app exercise 'e': '{key}' is a whole number 0–1000"]
    assert validate_menu(menu_mit(rechnen("plus", **{key: 1001})), DOCS) == fehler
    assert validate_menu(menu_mit(rechnen("plus", **{key: -1})), DOCS) == fehler
    assert fehler[0] not in validate_menu(menu_mit(rechnen("plus", **{key: 1000})), DOCS)


@pytest.mark.parametrize("verboten", [13, -1, 1.5, "viele", True])
def test_tabu_forbidden_words_are_a_number_up_to_twelve_or_haelfte_or_alle(verboten):
    assert stufe_fehler("erklaeren", verboten=verboten) == ["app exercise 'x': 'verboten' is a number, haelfte or alle"]


@pytest.mark.parametrize("verboten", [0, 1, 12, "haelfte", "alle"])
def test_tabu_forbidden_words_that_are_allowed(verboten):
    assert stufe_fehler("erklaeren", verboten=verboten) == []


def test_a_sentence_card_without_picture_has_no_picture_key():
    assert satzkarte("Hi=Hallo", None) == {"zeilen": [satzzeile("Hi=Hallo", None)]}
    assert "bild" not in satzkarte("Hi=Hallo", "")
    assert satzkarte("Hi=Hallo", "👋")["bild"] == "👋"
    assert all("bild" not in k for k in geschichte_daten(LINEAR_OHNE_BILD)["karten"])


LINEAR_OHNE_BILD = {"titel": "A=Ein Test=Test", "start": "a", "szenen": [{"id": "a", "zeilen": [{"text": "Mia=Mia runs.=rennt."}]}]}


@pytest.mark.parametrize("blank", ["", "   "])
def test_a_blank_menu_title_or_area_name_is_refused(blank):
    """' ' passed `not menu.get('titel')` and the wheel showed an empty label."""
    menu = menu_mit(lesen())
    menu["titel"] = blank
    assert "app: missing 'titel'" in validate_menu(menu, DOCS)
    menu = menu_mit(lesen())
    menu["bereiche"][0]["name"] = blank
    assert "app area 'b': needs 'name' and 'uebungen'" in validate_menu(menu, DOCS)


@pytest.mark.parametrize("blank", ["", "   "])
def test_a_given_name_of_a_single_reading_exercise_must_not_be_blank(blank):
    """The name may be left out (the story's title is used), but "   " shipped as the wheel label."""
    assert validate_menu(menu_mit({**lesen(), "name": blank}), DOCS) == [
        "app exercise 'zoo': 'name' is a non-empty text"]


@pytest.mark.parametrize("name", ["{ }", "{ } ", "{  }{ }"])
def test_a_level_name_of_only_braces_and_spaces_is_refused(name):
    """'{ }' passed the text and brace checks; without its braces the label was ' '."""
    menu = menu_mit({"id": "e", "name": "Mal", "level": [rechnen(name=name), rechnen(name="Zwei")]})
    assert "app exercise 'e', level 1: 'name' is a non-empty text" in validate_menu(menu, DOCS)


@pytest.mark.parametrize("en", ["…", "–", "?", "\u200b"])
def test_a_set_word_without_a_letter_is_reported(en):
    """`wort_text` of „…“ is None, so the card had no `wort`: build.py stopped with a bare KeyError 'wort'."""
    vocab = copy.deepcopy(VOCAB)
    vocab["ESSEN"]["items"][0]["en"] = en
    assert validate_menu(MENU, DOCS, vocab, INHALTE, GESCHICHTEN) == [
        "vocabulary set 'ESSEN', entry 1: 'en' needs a letter"]


@pytest.mark.parametrize("en", ["…", "–", "?", "\u200b"])
def test_a_tabu_or_word_list_word_without_a_letter_is_reported(en):
    tabu = {"karten": [{"wort": en, "de": "Katze", "bild": "🐱", "hilfen": [{"en": "pet", "de": "Haustier"}]}]}
    assert validate_menu(menu_mit(eintrag("erklaeren", datei="probe")), DOCS, VOCAB, {"probe": tabu}) == [
        "data/app/probe.json 'karten', entry 1: 'wort' needs a letter"]
    liste = {"woerter": [{"en": en, "de": "Katze", "bild": "🐱"}]}
    menu = menu_mit(eintrag("wortliste", datei="probe", liste="woerter"))
    assert validate_menu(menu, DOCS, VOCAB, {"probe": liste}) == ["data/app/probe.json 'woerter', entry 1: 'en' needs a letter"]


def test_a_mistyped_level_setting_is_reported():
    """„verdeckt“ for „verdecken“ was ignored: the answer to be said stood open on the card."""
    menu = menu_mit({"id": "x", "name": "X", "level": [{"name": "A", "quelle": "feelings", "verdeckt": "en"}]})
    fehler = validate_menu(menu, DOCS, VOCAB)
    assert len(fehler) == 1 and fehler[0].startswith("app exercise 'x': unknown field 'verdeckt' (allowed: ")
    # an exercise's own setting is the default of all its levels: told once
    fehler = validate_menu(menu_mit(rechnen("plus", anzal=5, level=[{"name": "A"}, {"name": "B"}])), DOCS, VOCAB)
    assert len(fehler) == 1 and fehler[0].startswith("app exercise 'e': unknown field 'anzal' (allowed: ")


def _objekte(node, pfad=()):
    """Every object in the data with its path."""
    if isinstance(node, dict):
        yield pfad, node
    for key, wert in node.items() if isinstance(node, dict) else enumerate(node) if isinstance(node, list) else ():
        yield from _objekte(wert, (*pfad, key))


def test_no_object_of_the_app_data_takes_an_unknown_field():
    """Every kind of object, by its path without the list positions: one mistyped field is reported."""
    alles = copy.deepcopy({"menu": MENU, "vocab": VOCAB, "inhalte": INHALTE, "geschichten": GESCHICHTEN})
    # Not objects with fields: files by name, words by their picture, and lists by a name of their own.
    frei = {("vocab",), ("geschichten",), ("inhalte",), ("inhalte", "bilder"),
            *(("inhalte", datei) for datei in ("level", "gefuehle", "verben", "erklaeren", "zeitformen"))}
    felder: dict[tuple, str] = {}
    for pfad, objekt in list(_objekte(alles)):
        art = tuple("*" if isinstance(p, int) else p for p in pfad)
        if pfad and pfad not in frei and art not in felder and pfad[-1] != "rollen":  # `rollen` is checked as a whole
            felder[art] = f"tippfehler{len(felder)}"
            objekt[felder[art]] = "x"
    assert len(felder) > 60
    fehler = "\n".join(validate_menu(alles["menu"], DOCS, alles["vocab"], alles["inhalte"], alles["geschichten"]))
    assert not [art for art, feld in felder.items() if f"unknown field '{feld}'" not in fehler]
