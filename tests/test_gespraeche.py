"""Every reachable path of a conversation must make sense (audit findings must not come back)."""

import json
import re
from pathlib import Path

ORDNER = Path(__file__).parent.parent / "data" / "app" / "gespraeche"


def laden(name):
    daten = json.loads((ORDNER / f"{name}.json").read_text(encoding="utf-8"))
    return daten["start"], {s["id"]: s for s in daten["schritte"]}


def pfade(name):
    """Yield every path from the start as a list of (step id, option text); loops are cut."""
    start, schritte = laden(name)

    def gehe(sid, bisher):
        for opt in schritte[sid]["optionen"]:
            weg = bisher + [(sid, opt["text"])]
            if opt.get("ziel") and opt["ziel"] not in {s for s, _ in weg}:
                yield from gehe(opt["ziel"], weg)
            else:
                yield weg

    yield from gehe(start, [])


def test_bring_a_ball_only_after_football():
    for name in ("d5-plans", "d6-weekend"):
        for weg in pfade(name):
            for i, (sid, text) in enumerate(weg):
                if "Bring=Bring a=einen ball" in text:
                    davor = " ".join(t for _, t in weg[:i])
                    assert "ootball" in davor, f"{name}: {[s for s, _ in weg]}"


def test_bring_a_ball_only_when_the_last_plan_is_football():
    # A cinema or zoo plan that is not dropped again must never lead to "Bring a ball!".
    for name in ("d5-plans", "d6-weekend"):
        for weg in pfade(name):
            plan = None
            for sid, text in weg:
                if "Bring=Bring a=einen ball" in text:
                    assert plan == "football", f"{name}: {[s for s, _ in weg]} (last plan: {plan})"
                for wort in ("cinema", "zoo", "football"):
                    if wort in text.lower():
                        plan = wort


def test_help_conversation_thanks_only_after_help_was_given():
    geholfen = {"a1", "a3", "a4", "a5"}
    for weg in pfade("d9-help"):
        ids = [s for s, _ in weg]
        for i, (sid, text) in enumerate(weg):
            if text.startswith("Thank"):
                assert geholfen & set(ids[:i]), f"{ids}"


def test_help_conversation_answers_sorry_slowly_with_an_offer_not_a_greeting():
    # B asks "Sorry? Slowly, please." and then states a wish (b3); A's reply in between must not be a
    # greeting or "How are you?" that B then ignores.
    _, schritte = laden("d9-help")
    for opt in schritte["a2"]["optionen"]:
        assert "How=Wie are=geht" not in opt["text"], opt["text"]
        assert "help=helfen you?" in opt["text"], opt["text"]


def test_only_the_help_conversation_asks_to_speak_slowly():
    # "Sorry? Slowly, please." needs a line worth repeating and an answer that repeats it; only d9-help is built for it.
    for datei in sorted(ORDNER.glob("*.json")):
        if datei.stem == "d9-help":
            continue
        assert "Slowly" not in datei.read_text(encoding="utf-8"), datei.stem


def test_every_step_of_every_conversation_is_reachable():
    for datei in sorted(ORDNER.glob("*.json")):
        daten = json.loads(datei.read_text(encoding="utf-8"))
        ziele = {o["ziel"] for s in daten["schritte"] for o in s["optionen"] if "ziel" in o} | {daten["start"]}
        assert {s["id"] for s in daten["schritte"]} - ziele == set(), datei.stem


def klar(text):
    """The spoken text of an option without its glosses ('word=Wort' becomes 'word')."""
    return re.sub(r"=\S+", "", text)


# (conversation, marker, what must have been said earlier on EVERY path that reaches a line with the marker)
VORAUSSETZUNGEN = [
    ("d8-town", r"Penguins do not run|Penguins swim", r"penguin"),
    ("d8-town", r"You are big and I am small", r"I am (very )?big"),
    ("d8-town", r"A giraffe in the swimming_pool", r"giraffe"),
    ("d8-town", r"I am small", r"I am (very )?big"),
    ("d7-market", r"hungry monkey", r"hungry"),
    ("d7-market", r"this apple", r"apple"),
    # Juice is ordered without a size, so A must not echo one that B never said.
    ("d7-market", r"\b(big|small) juice", r"\b(big|small)\b"),
]

# (conversation, marker, text that must never follow it on the same path)
WIDERSPRUECHE = [
    # Water is free, so no size and no price may follow an order of water.
    ("d4-cafe", r"Water, please", r"\b(big|small)\b|pounds"),
]


def test_persona_and_fact_lines_only_after_they_were_established():
    for name, marker, noetig in VORAUSSETZUNGEN:
        for weg in pfade(name):
            for i, (sid, text) in enumerate(weg):
                if re.search(marker, klar(text)):
                    davor = " ".join(klar(t) for _, t in weg[:i])
                    assert re.search(noetig, davor, re.I), f"{name}: {[s for s, _ in weg]}: {klar(text)!r} needs {noetig!r}"


def test_the_grandpa_dog_line_offering_a_visit_comes_only_after_a_visit_was_mentioned():
    # B asks "Can I come too?" to the grandpa's dog: A must have said before that A visits the grandpa.
    for weg in pfade("d6-weekend"):
        ids = [s for s, _ in weg]
        if "opa-hund" in ids and ids.index("opa-hund") + 1 < len(ids) and ids[ids.index("opa-hund") + 1] == "mitkommen":
            davor = " ".join(klar(t) for _, t in weg[:ids.index("opa-hund")])
            assert re.search(r"\bvisit my grandpa\b", davor), f"{ids}: nobody mentioned the visit"


def test_no_line_contradicts_an_earlier_one_on_the_same_path():
    for name, marker, verboten in WIDERSPRUECHE:
        for weg in pfade(name):
            for i, (sid, text) in enumerate(weg):
                if re.search(marker, klar(text)):
                    danach = " ".join(klar(t) for _, t in weg[i + 1:])
                    assert not re.search(verboten, danach), f"{name}: {[s for s, _ in weg]}: {danach!r}"


# Topic words (plans, places, food) that a later line may refer back to. Every first mention of one of them on a path
# (not in the opening line) must be a deliberate new proposal or new fact; each one is reviewed by hand and listed
# here as (conversation, step id, word). A new first mention fails the test until someone has checked that the line
# does not presuppose the topic (e.g. "And then football!" on a path without football).
THEMENWOERTER = set("football ball play cinema zoo park pizza ice_cream cake homework school library station "
                    "swimming_pool tomorrow money".split())
NEUE_THEMEN = {
    ("d10-shop", "b1", "pizza"),
    ("d2-likes", "bored", "ice_cream"),
    ("d2-likes", "fussball", "play"),
    ("d2-likes", "und", "football"),
    ("d2-likes", "wie", "ice_cream"),
    ("d4-cafe", "hilfe", "ice_cream"),
    ("d4-cafe", "zahlen", "money"),
    ("d5-plans", "bis-dann", "ball"),
    ("d5-plans", "bored", "football"),
    ("d5-plans", "bored", "play"),
    ("d5-plans", "bored", "zoo"),
    ("d5-plans", "eis", "pizza"),
    ("d5-plans", "fuenf", "pizza"),
    ("d5-plans", "fussball", "cinema"),
    ("d5-plans", "geld", "park"),
    ("d5-plans", "hausaufgaben", "football"),
    ("d5-plans", "hausaufgaben", "park"),
    ("d5-plans", "hunger", "ice_cream"),
    ("d5-plans", "kalt", "cinema"),
    ("d5-plans", "kino", "money"),
    ("d5-plans", "nachher", "homework"),
    ("d5-plans", "pizza", "ice_cream"),
    ("d5-plans", "schade", "tomorrow"),
    ("d5-plans", "wo-wann", "park"),
    ("d5-plans", "wo-wann", "school"),
    ("d6-weekend", "erzaehlen", "cinema"),
    ("d6-weekend", "erzaehlen", "homework"),
    ("d6-weekend", "faul", "homework"),
    ("d6-weekend", "nett", "football"),
    ("d6-weekend", "oma-fussball", "play"),
    ("d6-weekend", "oma-kommt", "cake"),
    ("d6-weekend", "wochenende", "football"),
    ("d6-weekend", "wochenende", "play"),
    ("d6-weekend", "zeit", "ball"),
    ("d7-market", "ja-zehn", "money"),
    ("d7-market", "zahlen", "money"),
    ("d8-town", "bahnhof", "park"),
    ("d8-town", "buecherei", "school"),
    ("d8-town", "computer", "play"),
    ("d8-town", "fischladen", "station"),
    ("d8-town", "laden", "park"),
    ("d8-town", "park", "zoo"),
    ("d8-town", "psst", "park"),
    ("d8-town", "schwimmbad", "park"),
    ("d8-town", "schwimmbad", "zoo"),
    ("d8-town", "tierbuecher", "park"),
    ("d8-town", "wasser", "park"),
    ("d8-town", "wasser", "zoo"),
    ("d8-town", "zoo-weg", "park"),
    ("d9-help", "a3", "park"),
}


def test_topic_words_are_only_referred_to_after_an_earlier_line_introduced_them():
    for datei in sorted(ORDNER.glob("*.json")):
        name = datei.stem
        for weg in pfade(name):
            davor = set()
            for i, (sid, text) in enumerate(weg):
                woerter = set(re.findall(r"[a-z_']+", klar(text).lower()))
                if i > 0:
                    for wort in sorted((woerter & THEMENWOERTER) - davor):
                        assert (name, sid, wort) in NEUE_THEMEN, (
                            f"{name}: {[s for s, _ in weg]}: {klar(text)!r} mentions {wort!r} that no earlier line has")
                davor |= woerter


def test_the_topic_list_has_no_stale_entries():
    gebraucht = set()
    for datei in sorted(ORDNER.glob("*.json")):
        for weg in pfade(datei.stem):
            davor = set()
            for i, (sid, text) in enumerate(weg):
                woerter = set(re.findall(r"[a-z_']+", klar(text).lower()))
                if i > 0:
                    gebraucht |= {(datei.stem, sid, w) for w in (woerter & THEMENWOERTER) - davor}
                davor |= woerter
    assert NEUE_THEMEN - gebraucht == set()


def test_help_conversation_gender_of_it_matches_the_place_asked_for():
    # a4 follows a1 (toilet, "Sie") and a3 (market, "Er") through b4/b5: its "It" must not be gendered.
    for weg in pfade("d9-help"):
        ort = None
        for sid, text in weg:
            for wort, genus in (("toilet", "Sie"), ("market", "Er")):
                if wort in klar(text).lower() and "Where" in klar(text):
                    ort = genus
            for gloss in re.findall(r"\bIt=(Er|Sie|Es)\b", text):
                if ort is not None:
                    assert gloss == ort, f"{[s for s, _ in weg]}: {text!r}"


def test_weekend_invitations_keep_the_weekday_already_named():
    # After a Sunday question or answer, a later "Come on Saturday!" contradicts it; only the explicit
    # switch "Saturday? Sorry" -> "Then Sunday?" (step `sorry`) may change the day.
    for weg in pfade("d6-weekend"):
        tag = None
        for sid, text in weg:
            genannt = set(re.findall(r"\b(Saturday|Sunday)\b", text))
            if genannt and tag and sid != "sorry":
                assert genannt == {tag}, f"{[s for s, _ in weg]}: {text} after {tag}"
            if genannt:
                tag = sorted(genannt)[-1]
