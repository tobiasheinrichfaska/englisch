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
    # "at" before a place or time noun is not "an" (at the zoo = im Zoo, at Easter = zu Ostern); "look at" stays "an".
    (re.compile(r"(?:^|\b(?!looks?=)[\w']+=\S+\s+)at=an\s+(?:[\w']+=\S+\s+)?(?:the=\S+\s+)?(?:zoo|school|bakery|house|home|Easter|market|supermarket|shop)\b", re.I), "at=an before a place/time noun (use in/zu/at_the=am)"),
    # "look at" takes the accusative: never the=der/dem after it (look at the=die school).
    (re.compile(r"\blooks?=\S+\s+at=an\s+the=(?:der|dem)\b", re.I), "look at=an the=der/dem (accusative: den/die/das)"),
    (re.compile(r"\bSee=Sehe\b"), "See=Sehe you=dich (use See_you=Bis_bald)"),
    (re.compile(r"\bHappy=\W*Fr.hlichen\b"), "Happy=Fröhlichen birthday (use Happy_birthday=Alles_Gute_zum_Geburtstag)"),
    (re.compile(r"\bAt=An\s+night\b|\bat=an\s+night\b"), "at=an night (use at_night)"),
    (re.compile(r"\bIn=In\s+the=dem\s+end\b"), "In=In the=dem end (use In_the_end=Am_Ende)"),
    (re.compile(r"\bin=in\s+the=der\s+morning\b", re.I), "in=in the=der morning (use in_the_morning=am_Morgen)"),
    # "on TV" is "im Fernsehen" (one unit), "the TV man" is "der Fernsehmann".
    (re.compile(r"\bon=auf\s+TV!?=Fernsehen", re.I), "on=auf TV=Fernsehen (use on_TV=im_Fernsehen)"),
    # "home" after a motion verb is "nach Hause", not "zuhause" (= at home); "Are you lost?" is "verirrt", not "verloren".
    (re.compile(r"\b(?:fly|go|goes|come|comes|walk|walks|run|runs|get|gets)=\S+\s+home\W*=zuhause", re.I), "motion verb + home=zuhause (use nach_Hause)"),
    (re.compile(r"\blost\W*=verloren", re.I), "lost=verloren (use verirrt)"),
    # An adjective inside a title is lowercase in German (The=Der new=neue Boy=Junge), only nouns are capitalised.
    (re.compile(r"[\w']+=[\w'?!.,]+\s+New=Neue\b"), "capitalised adjective New=Neue inside a title (use New=neue)"),
    # "this" directly before a noun agrees with it (dieser Keks, diese Musik); short "dies" only fits a neuter noun.
    (re.compile(r"\b[Tt]his=\W*[Dd]ies\s+\w+=(?!(?:Foto|Sandwich)\b)[A-ZÄÖÜ]"), "this=dies before a noun that is not neuter (use dieser/diese)"),
    (re.compile(r"\bTV=Fernseher\s+man=Mann\b"), "TV=Fernseher man=Mann (use TV_man=Fernsehmann)"),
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


# Subject "it" takes the gender of its referent as well: "It=Es is=ist very big" for the elephant is wrong,
# it is "Er". Only an impersonal "it" (weather, time) and the neuter stay "Es".
SUBJEKT = {"m": "Er", "f": "Sie", "n": "Es"}
ERKLAEREN_GENUS_SUBJEKT = {
    **ERKLAEREN_GENUS,
    "Elefant": "m", "Giraffe": "f", "Affe": "m", "Löwe": "m", "Pinguin": "m", "Känguru": "n", "Apfel": "m",
    "Sonne": "f", "Hund": "m", "Katze": "f", "Kaninchen": "n", "Huhn": "n", "Pizza": "f", "Schule": "f",
    "Geburtstag": "m", "Regen": "m", "Bus": "m", "Zug": "m", "Vogel": "m", "Weihnachten": "n",
    # a profession is named as a concept ("Es ist ein Beruf"), not as a person
    "Lehrer": "n", "Arzt": "n",
}
SUBJEKT_ES = re.compile(r"(?:^|[.!?]\s+)It=(\w+)\s")


def test_erklaeren_subject_it_follows_the_referent_gender():
    karten = json.loads((DATA / "app" / "erklaeren.json").read_text(encoding="utf-8"))["karten"]
    unbekannt = [k["de"] for k in karten if k["de"] not in ERKLAEREN_GENUS_SUBJEKT]
    assert not unbekannt, f"give these cards a gender in ERKLAEREN_GENUS_SUBJEKT: {unbekannt}"
    treffer = []
    for karte in karten:
        soll = SUBJEKT[ERKLAEREN_GENUS_SUBJEKT[karte["de"]]]
        for satz in karte["saetze"]:
            for m in SUBJEKT_ES.finditer(satz):
                if m.group(1) != soll:
                    treffer.append(f"{karte['de']} (want {soll}): {satz}")
    assert not treffer, "\n".join(treffer)


# Stories: "The dog=Hund ... . It=" in one line, the referent is the noun just named.
GESCHICHTEN_GENUS = {
    "dog": "m", "hedgehog": "m", "tree": "m", "ball": "m", "bird": "m", "kite": "m", "cage": "m", "biscuit": "m",
    "cake": "m", "shoe": "m", "tiger": "m", "cap": "f", "banana": "f", "lemonade": "f", "bag": "f", "cat": "f",
}
GENUS_NOMINATIV = {"m": {"Er", "er"}, "f": {"Sie", "sie"}}
NENNUNG_DANN_IT = re.compile(r"\b[Tt]he=\w+\s+(\w+)=\w+[^.!?]*[.!?]=?\S*\s+[“\"]?[Ii]t=(\w+)\s")


def test_story_subject_it_after_a_named_noun_follows_its_gender():
    treffer = []
    for path in sorted((DATA / "app" / "geschichten").glob("*.json")):
        for text in strings(json.loads(path.read_text(encoding="utf-8"))):
            for m in NENNUNG_DANN_IT.finditer(text):
                genus = GESCHICHTEN_GENUS.get(m.group(1))
                if genus and m.group(2) not in GENUS_NOMINATIV[genus]:
                    treffer.append(f"{path.name}: {text}")
    assert not treffer, "\n".join(treffer)


# Exact old glosses found by the audit that must not come back (the referent is named in the data around them).
ALTE_GLOSSEN = {
    "geschichten/g2-picnic.json": ["dog=Hund is=ist small.=klein. It=Es", "\"It=Es is=ist brown", "\"It=Es eats=isst a=eine banana"],
    "geschichten/g4-night-in-the-tent.json": ["\"It=Es is=ist very=sehr small", "\"It=Es sleeps=schläft"],
    "geschichten/g5-where-is-bobo.json": ["it=es is=ist my=meine banana", "it=es is=ist not=nicht open"],
    "geschichten/g6-the-new-boy.json": ["It=Es is=ist from=von my=meiner grandma", "It=Es flies=fliegt", "It=Es likes=mag the=die cap",
                                         "“It=“Es is=ist in=in a=einem tree"],
    "gefuehle.json": ["\"It=Es is=ist hungry", "because=weil it=es is=ist hungry.=hungrig.\", \"bild\": \"🐯\""],
    "gespraeche/d2-likes.json": ["It=Es is=ist at_home", "Is=Ist it=es big?", "Oh,=Oh, it=es is=ist small!", "It=Es is=ist a=ein big=großer dog"],
    "gespraeche/d3-school.json": ["need=brauche it.=es.", "Is=Ist it=es in=in your=deinem pencil_case", "It=Es is=ist under=unter your=deinem chair"],
    "gespraeche/d7-market.json": ["It=Es is=ist very=sehr big!=groß! Three", "it=es is=ist very=sehr small!", "One=Ein apple?=Apfel? It=Es"],
    "gespraeche/d8-town.json": ["see=sehen it!=es!", "Where=Wo is=ist it?=es?", "dann right.=rechts. It=Es is=ist next_to"],
    "gespraeche/d9-help.json": ["It=Es is=ist on=auf the=der left", "It=Es is=ist over=dort there.", "It=Es is=ist near=nahe the=dem park"],
}


def test_audit_round_4_glosses_stay_fixed():
    treffer = []
    for datei, alt in ALTE_GLOSSEN.items():
        text = (DATA / "app" / datei).read_text(encoding="utf-8")
        treffer += [f"{datei}: {a!r}" for a in alt if a in text]
    assert not treffer, "\n".join(treffer)


def test_homework_is_plural_in_the_gloss():
    # "homework" is uncountable in English but "Hausaufgaben" is plural: sind, not ist; Sie, not Es.
    text = (DATA / "app" / "geschichten" / "g7-robot-in-the-class.json").read_text(encoding="utf-8")
    assert not re.search(r"[Hh]omework=Hausaufgaben is=ist", text)
    assert not re.search(r"homework\.=Hausaufgaben\.\s+It=Es", text)
    # Any text with "homework" glossed "Hausaufgaben" must not pair it with a singular verb gloss
    # (this=Dies is=ist my=meine homework!=Hausaufgaben! slipped through the patterns above).
    treffer = []
    for satz in strings(json.loads(text)):
        if re.search(r"homework[.!?”]*=Hausaufgaben", satz) and re.search(r"\bis=ist\b|\bIt=Es\b|=Dies\b", satz):
            treffer.append(satz)
    assert not treffer, "\n".join(treffer)


def _wort(s):
    return re.sub(r"[^\w]", "", s).lower()


def test_no_doubled_german_word_in_a_gloss():
    # Two neighbouring units of different English words must not end/start with the same German word
    # (under=unter it=darunter), nor may the second be "da" + the first (a preposition glossed twice).
    # A repeated English word (beep, beep) is a legitimate repetition.
    treffer = []
    for path in sorted(DATA.rglob("*.json")):
        for text in strings(json.loads(path.read_text(encoding="utf-8"))):
            einheiten = [e.split("=", 1) for e in text.split() if "=" in e]
            for (en1, de1), (en2, de2) in zip(einheiten, einheiten[1:]):
                a, b = _wort(de1).split("_")[-1], _wort(de2).split("_")[0]
                doppelt = a == b and _wort(en1) != _wort(en2)
                da_praep = len(a) > 2 and b.startswith("da") and b.endswith(a)
                if a and (doppelt or da_praep):
                    treffer.append(f"{path.relative_to(DATA)}: {en1}={de1} {en2}={de2}: {text}")
    assert not treffer, "\n".join(treffer)


def test_german_gloss_never_carries_english_quotes_in_app_data_or_sheets():
    """Every German UI text uses „…“; the gloss line must too (the English line keeps “…”)."""
    from build import load_documents, load_vocab_store
    from src.logic.decode import parse_decoded
    from src.render.html_page import interlinear

    app = json.loads((DATA.parent / "app/src/daten/uebungen.json").read_text(encoding="utf-8"))
    tokens = []

    def sammle(node):
        if isinstance(node, dict):
            if "en" in node and "de" in node and isinstance(node["de"], str):
                tokens.append(node)
            for x in node.values():
                sammle(x)
        elif isinstance(node, list):
            for x in node:
                sammle(x)

    sammle(app)
    assert tokens
    assert not [t for t in tokens if "”" in t["de"]], "closing English quote in a de gloss"
    assert not [t for t in tokens if t["de"].startswith("“")], "opening English quote in a de gloss"
    assert any("„" in t["de"] for t in tokens)
    assert any("“" in t["en"] for t in tokens) and any("”" in t["en"] for t in tokens)

    for seite in sorted((DATA.parent / "stunden").glob("*.html")):
        html = seite.read_text(encoding="utf-8")
        for de in re.findall(r'<span class="de">(.*?)</span>', html):
            assert "”" not in de and not de.startswith("“"), f"{seite.name}: {de}"

    quellen = 0
    for path in sorted(DATA.rglob("*.json")):
        for text in strings(json.loads(path.read_text(encoding="utf-8"))):
            if "=" in text and re.search("[“”]", text):
                quellen += 1
                html = interlinear(text)
                for de in re.findall(r'<span class="de">(.*?)</span>', html):
                    assert "”" not in de and not de.startswith("“"), f"{path.name}: {text}"
                for t in parse_decoded(text):
                    assert "”" not in t.de and not t.de.startswith("“")
    assert quellen


def test_g8_penguins_befriend_two_dragon_friends_not_big_ones():
    # The dragon is small; the last penguin line once called the two new friends "big".
    szenen = json.loads((DATA / "app" / "geschichten" / "g8-dragon-in-the-park.json").read_text(encoding="utf-8"))["szenen"]
    zeilen = {s["id"]: [z["text"] for z in s["zeilen"]] for s in szenen}
    assert "big" not in zeilen["pinguine"][-1].lower()
    assert zeilen["pinguine"][-1] == ("Now=Jetzt the=die penguins=Pinguine have=haben two=zwei dragon=Drachen friends.=Freunde.")



# Adults outside the family (the teacher Mrs Green, Mr Brown, Mr White) are addressed with "Sie", as in
# "thank=danke you,=Ihnen, Mrs=Frau Green" (g7). Family, children, animals and the conversations' figures stay "du".
DU_FORM = re.compile(r"=\W*(?:du|dich|dir|dein\w*|[Ss]chau|[Kk]omm|stehen)\W*(?=\s|$)")
ANREDE_ERWACHSENER = re.compile(r"\b(?:Mrs|Mr)=\W*(?:Frau|Herr)\s+\w+[,!.]\W*=")
# Lines that speak to the teacher without naming her in the same line.
AN_DIE_LEHRERIN = {
    "g5-where-is-bobo.json": ["at=an your="],
    "g7-robot-in-the-class.json": ["But=Aber look="],
}


def test_adults_outside_the_family_are_addressed_with_sie():
    treffer = []
    for path in sorted((DATA / "app" / "geschichten").glob("*.json")):
        stuecke = AN_DIE_LEHRERIN.get(path.name, [])
        for text in strings(json.loads(path.read_text(encoding="utf-8"))):
            if "“" not in text:
                continue
            rede = text.split("“", 1)[1]  # the spoken part; narration may name Mrs Green without addressing her
            if (ANREDE_ERWACHSENER.search(rede) or any(s in text for s in stuecke)) and DU_FORM.search(rede):
                treffer.append(f"{path.name}: {text}")
    assert not treffer, "\n".join(treffer)


def test_kangaroo_helper_word_is_pouch():
    # A kangaroo's Beutel is a "pouch"; "bag" is the Tasche of the book card.
    karten = json.loads((DATA / "app" / "erklaeren.json").read_text(encoding="utf-8"))["karten"]
    hilfen = next(k["hilfen"] for k in karten if k["wort"] == "kangaroo")
    assert {"en": "bag", "de": "Beutel"} not in hilfen
    assert {"en": "pouch", "de": "Beutel"} in hilfen


def test_river_helper_word_is_bank():
    # British English: a river's Ufer is its "bank"; "shore" belongs to the sea or a lake.
    karten = json.loads((DATA / "app" / "erklaeren.json").read_text(encoding="utf-8"))["karten"]
    hilfen = next(k["hilfen"] for k in karten if k["wort"] == "river")
    assert {"en": "shore", "de": "Ufer"} not in hilfen
    assert {"en": "bank", "de": "Ufer"} in hilfen


def test_cucumber_helper_word_is_gherkin():
    # British English: an Essiggurke is a "gherkin"; "pickle" is North American in that sense.
    karten = json.loads((DATA / "app" / "erklaeren.json").read_text(encoding="utf-8"))["karten"]
    hilfen = next(k["hilfen"] for k in karten if k["wort"] == "cucumber")
    assert {"en": "pickle", "de": "Essiggurke"} not in hilfen
    assert {"en": "gherkin", "de": "Essiggurke"} in hilfen
