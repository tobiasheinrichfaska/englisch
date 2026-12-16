"""Build every lesson (data/lessons/) into stunden/<file>.html, and the app data.

Usage: python build.py            # validate + build all
       python build.py --check    # validate only
"""

import json
import sys
from pathlib import Path

from src.logic.app_export import app_daten, sprechtexte, validate_menu
from src.logic.lesson import duplicate_errors, resolve_vocab, validate_lesson
from src.render.html_page import render_lesson

ROOT = Path(__file__).parent
DATA = ROOT / "data"
OUT = ROOT / "stunden"
APP_MENU = DATA / "app.json"
APP_OUT = ROOT / "app" / "src" / "daten" / "uebungen.json"
# Every text the app reads aloud — input of tools/vorlesen.py (the MP3 files).
APP_TEXTE = ROOT / "app" / "src" / "daten" / "sprechtexte.json"


class DatenFehler(ValueError):
    """A data file that cannot be read; `datei` is the file to name in the FEHLER line."""

    def __init__(self, datei: str, text: str):
        super().__init__(text)
        self.datei = datei


class VokabelFehler(DatenFehler):
    """A word list that cannot be stored."""


def load_json(path: Path) -> dict:
    """Reads one data file; a byte-order mark is accepted, any other read failure names the file."""
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise DatenFehler(_dateiname(path), f"kein gültiges JSON (Zeile {exc.lineno}, Spalte {exc.colno}): {exc.msg}") from exc
    except UnicodeDecodeError as exc:
        raise DatenFehler(_dateiname(path), f"keine gültige UTF-8-Datei (Byte {exc.start}): {exc.reason}") from exc


def _dateiname(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return path.name


def load_vocab_store(ordner: Path = DATA / "vocab") -> dict[str, dict]:
    """The word lists by their `id`; a second file with the same id is refused, never one silently replaced."""
    sets, dateien = {}, {}
    for p in sorted(ordner.glob("*.json")):
        vocab_set = load_json(p)
        set_id = vocab_set.get("id") if isinstance(vocab_set, dict) else None
        if not isinstance(set_id, str) or not set_id:
            raise VokabelFehler(p.name, "'id' fehlt oder ist kein nichtleerer Text")
        if set_id in sets:
            raise VokabelFehler(p.name, f"{dateien[set_id]} und {p.name} haben beide die id '{set_id}' — eine umbenennen")
        sets[set_id], dateien[set_id] = vocab_set, p.name
    return sets


def load_app_inhalte() -> dict[str, dict]:
    """Content of the app's own exercises: data/app/<name>.json by name."""
    return {p.stem: load_json(p) for p in sorted((DATA / "app").glob("*.json"))}


def load_geschichten(ordner: Path = DATA / "app") -> dict[str, dict]:
    """The app's story and conversation files by name: <ordner>/geschichten/<id>.json (levels of
    „Geschichten“, some with choices) and <ordner>/gespraeche/<id>.json (levels of „Gespräche“). Both share
    one name space — a story and a conversation of the same name are refused, never one silently replaced."""
    dateien = [*sorted((ordner / "geschichten").glob("*.json")), *sorted((ordner / "gespraeche").glob("*.json"))]
    alle: dict[str, dict] = {}
    dateinamen: dict[str, str] = {}
    for p in dateien:
        if p.stem in alle:
            raise DatenFehler(_dateiname(p), f"a story and a conversation are both named '{p.stem}' ({dateinamen[p.stem]} and {_dateiname(p)}) — rename one of them")
        alle[p.stem] = load_json(p)
        dateinamen[p.stem] = _dateiname(p)
    return alle


def load_documents(store: dict[str, dict], rohe: list[dict] | None = None) -> list[dict]:
    """All lessons with vocab references resolved (an unknown reference becomes an `_error` entry).
    `rohe` replaces the lessons read from data/lessons/ (tests)."""
    docs = []
    for doc in rohe if rohe is not None else [load_json(p) for p in sorted((DATA / "lessons").glob("*.json"))]:
        try:
            docs.append(resolve_vocab(doc, store))
        except KeyError as exc:
            docs.append(dict(doc, _error=f"unknown vocab set {exc}"))
        except ValueError as exc:  # a known set that lacks a key
            docs.append(dict(doc, _error=str(exc)))
    return docs


def main(argv: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # umlauts in Git Bash / piped output
    try:
        return _main(argv)
    except DatenFehler as exc:
        print(f"FEHLER {exc.datei}: {exc}")
        return 1


def _main(argv: list[str]) -> int:
    vocab = load_vocab_store()
    docs = load_documents(vocab)
    failed = False
    for doc in docs:
        for err in ([doc["_error"]] if "_error" in doc else validate_lesson(doc)):
            print(f"FEHLER {doc.get('id', '?')}: {err}")
            failed = True
    for err in duplicate_errors(docs):
        print(f"FEHLER: {err}")
        failed = True
    menu = load_json(APP_MENU)
    by_id = {d["id"]: d for d in docs}
    inhalte = load_app_inhalte()
    geschichten = load_geschichten()
    for err in validate_menu(menu, by_id, vocab, inhalte, geschichten):
        print(f"FEHLER {APP_MENU.name}: {err}")
        failed = True
    if failed:
        return 1
    if "--check" in argv:
        print(f"OK: {len(docs)} Dokument(e) und das App-Menü gültig")
        return 0
    OUT.mkdir(exist_ok=True)
    for doc in docs:
        target = OUT / f"{doc['file']}.html"
        target.write_text(render_lesson(doc), encoding="utf-8", newline="\n")
        print(f"geschrieben: {target.relative_to(ROOT)}")
    APP_OUT.parent.mkdir(parents=True, exist_ok=True)
    daten = app_daten(menu, by_id, vocab, inhalte, geschichten)
    APP_OUT.write_text(json.dumps(daten, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"geschrieben: {APP_OUT.relative_to(ROOT)}")
    texte = sprechtexte(daten)
    APP_TEXTE.write_text(json.dumps(texte, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"geschrieben: {APP_TEXTE.relative_to(ROOT)} ({len(texte)} Sprechtexte)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
