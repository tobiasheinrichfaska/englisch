import pytest

from src.logic.decode import Token, contains_phrase, english, german, parse_decoded


def test_parses_pairs_in_order():
    assert parse_decoded("Where=Wo did=tatest you=du go?=gehen?") == [
        Token("Where", "Wo"), Token("did", "tatest"), Token("you", "du"), Token("go?", "gehen?"),
    ]


def test_underscore_becomes_space_on_both_sides():
    assert parse_decoded("fish_and_chips.=Fisch_und_Pommes.") == [Token("fish and chips.", "Fisch und Pommes.")]


def test_token_without_equals_is_identical_in_both_languages():
    assert parse_decoded("Wow! – Mia?") == [Token("Wow!", "Wow!"), Token("–", "–"), Token("Mia?", "Mia?")]


def test_extra_whitespace_is_ignored():
    assert parse_decoded("  Hi=Hallo   Tom  ") == [Token("Hi", "Hallo"), Token("Tom", "Tom")]


@pytest.mark.parametrize("bad", ["=Wo", "Where=", "a=b =x"])
def test_incomplete_token_raises(bad):
    with pytest.raises(ValueError):
        parse_decoded(bad)


@pytest.mark.parametrize("bad", ["sunny=sonnigerday.=Tag.", "a==b", "a=b="])
def test_a_token_with_two_equals_signs_raises(bad):
    """A missing space: the card and the speech text lost the second English word („It is a sunny“)."""
    with pytest.raises(ValueError, match="more than one '='"):
        parse_decoded(f"It=Es is=ist a=ein {bad}")


def test_empty_text_gives_no_tokens():
    assert parse_decoded("") == []


def test_english_and_german_join_their_side():
    tokens = parse_decoded("We=Wir went=gingen by=mit train.=Zug.")
    assert english(tokens) == "We went by train."
    assert german(tokens) == "Wir gingen mit Zug."


@pytest.mark.parametrize("text,phrase,expected", [
    ("We went by train.", "train", True),
    ("We went by Train.", "train", True),
    ("We were training.", "train", False),
    ("the merry-go-round's music", "merry-go-round", True),
    ("can we play one more game?", "one more game", True),
    ("it was great", "was", True),
    ("the wasp", "was", False),
    # base form in the vocab list, -s/-es form in the story
    ("The elephant drinks water.", "drink", True),
    ("The monkey runs up a tree!", "run", True),
    ("two buses", "bus", True),
    ("We were drinking.", "drink", False),
    ("a big nose", "no", False),
    ("a sunny day", "sun", False),
    # short function words match exactly — 'I' must not be found in "Is", 'it' not in "its"
    ("Is it a good day?", "I", False),
    ("its nose", "it", False),
    ("as big as", "a", False),
    ("I am happy.", "I", True),
])
def test_contains_phrase_whole_words_only(text, phrase, expected):
    assert contains_phrase(text, phrase) is expected


def test_german_gloss_gets_german_quotes_english_keeps_its_own():
    assert parse_decoded("“Look,=“Schau, Tom!”=Tom!” ‘x’=‘y’ it’s=es") == [
        Token("“Look,", "„Schau,"), Token("Tom!”", "Tom!“"), Token("‘x’", "‘y’"), Token("it’s", "es"),
    ]
    assert parse_decoded("“Wow!”")[0] == Token("“Wow!”", "„Wow!“")
