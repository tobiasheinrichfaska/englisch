"""Printed fit of story pages and sentence cards (calibrated against Chromium, see src/logic/fit.py)."""

import copy

import pytest

from build import load_documents, load_vocab_store
from src.logic import fit
from src.logic.lesson import resolve_vocab, validate_lesson
from src.render.html_page import CSS

STORE = load_vocab_store()
DOCS = {d["id"]: d for d in load_documents(STORE)}


@pytest.mark.parametrize("doc_id", ["day-at-the-zoo", "feelings"])
def test_the_lessons_fit_as_they_are(doc_id):
    assert validate_lesson(DOCS[doc_id]) == []


@pytest.mark.parametrize("per_page", [12, 13, 14, 20])
def test_a_zoo_page_with_too_many_lines_is_refused(per_page):
    """linesPerPage 14 and 20 passed (only 1..40 was checked), and Chromium cut lines off at the bottom.
    Twelve lines end at 286 mm (page 2) since the line height is fixed, past the 284 mm the page has."""
    doc = copy.deepcopy(DOCS["day-at-the-zoo"])
    doc["story"]["linesPerPage"] = per_page
    assert any(e.startswith("story page ") and "linesPerPage" in e for e in validate_lesson(doc))


def test_eleven_zoo_lines_still_fit():
    """In Chromium eleven zoo lines end at 261 mm, inside the 284 mm the page has."""
    doc = copy.deepcopy(DOCS["day-at-the-zoo"])
    doc["story"]["linesPerPage"] = 11
    assert validate_lesson(doc) == []


def test_the_row_height_does_not_depend_on_the_font():
    """The heights were calibrated with DejaVu Sans (1.164 em); Segoe UI (Edge on Windows) sets 1.33 em, and a
    page the check accepted printed 314 mm long. A fixed line height on the page makes both print alike."""
    page_rule = CSS[CSS.index(".page{"):].split("}", 1)[0]
    assert "line-height:1.164;" in page_rule
    assert "line-height:normal" not in CSS


def _speaker_story(name: str, chorus: bool) -> dict:
    doc = copy.deepcopy(DOCS["feelings"])
    doc["sections"] = ["story"]
    story = doc["story"]
    story["roles"]["N"]["name"] = name
    if not chorus:
        del story["chorusRoles"]
    return doc


@pytest.mark.parametrize("name", ["Grandmother", "Zookeeper", "Shopkeeper"])
def test_a_name_wider_than_the_speaker_pill_is_refused(name):
    """„Grandmother“ passed and ran out of the 22 mm pill into the first English word."""
    assert any("speaker pill" in e and name in e for e in validate_lesson(_speaker_story(name, chorus=False)))


@pytest.mark.parametrize("name", ["Narrator", "Grandma", "Everyone"])
def test_a_name_that_stays_inside_the_pill_passes(name):
    # Chromium: the name ends 3.1, 2.2 and 1.9 mm inside the border.
    assert validate_lesson(_speaker_story(name, chorus=False)) == []


def test_a_long_name_on_turn_numbered_lines_passes():
    # With chorusRoles the narrator's lines show a turn number, not the pill.
    assert validate_lesson(_speaker_story("Grandmother", chorus=True)) == []


def test_an_overlong_card_sentence_is_refused():
    """A long sentence passed and ran out of its 87 mm sentence card."""
    doc = copy.deepcopy(DOCS["day-at-the-zoo"])
    doc["sections"] = ["cards"]
    doc["story"]["lines"][1]["text"] += " " + " ".join(["unbelievably=unglaublich wonderful=wunderbar"] * 3)
    assert [e for e in validate_lesson(doc) if e.startswith("sentence card 2:")]


def test_card_rows_follow_the_render():
    # Chromium: these take 3 rows (they fit) and 4 rows (cut off) on a card.
    three = " ".join(["elephants=Elefanten"] * 9)
    four = " ".join(["elephants=Elefanten"] * 10)
    assert fit.interlinear_rows(three, fit.CARD_PX, fit.CARD_TEXT_WIDTH_MM) == 3
    assert fit.interlinear_rows(four, fit.CARD_PX, fit.CARD_TEXT_WIDTH_MM) == 4 > fit.CARD_MAX_ROWS


def test_story_line_heights_follow_the_render():
    # Chromium: 17.6 mm for one row, 43.6 mm for three (the same with Segoe UI's metrics).
    assert fit.line_mm("Hello,=Hallo, zoo!=Zoo!") == pytest.approx(17.62, abs=0.1)
    assert fit.line_mm(" ".join(["big=groß"] * 30)) == pytest.approx(43.59, abs=0.15)


def test_a_word_wider_than_the_card_is_refused():
    story = copy.deepcopy(DOCS["feelings"]["story"])
    story["lines"][0]["text"] = "_".join(["fish"] * 20) + "=Fisch"
    assert any("wider than the card" in e for e in fit.card_fit_errors(story))
    assert any("wider than the line" in e for e in fit.story_fit_errors(story, 1))


def test_the_story_check_only_runs_for_a_printed_story():
    doc = copy.deepcopy(DOCS["day-at-the-zoo"])
    doc["story"]["linesPerPage"] = 20
    doc["sections"] = [s for s in doc["sections"] if s != "story"]
    assert not [e for e in validate_lesson(doc) if e.startswith("story page")]


@pytest.mark.parametrize("rule", [
    ".page{width:210mm;height:296mm;padding:13mm 14mm 12mm;",
    ".sline{display:flex;gap:3mm;align-items:flex-start;padding:3.2mm 0;border-bottom:1px dotted #ccc;font-size:22px}",
    ".sline .role{width:22mm;text-align:center;flex:none;", ".role{display:inline-block;",
    "padding:.5mm 3mm;font-weight:700;font-size:12px;white-space:nowrap}", ".sline .no{width:6mm;", ".sline .turn{margin:0 13mm 0 0;width:9mm}",
    ".scard{height:87mm;border:2px dashed #bbb;border-radius:4px;padding:5mm 7mm;",
    ".scard .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:5mm}",
    ".scard .il{font-size:30px;row-gap:.6em;", ".scard .turn{width:14mm;height:14mm;",
    ".il{display:flex;flex-wrap:wrap;column-gap:.42em;row-gap:.35em;", ".tok .de{font-size:.56em;",
    ".story-title{font-size:30px;margin-bottom:2mm}", ".sub{margin:0 0 6mm;color:#666;font-size:13px}",
    ".legend{display:flex;gap:2mm;margin-bottom:5mm;flex-wrap:wrap}",
    ".abc{display:grid;grid-template-columns:1fr 1fr;column-gap:6mm;", ".arow .L{width:13mm;", "margin-right:2.5mm}",
    ".arow .ws{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;column-gap:2.5mm;",
    ".aw{display:flex;align-items:center;gap:1.8mm;", ".aw .emo{font-size:25px;line-height:1;flex:none;width:8mm;",
    ".aw .en{font-size:17px;font-weight:700;line-height:1.1;white-space:nowrap}",
])
def test_the_page_css_matches_the_fit_estimate(rule):
    """fit.py mirrors these sizes; change both together (and measure again in Chromium)."""
    assert rule in CSS


def _abc_lesson(vocab_set: str) -> dict:
    doc = copy.deepcopy(DOCS["day-at-the-zoo"])
    doc["sections"] = ["abc_list"]
    del doc["story"]
    return resolve_vocab(dict(doc, vocab=vocab_set, source=None), STORE)


def test_a_word_wider_than_its_abc_cell_is_refused():
    """„playground“ passed and ran over the 25 mm text space of its cell into the next word's picture."""
    errors = validate_lesson(_abc_lesson("FREIZEIT"))
    assert any(e.startswith("abc 'playground':") and "cell" in e for e in errors)


@pytest.mark.parametrize("vocab_set, too_wide", [
    # Chromium: every one of these runs over its cell (basketball by 1.1 mm, exercise book by 9.9 mm) ...
    ("FREIZEIT", {"video game", "playground", "basketball", "skateboard"}),
    ("SCHULE", {"exercise book", "pencil case", "headphones", "homework"}),
    ("ZUHAUSE", {"living room", "toothbrush"}),
    ("ESSEN", {"strawberry"}),
    # ... and every other word fits (the widest, mountain and computer, with about 1 mm to spare).
    ("START", set()), ("SATZ", set()),
])
def test_abc_widths_follow_the_render(vocab_set, too_wide):
    assert {e.split("'")[1] for e in fit.abc_fit_errors(STORE[vocab_set]["items"])} == too_wide
    assert fit.ABC_TEXT_WIDTH_MM == pytest.approx(25.21, abs=0.05)
