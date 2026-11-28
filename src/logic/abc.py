"""ABC list: vocabulary filed under the letters A–Z. Pure — no HTML."""

from math import ceil
from string import ascii_lowercase

WORDS_PER_LINE = 2
MAX_PER_LETTER = 4
# Printed as two columns (A–M, N–Z); one A4 page has room for 16 lines per column.
COLUMN_SPLIT = 13
MAX_LINES_PER_COLUMN = 16


def abc_letter(item: dict) -> str:
    """First letter of the word, or `abc` for a letter that only occurs inside it (six -> x)."""
    return (item.get("abc") or item["en"][:1]).lower()


def abc_rows(items: list[dict]) -> list[tuple[str, list[dict]]]:
    """All 26 letters in order, each with its words sorted alphabetically (empty letters stay)."""
    rows = {letter: [] for letter in ascii_lowercase}
    for item in items:
        rows[abc_letter(item)].append(item)
    return [(letter, sorted(words, key=lambda w: w["en"].lower())) for letter, words in rows.items()]


def row_lines(words: list[dict]) -> int:
    """Printed lines a letter needs; an empty letter keeps one line to write in."""
    return max(1, ceil(len(words) / WORDS_PER_LINE))


def abc_columns(rows: list[tuple[str, list[dict]]]) -> list[list[tuple[str, list[dict]]]]:
    return [rows[:COLUMN_SPLIT], rows[COLUMN_SPLIT:]]


def max_column_lines(rows: list[tuple[str, list[dict]]]) -> int:
    return max(sum(row_lines(words) for _, words in col) for col in abc_columns(rows))


def letter_split(word: str, letter: str) -> tuple[str, str, str]:
    """('si', 'x', '') for six/x — the filing letter, highlighted where it first occurs in the word."""
    i = word.lower().find(letter)
    return word[:i], word[i], word[i + 1 :]


def validate_abc(items: list[dict]) -> list[str]:
    errors = []
    for item in items:
        letter = abc_letter(item)
        if len(letter) != 1 or letter not in ascii_lowercase:
            errors.append(f"abc '{item['en']}': letter '{letter}' is not a–z")
        elif letter not in item["en"].lower():
            errors.append(f"abc '{item['en']}': letter '{letter}' does not occur in the word")
    rows = abc_rows([i for i in items if len(abc_letter(i)) == 1 and abc_letter(i) in ascii_lowercase])
    for letter, words in rows:
        if len(words) > MAX_PER_LETTER:
            errors.append(f"abc letter '{letter}': {len(words)} words, at most {MAX_PER_LETTER} fit")
    for name, col in zip(("A–M", "N–Z"), abc_columns(rows)):
        lines = sum(row_lines(words) for _, words in col)
        if lines > MAX_LINES_PER_COLUMN:
            errors.append(f"abc column {name}: {lines} lines, at most {MAX_LINES_PER_COLUMN} fit on the page")
    return errors
