"""Lesson data rules: validation and helpers. Pure — no HTML, no file I/O."""

import re

from src.logic.abc import validate_abc
from src.logic.decode import WORD_FIELDS, contains_phrase, english, is_text, parse_decoded, unknown_fields
from src.logic.fit import abc_fit_errors, card_fit_errors, story_fit_errors

# Section name -> lesson key it needs.
SECTION_REQUIREMENTS = {
    "story": "story",
    "cards": "story",
    "abc_list": "vocab",
    "abc_blank": "abcBlank",
}

# What the renderer of a section reads beyond that: section -> (lesson key, fields it needs).
SECTION_FIELDS = {
    "abc_blank": ("abcBlank", ("title", "topic", "subtitle")),
}

# Every field that is read, per object; any other one is a typing error.
LESSON_FIELDS = ("id", "file", "title", "footer", "sections", "vocab", "source", "abcTitle", "abcSubtitle", "abcBlank",
                 "story")
STORY_FIELDS = ("title", "plainTitle", "subtitle", "linesPerPage", "roles", "chorusRoles", "lines")
ROLE_FIELDS = ("name", "color")
LINE_FIELDS = ("role", "text", "bild")

# The colours html_page.py defines as `.c-*` classes.
ROLE_COLORS = ("green", "blue", "purple", "orange", "grey", "red")
MAX_LINES_PER_PAGE = 40  # an upper bound only; whether a page really fits is checked in fit.py
FILE_NAME = re.compile(r"[A-Za-z0-9_-]+")


def duplicate_errors(docs: list[dict]) -> list[str]:
    """`id` and `file` must be unique: a second `file` would overwrite the first sheet."""
    errors = []
    for key in ("id", "file"):
        seen = set()
        for doc in docs:
            value = doc.get(key)
            folded = value.casefold() if isinstance(value, str) else value
            if value and folded in seen:  # case-insensitive: 'A.html' and 'a.html' collide on Windows/macOS
                errors.append(f"two documents share the {key} '{value}'")
            seen.add(folded)
    return errors


def _missing_fields(lesson: dict) -> list[str]:
    errors = []
    for section, (key, fields) in SECTION_FIELDS.items():
        value = lesson.get(key)
        if section in lesson.get("sections", []) and isinstance(value, dict):
            errors += [f"{key}: needs '{k}'" for k in fields if not is_text(value.get(k))]
            errors += unknown_fields(value, fields, key)
    return errors


def resolve_vocab(doc: dict, store: dict[str, dict]) -> dict:
    """Replace a vocab reference ("START" or a list of ids) by the items of those sets.

    Each item is copied and tagged with its set's `label` and `color`.
    Raises KeyError for an unknown set id, ValueError for a set that lacks `label`, `color`, `source` or `items`.
    """
    ref = doc.get("vocab")
    if ref is None or (isinstance(ref, list) and all(isinstance(x, dict) for x in ref)):
        return doc
    ids = [ref] if isinstance(ref, str) else ref
    items = []
    for set_id in ids:
        vocab_set = store[set_id]
        missing = [k for k in ("label", "color", "items") if k not in vocab_set]
        if missing:
            raise ValueError(f"vocab set '{set_id}' lacks {', '.join(repr(k) for k in missing)}")
        items += [dict(item, set=vocab_set["label"], setColor=vocab_set["color"]) for item in vocab_set["items"]]
    if not doc.get("source"):
        no_source = [i for i in ids if "source" not in store[i]]
        if no_source:
            raise ValueError(f"vocab set '{no_source[0]}' lacks 'source'")
    return dict(doc, vocab=items, source=doc.get("source") or " + ".join(store[i]["source"] for i in ids))


def turn_labels(story: dict) -> list[int | None]:
    """Turn-taking numbering: each non-chorus line gets the next turn number,
    chorus lines (read by everyone) get None. Without `chorusRoles` the story has no turns."""
    if "chorusRoles" not in story:
        return [None] * len(story["lines"])
    chorus = set(story["chorusRoles"])
    labels, turn = [], 0
    for line in story["lines"]:
        if line["role"] in chorus:
            labels.append(None)
        else:
            turn += 1
            labels.append(turn)
    return labels


def story_english(story: dict) -> str:
    return " ".join(english(parse_decoded(line["text"])) for line in story["lines"])


def chunk(items: list, size: int) -> list[list]:
    if size < 1:
        raise ValueError("chunk size must be >= 1")
    return [items[i : i + size] for i in range(0, len(items), size)]


def validate_lesson(lesson: dict) -> list[str]:
    """Return human-readable problems; an empty list means the lesson is buildable."""
    errors = unknown_fields(lesson, LESSON_FIELDS, "lesson")
    for key in ("id", "file", "title", "footer"):
        if not is_text(lesson.get(key)):
            errors.append(f"missing '{key}'")
    if not lesson.get("sections"):
        errors.append("missing 'sections'")
    file_name = lesson.get("file")
    if file_name and not (isinstance(file_name, str) and FILE_NAME.fullmatch(file_name)):
        errors.append(f"file '{file_name}' may only contain letters, digits, '_' and '-' (it becomes stunden/<file>.html)")

    for section in lesson.get("sections", []):
        if section not in SECTION_REQUIREMENTS:
            errors.append(f"unknown section '{section}'")
            continue
        needed = SECTION_REQUIREMENTS[section]
        if needed and not lesson.get(needed):
            errors.append(f"section '{section}' needs '{needed}'")
    errors += _missing_fields(lesson)
    # Optional texts with a default in the renderer: when given, they must not print blank.
    errors += [f"'{key}' is a non-empty text" for key in ("abcTitle", "abcSubtitle")
               if key in lesson and not is_text(lesson[key])]

    # Entries without an English word are reported below; the checks that read it skip them.
    worded = [item for item in _vocab_items(lesson) if isinstance(item.get("en"), str) and item["en"]]
    story = lesson.get("story")
    if story:
        story_errors = _validate_story(story)
        errors += story_errors
        if not story_errors:
            if "story" in lesson.get("sections", []):
                errors += story_fit_errors(story, story.get("linesPerPage", 10))
            if "cards" in lesson.get("sections", []):
                errors += card_fit_errors(story)
            text = story_english(story)
            for item in worded:
                for phrase in item.get("find", []):
                    if not contains_phrase(text, phrase):
                        errors.append(f"vocab '{item['en']}': '{phrase}' not in story")

    if isinstance(lesson.get("vocab"), str):
        errors.append(f"vocab: unresolved reference '{lesson['vocab']}'")
    for i, item in enumerate(lesson.get("vocab", []) if isinstance(lesson.get("vocab"), list) else [], 1):
        if not isinstance(item, dict):
            errors.append(f"vocab {i}: unresolved reference '{item}'")
        elif not all(is_text(item.get(k)) for k in ("emoji", "en", "de")):
            errors.append(f"vocab {i}: needs 'emoji', 'en' and 'de'")
        if isinstance(item, dict) and "set" not in item:  # a set's own words are checked with the vocabulary
            errors += unknown_fields(item, WORD_FIELDS, f"vocab {i}")

    if "abc_list" in lesson.get("sections", []):
        errors += validate_abc(worded) + abc_fit_errors(worded)
    return errors


def _vocab_items(lesson: dict) -> list[dict]:
    vocab = lesson.get("vocab")
    return [v for v in vocab if isinstance(v, dict)] if isinstance(vocab, list) else []


def _validate_story(story: dict) -> list[str]:
    errors = unknown_fields(story, STORY_FIELDS, "story")
    roles = story.get("roles", {})
    for key in ("title", "plainTitle", "subtitle"):
        if not is_text(story.get(key)):
            errors.append(f"story: missing '{key}'")
    if not story.get("lines"):
        errors.append("story: missing 'lines'")
    for name, role in roles.items():
        errors += unknown_fields(role, ROLE_FIELDS, f"story: role '{name}'")
        errors += [f"story: role '{name}' needs '{k}'" for k in ("color", "name") if not is_text(role.get(k))]
        if role.get("color") and role["color"] not in ROLE_COLORS:
            errors.append(f"story: role '{name}' has unknown color '{role['color']}' (allowed: {', '.join(ROLE_COLORS)})")
    per_page = story.get("linesPerPage", 10)
    if isinstance(per_page, bool) or not isinstance(per_page, int) or not 1 <= per_page <= MAX_LINES_PER_PAGE:
        errors.append(f"story: linesPerPage must be a whole number from 1 to {MAX_LINES_PER_PAGE}")
    if is_text(story.get("title")):
        try:
            parse_decoded(story["title"])
        except ValueError as exc:
            errors.append(f"story title: {exc}")
    unknown_chorus = [r for r in story.get("chorusRoles", []) if r not in roles]
    if unknown_chorus:
        errors.append(f"story: chorusRoles not in roles {unknown_chorus}")
    for i, line in enumerate(story.get("lines", []), 1):
        errors += unknown_fields(line, LINE_FIELDS, f"story line {i}")
        if line.get("role") not in roles:
            errors.append(f"story line {i}: unknown role '{line.get('role')}'")
        try:
            parse_decoded(line.get("text", ""))
        except ValueError as exc:
            errors.append(f"story line {i}: {exc}")
        if not line.get("text", "").strip():
            errors.append(f"story line {i}: empty text")
    return errors
