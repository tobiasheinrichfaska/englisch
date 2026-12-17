"""Example cards quoted in manual_tests/ must exist in the app data (#224, R82-B1)."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATEN = ROOT / "app" / "src" / "daten" / "uebungen.json"
ZITAT = re.compile(r"„([^„“]*)“")
RECHNUNG = re.compile(r"\b(plus|minus|times|divided by)\b.*\bis\b")
ENDE = re.compile(r"\s*(\?|…|\.\.\.)\s*$")


def rechenbeispiele():
    """Quoted English arithmetic examples in the manual tests, without a trailing „?“ or „…“."""
    for datei in sorted((ROOT / "manual_tests").glob("*.md")):
        for nr, zeile in enumerate(datei.read_text(encoding="utf-8").splitlines(), 1):
            for zitat in ZITAT.findall(zeile):
                if RECHNUNG.search(zitat):
                    yield f"{datei.name}:{nr}", ENDE.sub("", zitat).strip()


def test_rechenbeispiele_gefunden():
    assert len(list(rechenbeispiele())) >= 5


def test_rechenbeispiele_stehen_in_den_daten():
    texte = set()

    def sammeln(o):
        if isinstance(o, dict):
            for v in o.values():
                sammeln(v)
        elif isinstance(o, list):
            for v in o:
                sammeln(v)
        elif isinstance(o, str):
            texte.add(o)

    sammeln(json.loads(DATEN.read_text(encoding="utf-8")))
    fehlend = [(ort, beispiel) for ort, beispiel in rechenbeispiele()
               if not any(t.startswith(beispiel) for t in texte)]
    assert not fehlend, f"example cards no longer in the app data: {fehlend}"
