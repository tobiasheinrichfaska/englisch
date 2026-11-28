from string import ascii_lowercase

from src.logic.abc import (MAX_PER_LETTER, abc_columns, abc_letter, abc_rows, letter_split, max_column_lines,
                           row_lines, validate_abc)


def w(en, **extra):
    return {"en": en, "de": en, "emoji": "x", **extra}


def test_letter_is_first_letter_lowercased():
    assert abc_letter(w("Apple")) == "a"


def test_abc_override_files_word_under_inner_letter():
    assert abc_letter(w("six", abc="X")) == "x"


def test_rows_cover_all_26_letters_in_order_even_when_empty():
    rows = abc_rows([w("zoo")])
    assert [letter for letter, _ in rows] == list(ascii_lowercase)
    assert dict(rows)["z"][0]["en"] == "zoo"
    assert dict(rows)["a"] == []


def test_words_of_one_letter_are_sorted_alphabetically():
    rows = dict(abc_rows([w("hungry"), w("Hello")]))
    assert [x["en"] for x in rows["h"]] == ["Hello", "hungry"]


def test_letter_split_highlights_first_occurrence():
    assert letter_split("six", "x") == ("si", "x", "")
    assert letter_split("Apple", "a") == ("", "A", "pple")
    assert letter_split("ice cream", "i") == ("", "i", "ce cream")


def test_valid_list_has_no_errors():
    assert validate_abc([w("apple"), w("six", abc="x"), w("zoo"), w("zebra")]) == []


def test_override_letter_must_occur_in_word():
    assert validate_abc([w("six", abc="q")]) == ["abc 'six': letter 'q' does not occur in the word"]


def test_letter_outside_a_to_z_is_reported():
    assert validate_abc([w("über")]) == ["abc 'über': letter 'ü' is not a–z"]


def test_too_many_words_for_one_letter_are_reported():
    words = [w(en) for en in ("bus", "bike", "boat", "ball", "bed")]
    assert len(words) > MAX_PER_LETTER
    assert validate_abc(words) == ["abc letter 'b': 5 words, at most 4 fit"]


def test_row_lines_two_words_per_line_and_one_line_to_write_in():
    assert [row_lines([w("x")] * n) for n in range(5)] == [1, 1, 1, 2, 2]


def test_columns_split_a_to_m_and_n_to_z():
    left, right = abc_columns(abc_rows([]))
    assert (left[0][0], left[-1][0], right[0][0], right[-1][0]) == ("a", "m", "n", "z")


def test_max_column_lines_counts_the_longer_column():
    words = [w(en) for en in ("a", "am", "and", "are")]  # A takes two lines
    assert max_column_lines(abc_rows(words)) == 14
    assert max_column_lines(abc_rows([])) == 13


def test_column_that_does_not_fit_the_page_is_reported():
    words = [w(letter + str(i)) for letter in "abcd" for i in range(4)]  # 13 + 4 extra lines
    assert validate_abc(words) == ["abc column A–M: 17 lines, at most 16 fit on the page"]


def test_sentence_words_fit_on_one_page_and_leave_letters_to_fill_in():
    from build import load_vocab_store

    rows = abc_rows(load_vocab_store()["SATZ"]["items"])
    assert validate_abc(load_vocab_store()["SATZ"]["items"]) == []
    assert "".join(letter for letter, words in rows if not words) == "defgjkqruvxz"


def test_regression_a_two_letter_override_is_reported_not_crashing():
    assert validate_abc([w("table", abc="ab")]) == ["abc 'table': letter 'ab' is not a–z"]
