import copy
import json

import pytest

import build
from build import load_documents, load_vocab_store
from src.logic.lesson import (SECTION_REQUIREMENTS, chunk, duplicate_errors, resolve_vocab, story_english, turn_labels,
                              validate_lesson)
from src.render.html_page import render_lesson

STORE = load_vocab_store()
DOCS = {d["id"]: d for d in load_documents(STORE)}
STORY_DOCS = [k for k, d in DOCS.items() if "story" in d and d.get("vocab")]


def minimal_lesson():
    return {
        "id": "t1",
        "file": "t1",
        "title": "Test",
        "sections": ["story", "cards"],
        "footer": "Test",
        "vocab": [{"en": "train", "de": "Zug", "emoji": "🚆", "find": ["train"]}],
        "story": {
            "title": "A=Ein Trip=Ausflug",
            "plainTitle": "A Trip",
            "subtitle": "S",
            "roles": {"M": {"name": "Mia", "color": "red"}},
            "lines": [{"role": "M", "text": "We=Wir went=gingen by=mit train.=Zug."}],
        },
    }


def test_minimal_lesson_is_valid():
    assert validate_lesson(minimal_lesson()) == []


@pytest.mark.parametrize("key", ["id", "file", "title", "sections", "footer"])
def test_missing_top_level_key_is_reported(key):
    lesson = minimal_lesson()
    del lesson[key]
    assert f"missing '{key}'" in validate_lesson(lesson)


def test_unknown_section_is_reported():
    lesson = minimal_lesson()
    lesson["sections"].append("karaoke")
    assert "unknown section 'karaoke'" in validate_lesson(lesson)


def test_section_without_its_data_is_reported():
    lesson = minimal_lesson()
    del lesson["vocab"]
    lesson["sections"].append("abc_list")
    assert "section 'abc_list' needs 'vocab'" in validate_lesson(lesson)


def test_unknown_role_is_reported():
    lesson = minimal_lesson()
    lesson["story"]["lines"][0]["role"] = "X"
    assert any("unknown role 'X'" in e for e in validate_lesson(lesson))


def test_broken_decoding_is_reported_with_line_number():
    lesson = minimal_lesson()
    lesson["story"]["lines"][0]["text"] = "We= went"
    assert any(e.startswith("story line 1:") for e in validate_lesson(lesson))


def test_vocab_missing_from_story_is_reported():
    lesson = minimal_lesson()
    lesson["vocab"].append({"en": "plane", "de": "Flugzeug", "emoji": "✈️", "find": ["plane"]})
    assert "vocab 'plane': 'plane' not in story" in validate_lesson(lesson)


def test_vocab_check_still_runs_when_unrelated_key_is_missing():
    lesson = minimal_lesson()
    del lesson["title"]
    lesson["vocab"].append({"en": "plane", "de": "Flugzeug", "emoji": "✈️", "find": ["plane"]})
    assert "vocab 'plane': 'plane' not in story" in validate_lesson(lesson)


@pytest.mark.parametrize("key", ["plainTitle", "subtitle"])
def test_story_fields_the_renderer_reads_are_required(key):
    lesson = minimal_lesson()
    del lesson["story"][key]
    assert f"story: missing '{key}'" in validate_lesson(lesson)


def test_story_english_joins_all_lines():
    story = copy.deepcopy(minimal_lesson()["story"])
    story["lines"].append({"role": "M", "text": "It=Es was=war great!=toll!"})
    assert story_english(story) == "We went by train. It was great!"


def test_chunk_splits_and_keeps_rest():
    assert chunk([1, 2, 3, 4, 5], 2) == [[1, 2], [3, 4], [5]]
    assert chunk([], 3) == []
    with pytest.raises(ValueError):
        chunk([1], 0)


def test_known_sections_match_renderers():
    from src.render.html_page import SECTION_RENDERERS

    assert set(SECTION_RENDERERS) == set(SECTION_REQUIREMENTS)


@pytest.mark.parametrize("doc_id", DOCS)
def test_real_documents_are_valid(doc_id):
    lesson = DOCS[doc_id]
    assert validate_lesson(lesson) == []


@pytest.mark.parametrize("doc_id", STORY_DOCS)
def test_real_lesson_uses_every_vocab_word_in_story(doc_id):
    lesson = DOCS[doc_id]
    assert len(lesson["vocab"]) == 30
    assert all(item["find"] for item in lesson["vocab"])


STORE_FIXTURE = {
    "A": {"id": "A", "source": "List one", "label": "one", "color": "orange",
          "items": [{"emoji": "🚆", "en": "train", "de": "Zug"}]},
    "B": {"id": "B", "source": "List two", "label": "two", "color": "blue",
          "items": [{"emoji": "🍎", "en": "apple", "de": "Apfel"}]},
}


def test_resolve_single_reference_tags_items_with_set():
    doc = resolve_vocab({"vocab": "A"}, STORE_FIXTURE)
    assert doc["vocab"] == [{"emoji": "🚆", "en": "train", "de": "Zug", "set": "one", "setColor": "orange"}]
    assert doc["source"] == "List one"


def test_resolve_list_concatenates_in_order_and_keeps_explicit_source():
    doc = resolve_vocab({"vocab": ["B", "A"], "source": "Mine"}, STORE_FIXTURE)
    assert [v["en"] for v in doc["vocab"]] == ["apple", "train"]
    assert doc["source"] == "Mine"


def test_resolve_does_not_mutate_the_store():
    resolve_vocab({"vocab": "A"}, STORE_FIXTURE)
    assert "set" not in STORE_FIXTURE["A"]["items"][0]


def test_resolve_leaves_inline_vocab_and_missing_vocab_alone():
    inline = {"vocab": [{"emoji": "x", "en": "y", "de": "z"}]}
    assert resolve_vocab(inline, STORE_FIXTURE) is inline
    assert resolve_vocab({"id": 1}, STORE_FIXTURE) == {"id": 1}


def test_resolve_unknown_set_raises():
    with pytest.raises(KeyError):
        resolve_vocab({"vocab": "Z"}, STORE_FIXTURE)


def test_unresolved_reference_is_a_validation_error():
    lesson = minimal_lesson()
    lesson["vocab"] = "NOPE"
    assert "vocab: unresolved reference 'NOPE'" in validate_lesson(lesson)


def test_vocab_item_needs_emoji_en_de():
    lesson = minimal_lesson()
    lesson["vocab"][0]["emoji"] = ""
    assert "vocab 1: needs 'emoji', 'en' and 'de'" in validate_lesson(lesson)


def test_every_vocab_set_file_has_complete_words():
    for set_id, vocab_set in STORE.items():
        assert vocab_set["items"], set_id
        assert all(i["emoji"] and i["en"] and i["de"] for i in vocab_set["items"]), set_id


# Decoding rule: decode literally, one word — 'it' is always 'es', 'at' always 'an'.
@pytest.mark.parametrize("doc_id", ["day-at-the-zoo", "feelings"])
def test_stories_decode_it_and_at_literally(doc_id):
    from src.logic.decode import parse_decoded

    tokens = [t for line in DOCS[doc_id]["story"]["lines"] for t in parse_decoded(line["text"])]
    by_en = {}
    for t in tokens:
        by_en.setdefault(t.en.strip("“”!?.,").lower(), set()).add(t.de.strip("“”!?.,").lower())
    assert by_en.get("it", {"es"}) == {"es"}
    assert by_en.get("at", {"an"}) <= {"an", "in"}  # "in" only in "at the zoo" = im Zoo


def _story(roles, chorus=None):
    st = {"title": "T", "roles": {"N": {"name": "N", "color": "grey"}, "A": {"name": "All", "color": "green"}},
          "lines": [{"role": r, "text": "Hi=Hallo"} for r in roles]}
    if chorus is not None:
        st["chorusRoles"] = chorus
    return st


def test_turn_labels_number_only_non_chorus_lines():
    assert turn_labels(_story(["N", "N", "A", "N", "A"], ["A"])) == [1, 2, None, 3, None]


def test_turn_labels_without_chorus_roles_means_no_turns():
    assert turn_labels(_story(["N", "A"])) == [None, None]


def test_turn_labels_with_empty_chorus_numbers_every_line():
    assert turn_labels(_story(["N", "A"], [])) == [1, 2]


def test_unknown_chorus_role_is_reported():
    lesson = minimal_lesson()
    lesson["story"]["chorusRoles"] = ["X"]
    assert "story: chorusRoles not in roles ['X']" in validate_lesson(lesson)


def test_abc_list_is_validated_only_when_printed():
    lesson = minimal_lesson()
    lesson["vocab"] = [{"en": w, "de": w, "emoji": "x"} for w in ("bus", "bike", "boat", "ball", "bed")]
    assert validate_lesson(lesson) == []
    lesson["sections"].append("abc_list")
    assert "abc letter 'b': 5 words, at most 4 fit" in validate_lesson(lesson)


def test_abc_blank_needs_its_texts():
    lesson = minimal_lesson()
    lesson["sections"].append("abc_blank")
    assert "section 'abc_blank' needs 'abcBlank'" in validate_lesson(lesson)


def test_start_vocab_covers_every_letter_a_to_z():
    from src.logic.abc import abc_rows

    rows = abc_rows(STORE["START"]["items"])
    assert len(STORE["START"]["items"]) == 30
    assert [letter for letter, words in rows if not words] == []


def test_zoo_story_is_in_the_present_tense_with_short_lines():
    from src.logic.decode import parse_decoded

    story = DOCS["day-at-the-zoo"]["story"]
    turns = [t for t in turn_labels(story) if t]
    assert len(turns) == 22 and len(story["lines"]) - len(turns) == 4
    words = {t.en.strip("“”!?.,:").lower() for line in story["lines"] for t in parse_decoded(line["text"])}
    assert not words & {"was", "were", "did", "went", "saw", "had"}
    assert max(len(parse_decoded(line["text"])) for line in story["lines"]) <= 13


def test_two_documents_must_not_share_an_id_or_a_file():
    """A copied sheet with the same `file` silently overwrote the first one."""
    docs = [{"id": "a", "file": "x"}, {"id": "b", "file": "x"}, {"id": "a", "file": "y"}]
    errors = duplicate_errors(docs)
    assert any("'x'" in e for e in errors) and any("'a'" in e for e in errors)
    assert duplicate_errors([{"id": "a", "file": "x"}, {"id": "b", "file": "y"}]) == []


def _printable() -> dict:
    return {
        "id": "p", "file": "p", "title": "T", "footer": "F",
        "sections": ["abc_blank", "story"],
        "abcBlank": {"title": "t", "topic": "o", "subtitle": "s"},
        "story": {"title": "A|ein", "plainTitle": "A", "subtitle": "s", "linesPerPage": 5,
                  "roles": {"r": {"color": "blue", "name": "R"}}, "lines": [{"role": "r", "text": "Hi|Hallo"}]},
    }


@pytest.mark.parametrize("path", [
    ("abcBlank", "title"), ("abcBlank", "topic"), ("abcBlank", "subtitle"),
    ("story", "roles", "r", "color"), ("story", "roles", "r", "name"),
], ids=lambda p: ".".join(map(str, p)))
def test_a_field_the_renderer_needs_is_reported_before_printing(path):
    """`--check` said OK and the build then stopped with a KeyError."""
    doc = _printable()
    assert validate_lesson(doc) == []
    render_lesson(doc)
    target = doc
    for key in path[:-1]:
        target = target[key]
    del target[path[-1]]
    assert validate_lesson(doc) != []


def test_a_page_size_below_one_is_refused():
    doc = _printable()
    doc["story"]["linesPerPage"] = 0
    assert validate_lesson(doc) != []


def test_two_vocabulary_files_must_not_share_an_id(tmp_path):
    """A copied word list with the same `id` silently replaced the first one."""
    for name in ("ESSEN", "TIERE"):
        (tmp_path / f"{name}.json").write_text(json.dumps({"id": "ESSEN", "items": []}), encoding="utf-8")
    with pytest.raises(ValueError, match=r"ESSEN\.json.*TIERE\.json"):
        load_vocab_store(tmp_path)


@pytest.mark.parametrize("inhalt", [{"items": []}, {"id": "", "items": []}, {"id": 5, "items": []}])
def test_main_reports_a_vocabulary_file_without_a_valid_id(inhalt, tmp_path, monkeypatch, capsys):
    """A missing id crashed `python build.py` with a bare KeyError naming no file."""
    (tmp_path / "KAPUTT.json").write_text(json.dumps(inhalt), encoding="utf-8")
    echt = build.load_vocab_store
    monkeypatch.setattr(build, "load_vocab_store", lambda: echt(tmp_path))
    assert build.main(["--check"]) == 1
    assert "FEHLER KAPUTT.json:" in capsys.readouterr().out


def test_main_reports_two_vocabulary_files_with_the_same_id(tmp_path, monkeypatch, capsys):
    for name in ("ESSEN", "TIERE"):
        (tmp_path / f"{name}.json").write_text(json.dumps({"id": "ESSEN", "items": []}), encoding="utf-8")
    echt = build.load_vocab_store
    monkeypatch.setattr(build, "load_vocab_store", lambda: echt(tmp_path))
    assert build.main(["--check"]) == 1
    assert "FEHLER TIERE.json:" in capsys.readouterr().out


@pytest.mark.parametrize("section", ["story", "abc_list"])
def test_a_word_without_english_is_reported_instead_of_crashing(section):
    """The collected message was lost in a KeyError from the ABC list and the story check."""
    lesson = minimal_lesson()
    del lesson["vocab"][0]["en"]
    if section == "abc_list":
        lesson["vocab"][0]["find"] = []
        lesson["sections"].append("abc_list")
    else:
        lesson["vocab"][0]["find"] = ["plane"]  # not in the story: its message used the English word
    assert "vocab 1: needs 'emoji', 'en' and 'de'" in validate_lesson(lesson)


def test_story_title_is_checked_as_decoded_text():
    """`--check` said OK and the rendering then stopped with a ValueError."""
    lesson = minimal_lesson()
    lesson["story"]["title"] = "A=Ein you="
    assert any(e.startswith("story title:") for e in validate_lesson(lesson))


def test_story_role_color_must_be_one_the_css_defines():
    lesson = minimal_lesson()
    lesson["story"]["roles"]["M"]["color"] = "pink"
    errors = validate_lesson(lesson)
    assert any("unknown color 'pink'" in e and "green" in e and "red" in e for e in errors)


@pytest.mark.parametrize("file", ["../x", "a/b", "a.b", "a b", "ä"])
def test_lesson_file_must_be_a_plain_name(file):
    lesson = minimal_lesson()
    lesson["file"] = file
    assert any(e.startswith("file ") for e in validate_lesson(lesson))


def test_duplicate_files_and_ids_ignore_case():
    docs = [{"id": "A", "file": "Sheet"}, {"id": "a", "file": "sheet"}]
    assert len(duplicate_errors(docs)) == 2


@pytest.mark.parametrize("value", [True, 0, 41, 2.5, "9"])
def test_lines_per_page_is_a_sensible_whole_number(value):
    lesson = minimal_lesson()
    lesson["story"]["linesPerPage"] = value
    assert any("linesPerPage" in e for e in validate_lesson(lesson))


def test_a_vocab_set_missing_a_key_is_not_reported_as_unknown():
    store = {"X": {"id": "X", "color": "green", "items": [], "source": "s"}}
    docs = load_documents(store, [{"id": "t", "vocab": "X"}])
    assert "lacks 'label'" in docs[0]["_error"]
    assert "unknown" not in docs[0]["_error"]
    docs = load_documents({}, [{"id": "t", "vocab": "X"}])
    assert "unknown vocab set" in docs[0]["_error"]


def test_a_set_without_source_is_refused_unless_the_lesson_names_its_own_source():
    store = {"X": {"id": "X", "label": "x", "color": "green", "items": []}, "A": STORE_FIXTURE["A"]}
    with pytest.raises(ValueError, match="vocab set 'X' lacks 'source'"):
        resolve_vocab({"vocab": "X"}, store)
    with pytest.raises(ValueError, match="vocab set 'X' lacks 'source'"):
        resolve_vocab({"vocab": ["A", "X"]}, store)  # the first set has one, the second does not
    assert resolve_vocab({"vocab": "X", "source": "Mine"}, store)["source"] == "Mine"


def test_a_vocab_entry_that_is_not_an_object_is_reported_with_its_number():
    lesson = minimal_lesson()
    lesson["vocab"] = [lesson["vocab"][0], "train"]
    assert validate_lesson(lesson) == ["vocab 2: unresolved reference 'train'"]


@pytest.mark.parametrize("text", ["", "   "])
def test_a_story_line_without_text_is_reported(text):
    lesson = minimal_lesson()
    lesson["story"]["lines"].append({"role": "M", "text": text})
    assert validate_lesson(lesson) == ["story line 2: empty text"]


@pytest.mark.parametrize("inhalt", [b'{"id": "X", "items": [,}', b'{"id": "X", "items": ["\xff"]}'])
def test_main_names_a_data_file_that_is_no_valid_json(inhalt, tmp_path, monkeypatch, capsys):
    """A JSON syntax error ended `python build.py` in a bare JSONDecodeError traceback naming no file."""
    (tmp_path / "KAPUTT.json").write_bytes(inhalt)
    echt = build.load_vocab_store
    monkeypatch.setattr(build, "load_vocab_store", lambda: echt(tmp_path))
    assert build.main(["--check"]) == 1
    assert "FEHLER KAPUTT.json:" in capsys.readouterr().out


def test_main_names_a_broken_app_data_file(tmp_path, monkeypatch, capsys):
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "verben.json").write_text('{"verben": [,', encoding="utf-8")
    monkeypatch.setattr(build, "DATA", tmp_path)
    assert build.main(["--check"]) == 1
    out = capsys.readouterr().out
    assert "FEHLER verben.json:" in out and "Zeile 1" in out


def test_main_names_a_story_and_a_conversation_of_the_same_name(tmp_path, monkeypatch, capsys):
    """Regression: a plain ValueError ended `python build.py` in a traceback naming no file."""
    for ordner in ("geschichten", "gespraeche"):
        (tmp_path / ordner).mkdir()
        (tmp_path / ordner / "gleich.json").write_text("{}", encoding="utf-8")
    echt = build.load_geschichten
    monkeypatch.setattr(build, "load_geschichten", lambda: echt(tmp_path))
    assert build.main(["--check"]) == 1
    out = capsys.readouterr().out
    assert out.startswith("FEHLER ") and "gleich.json:" in out and "both named 'gleich'" in out


def test_load_json_accepts_a_byte_order_mark(tmp_path):
    (tmp_path / "START.json").write_bytes(b'\xef\xbb\xbf{"id": "START", "items": []}')
    assert build.load_json(tmp_path / "START.json") == {"id": "START", "items": []}


@pytest.mark.parametrize("blank", ["", "   "])
@pytest.mark.parametrize("key", ["id", "file", "title", "footer"])
def test_a_blank_top_level_text_is_missing(key, blank):
    """'   ' passed `not lesson.get(key)` and printed an empty title or footer."""
    lesson = minimal_lesson()
    lesson[key] = blank
    assert f"missing '{key}'" in validate_lesson(lesson)


@pytest.mark.parametrize("blank", ["", "   "])
@pytest.mark.parametrize("key", ["title", "plainTitle", "subtitle"])
def test_a_blank_story_text_is_missing(key, blank):
    lesson = minimal_lesson()
    lesson["story"][key] = blank
    assert f"story: missing '{key}'" in validate_lesson(lesson)


@pytest.mark.parametrize("blank", ["", "   "])
def test_a_blank_role_name_is_reported(blank):
    lesson = minimal_lesson()
    lesson["story"]["roles"]["M"]["name"] = blank
    assert "story: role 'M' needs 'name'" in validate_lesson(lesson)


@pytest.mark.parametrize("blank", ["", "   "])
@pytest.mark.parametrize("key", ["title", "topic", "subtitle"])
def test_a_blank_abc_blank_text_is_reported(key, blank):
    """`is None` let "" through: the sheet printed `<h1></h1>`."""
    lesson = minimal_lesson()
    lesson["sections"].append("abc_blank")
    lesson["abcBlank"] = {"title": "MY ABC LIST", "topic": "Words", "subtitle": "S", key: blank}
    assert f"abcBlank: needs '{key}'" in validate_lesson(lesson)


def test_a_blank_vocab_word_is_reported():
    lesson = minimal_lesson()
    lesson["vocab"][0]["de"] = "  "
    assert "vocab 1: needs 'emoji', 'en' and 'de'" in validate_lesson(lesson)


@pytest.mark.parametrize("blank", ["", "   "])
@pytest.mark.parametrize("key", ["abcTitle", "abcSubtitle"])
def test_a_given_abc_heading_must_not_be_blank(key, blank):
    """The renderer only falls back when the key is absent: a blank value printed `<h1></h1>`."""
    lesson = minimal_lesson()
    lesson[key] = blank
    assert f"'{key}' is a non-empty text" in validate_lesson(lesson)


@pytest.mark.parametrize("wo,key,where", [
    (lambda le: le, "abcTitel", "lesson"),
    (lambda le: le["abcBlank"], "titel", "abcBlank"),
    (lambda le: le["story"], "linesPerpage", "story"),
    (lambda le: le["story"]["roles"]["M"], "colour", "story: role 'M'"),
    (lambda le: le["story"]["lines"][0], "Bild", "story line 1"),
    (lambda le: le["vocab"][0], "finds", "vocab 1"),
])
def test_an_unknown_field_is_reported(wo, key, where):
    """A mistyped optional field was ignored: „linesPerpage“ printed the default ten lines without a word."""
    lesson = minimal_lesson()
    lesson["sections"].append("abc_blank")
    lesson["abcBlank"] = {"title": "MY ABC LIST", "topic": "Words", "subtitle": "S"}
    assert validate_lesson(lesson) == []
    wo(lesson)[key] = "x"
    errors = validate_lesson(lesson)
    assert len(errors) == 1 and errors[0].startswith(f"{where}: unknown field '{key}' (allowed: "), errors
