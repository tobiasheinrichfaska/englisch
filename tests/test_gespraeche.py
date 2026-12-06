"""Every reachable path of a conversation must make sense (audit findings must not come back)."""

import json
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
