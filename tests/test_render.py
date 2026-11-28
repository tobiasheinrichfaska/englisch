import re

import pytest

from build import load_documents, load_vocab_store
from src.logic.lesson import validate_lesson
from src.render.html_page import interlinear, render_lesson

STORE = load_vocab_store()
LESSONS = {d["id"]: d for d in load_documents(STORE)}


def sheet(sections, **data):
    return {"id": "x", "file": "x", "title": "T", "footer": "F", "sections": sections, **data}


STORY = {"title": "A=Ein Test=Test", "plainTitle": "A Test", "subtitle": "s", "linesPerPage": 9,
         "roles": {"N": {"name": "Narrator", "color": "grey"}},
         "lines": [{"role": "N", "text": f"Line=Zeile {n}"} for n in range(1, 18)]}

TURN_STORY = {**STORY,
              "roles": {**STORY["roles"], "A": {"name": "All", "color": "green"}},
              "chorusRoles": ["A"],
              "lines": [{"role": r, "text": "Hi=Hallo"} for r in ("N", "N", "A", "N", "N")]}

LESSON = sheet(["story", "cards"], story=STORY)

SENTENCE_WORDS = sheet(["abc_list"], vocab=STORE["SATZ"]["items"])

TURNS = sheet(["story", "cards"], story=TURN_STORY)

FIXTURES = {"lesson": LESSON, "sentence-words": SENTENCE_WORDS, "turns": TURNS}
DOCS = {**LESSONS, **FIXTURES}


def test_interlinear_keeps_word_pairs_together():
    html = interlinear("Did=Tatest you=du")
    assert html.count('class="tok"') == 2
    assert '<span class="en">Did</span><span class="de">Tatest</span>' in html


def test_interlinear_escapes_html():
    assert "&lt;b&gt;" in interlinear("<b>=x")


@pytest.mark.parametrize("name", FIXTURES)
def test_fixtures_are_buildable_sheets(name):
    assert validate_lesson(FIXTURES[name]) == []


@pytest.mark.parametrize("name", DOCS)
def test_document_is_self_contained(name):
    html = render_lesson(DOCS[name])
    assert html.startswith("<!doctype html>")
    assert not re.search(r'(src|href)="(https?:)?//', html), "no external resources allowed"
    assert "@page{size:A4" in html


@pytest.mark.parametrize("name", LESSONS)
def test_every_story_line_appears_twice(name):
    """Once on the reading sheet, once as a sentence card (if both sections are used)."""
    lesson = LESSONS[name]
    html = render_lesson(lesson)
    expected = 2 if {"story", "cards"} <= set(lesson["sections"]) else 1
    assert html.count('class="sline"') == len(lesson["story"]["lines"])
    assert html.count('class="scard"') == (len(lesson["story"]["lines"]) if expected == 2 else 0)


def test_page_count_follows_sections():
    # story ceil(17/9)=2 + cards ceil(17/3)=6
    assert render_lesson(LESSON).count('<section class="page">') == 8


def test_turn_taking_shows_turn_numbers_instead_of_roles():
    html = render_lesson(TURNS)
    assert html.count('<span class="turn">4</span>') == 2  # reading sheet + card
    assert html.count('class="scard"') == len(TURN_STORY["lines"])
    assert ">Narrator<" not in html                        # no role pills in turn mode


def test_abc_list_has_all_26_letters_and_every_start_word_once():
    lesson = LESSONS["day-at-the-zoo"]
    html = render_lesson(lesson)
    assert html.count('class="arow"') == 2 * 26  # blank list + filled list
    assert html.count('class="aw"') == len(lesson["vocab"]) == 30
    assert '<span class="en">si<b>x</b></span>' in html
    assert "Bei X steckt der Buchstabe im Wort: six." in html


def test_blank_abc_list_has_writing_lines_and_name_field():
    html = render_lesson(LESSONS["day-at-the-zoo"])
    assert html.count('class="line"') == 26
    assert "MY ABC LIST" in html and "Name: ____" in html


def test_zoo_lesson_page_count():
    # blank ABC 1 + ABC list 1 + story ceil(26/9)=3 + cards ceil(26/3)=9
    assert render_lesson(LESSONS["day-at-the-zoo"]).count('<section class="page">') == 14


def test_sentence_words_list_wraps_crowded_letters_and_leaves_empty_letters_to_write_in():
    html = render_lesson(SENTENCE_WORDS)
    assert html.count('class="aw"') == len(SENTENCE_WORDS["vocab"]) == 30
    assert html.count('class="arow"') == 26
    assert html.count('class="line"') == 12  # d e f g j k q r u v x z
    assert "--u:14.31mm" in html  # 16 lines in the longer column (A, H, I need two lines each)
    assert '<span class="en"><b>I</b></span>' in html


def test_start_list_keeps_full_line_height():
    assert "--u:17.60mm" in render_lesson(LESSONS["day-at-the-zoo"])
