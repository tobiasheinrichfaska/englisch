"""Word-by-word glosses in data/: wrong patterns found by an audit must not come back."""

import json
import re
from pathlib import Path

DATA = Path(__file__).parent.parent / "data"
# Contracted preposition glossed before an article gloss (the data says in=in the=dem), "a lot of" split up,
# and the accusative `an=einen` after is/are (nominative: an=ein).
VERBOTEN = [
    (re.compile(r"\b[\w']+=(?:im|am|zum|zur|beim|vom|ins|aufs)\s+the=(?!\w)"), "contracted preposition before the="),
    (re.compile(r"\ba=viel\s+lot="), "a=viel lot= (use a_lot_of=viel)"),
    (re.compile(r"\b(?:is|are)=\S+\s+an?=einen\b"), "an=einen/a=einen after is/are"),
]


def strings(node):
    if isinstance(node, str):
        yield node
    elif isinstance(node, list):
        for x in node:
            yield from strings(x)
    elif isinstance(node, dict):
        for x in node.values():
            yield from strings(x)


def test_no_known_wrong_gloss_pattern_in_data():
    treffer = []
    for path in sorted(DATA.rglob("*.json")):
        for text in strings(json.loads(path.read_text(encoding="utf-8"))):
            for muster, name in VERBOTEN:
                if muster.search(text):
                    treffer.append(f"{path.relative_to(DATA)}: {name}: {text}")
    assert not treffer, "\n".join(treffer)
