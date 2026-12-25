"""Word-by-word decoding in a compact text notation.

A decoded line is written as whitespace-separated tokens ``en=de``:

    "Where=Wo did=tatest you=du go,=gehen, Mia?"

- ``_`` inside a token stands for a space, so multi-word units stay one token
  (``fish_and_chips=Fisch_und_Pommes``).
- A token without ``=`` is identical in both languages (names, "Wow!", "–").
"""

import re
from dataclasses import dataclass

SPACE_MARK = "_"
# The fields a vocabulary word may have (its set's `label` and `color` are added by `resolve_vocab`).
WORD_FIELDS = ("emoji", "en", "de", "find", "nah", "abc")
# The data writes the German gloss with the English quotation marks; German sets „opening“ and closing “.
GERMAN_QUOTES = str.maketrans({"\u201c": "\u201e", "\u201d": "\u201c"})


def is_text(x) -> bool:
    """A required text field: a string that is not empty after stripping (" " would print an empty label)."""
    return isinstance(x, str) and x.strip() != ""


def unknown_fields(obj: dict, allowed, where: str) -> list[str]:
    """Fields nobody reads: a mistyped optional field would be ignored and its default taken without a word."""
    return [f"{where}: unknown field '{key}' (allowed: {', '.join(allowed)})" for key in obj if key not in allowed]


def german_quotes(text: str) -> str:
    """English “ ” to German „ “ (apostrophes and single quotes stay)."""
    return text.translate(GERMAN_QUOTES)


@dataclass(frozen=True)
class Token:
    en: str
    de: str


def parse_decoded(text: str) -> list[Token]:
    tokens = []
    for raw in text.split():
        en, sep, de = raw.partition("=")
        if not sep:
            de = en
        if not en or not de:
            raise ValueError(f"incomplete token {raw!r} in {text!r}")
        if "=" in de:  # a missing space: the second English word would vanish into the gloss of the first
            raise ValueError(f"token {raw!r} has more than one '=' in {text!r}")
        tokens.append(Token(en.replace(SPACE_MARK, " "), german_quotes(de.replace(SPACE_MARK, " "))))
    return tokens


def english(tokens: list[Token]) -> str:
    return " ".join(t.en for t in tokens)


def german(tokens: list[Token]) -> str:
    return " ".join(t.de for t in tokens)


def contains_phrase(text: str, phrase: str) -> bool:
    """Case-insensitive whole-word match; 'great-great-grandfather' matches "...grandfather's".
    A trailing -s/-es is allowed, so the base form 'drink' finds "drinks" (vocab lists give base forms) —
    not for words under three letters, where 'I' would find "Is" and 'it' "its"."""
    suffix = "(?:e?s)?" if len(phrase) >= 3 else ""
    pattern = rf"(?<!\w){re.escape(phrase)}{suffix}(?!\w)"
    return re.search(pattern, text, re.IGNORECASE) is not None
