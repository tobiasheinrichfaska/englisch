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
        tokens.append(Token(en.replace(SPACE_MARK, " "), de.replace(SPACE_MARK, " ")))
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
