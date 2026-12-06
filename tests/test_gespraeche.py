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


def test_no_line_contradicts_an_earlier_one_on_the_same_path():
    for name, marker, verboten in WIDERSPRUECHE:
        for weg in pfade(name):
            for i, (sid, text) in enumerate(weg):
                if re.search(marker, klar(text)):
                    danach = " ".join(klar(t) for _, t in weg[i + 1:])
                    assert not re.search(verboten, danach), f"{name}: {[s for s, _ in weg]}: {danach!r}"
