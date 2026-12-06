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
    # Clock times take "um"; fixed phrases are glossed as one unit (see_you=Bis_bald), not word by word.
    (re.compile(r"\bat=an\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b", re.I), "clock time glossed an (use um)"),
    (re.compile(r"\bSee=Sehe\b"), "See=Sehe you=dich (use See_you=Bis_bald)"),
    (re.compile(r"\bHappy=\W*Fr.hlichen\b"), "Happy=Fröhlichen birthday (use Happy_birthday=Alles_Gute_zum_Geburtstag)"),
    (re.compile(r"\bAt=An\s+night\b|\bat=an\s+night\b"), "at=an night (use at_night)"),
    (re.compile(r"\bIn=In\s+the=dem\s+end\b"), "In=In the=dem end (use In_the_end=Am_Ende)"),
    (re.compile(r"\bin=in\s+the=der\s+morning\b", re.I), "in=in the=der morning (use in_the_morning=am_Morgen)"),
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


# Object "it" must take the gender of its referent (never a blanket "es").
GENUS_ANTWORT = {"m": {"ihn", "ihm"}, "f": {"sie", "ihr"}, "n": {"es", "ihm"}}
ERKLAEREN_GENUS = {
    "Banane": "f", "Zoo": "m", "Fußball": "m", "Stuhl": "m", "Baum": "m", "Schnee": "m", "Mond": "m",
    "Kuchen": "m", "Schokolade": "f", "Musik": "f", "Sirene": "f", "Fluss": "m", "Gurke": "f", "Orange": "f",
    "Wasser": "n", "Eis": "n", "Pferd": "n", "Buch": "n", "Bett": "n", "Fahrrad": "n", "Auto": "n", "Handy": "n",
    "Ei": "n", "Brot": "n",
}
# After a preposition the dative applies: a neuter noun is "ihm", never "es".
PRAEPOSITION_OBJEKT = re.compile(r"\b(?:in|on|at|to|with|for|from|over|under)=\S+\s+it[.,!?]?=([^\s.,!?]+)")
# "it" that is not the first word of the sentence (object of a verb or preposition).
ES_OBJEKT = re.compile(r"\S\s+it[.,!?]?=([^\s.,!?]+)")


def test_erklaeren_object_it_follows_the_referent_gender():
    karten = json.loads((DATA / "app" / "erklaeren.json").read_text(encoding="utf-8"))["karten"]
    treffer = []
    for karte in karten:
        genus = ERKLAEREN_GENUS.get(karte["de"])
        for satz in karte["saetze"] if genus else []:
            for m in ES_OBJEKT.finditer(satz):
                if m.group(1) not in GENUS_ANTWORT[genus]:
                    treffer.append(f"{karte['de']}: {satz}")
        for satz in karte["saetze"] if genus == "n" else []:
            for m in PRAEPOSITION_OBJEKT.finditer(satz):
                if m.group(1) != "ihm":
                    treffer.append(f"{karte['de']}: {satz}")
    assert not treffer, "\n".join(treffer)


def test_story_object_it_glosses():
    # g6: only the ball (ihn) and the cap (sie) are caught or thrown; g7: ball ihn, box ihr; g8: desk darunter.
    ordner = DATA / "app" / "geschichten"
    g6 = (ordner / "g6-the-new-boy.json").read_text(encoding="utf-8")
    assert "catches=fängt it.=es" not in g6 and "throws=wirft it=es" not in g6
    g7 = (ordner / "g7-robot-in-the-class.json").read_text(encoding="utf-8")
    assert "in=in it?=es?" not in g7 and "catches=fängt it.=es" not in g7
    g8 = (ordner / "g8-dragon-in-the-park.json").read_text(encoding="utf-8")
    assert "under=unter it!=es!" not in g8


def test_story_baby_article_is_neuter():
    # "the baby" is "das Baby" (singular); "The=Der baby" was a wrong gloss.
    g8 = (DATA / "app" / "geschichten" / "g8-dragon-in-the-park.json").read_text(encoding="utf-8")
    assert not re.search(r"\b[Tt]he=D(?:er|ie) baby=Baby\b", g8)
