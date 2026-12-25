import re
import shutil
import subprocess
from pathlib import Path
from urllib.parse import unquote

import pytest

TOOLS = Path(__file__).resolve().parent.parent / "tools"
POWERSHELL = shutil.which("powershell")


@pytest.mark.skipif(POWERSHELL is None, reason="Windows PowerShell missing (scripts run only on Windows)")
@pytest.mark.parametrize("script", sorted(TOOLS.glob("*.ps1")), ids=lambda p: p.name)
def test_powershell_scripts_parse_in_windows_powershell(script):
    """Typographic quotes „ “ end a double-quoted string in PowerShell (regression)."""
    befehl = (
        "$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile("
        f"'{script}', [ref]$null, [ref]$e); $e | ForEach-Object {{ $_.Message }}"
    )
    lauf = subprocess.run([POWERSHELL, "-NoProfile", "-Command", befehl], capture_output=True, text=True, timeout=60)
    assert lauf.returncode == 0
    assert lauf.stdout.strip() == "", lauf.stdout


@pytest.mark.parametrize("script", sorted(TOOLS.glob("*.ps1")), ids=lambda p: p.name)
def test_powershell_scripts_with_non_ascii_carry_a_utf8_bom(script):
    """Windows PowerShell 5.1 reads a script without BOM in the ANSI code page: the dash „–“ (UTF-8 E2 80 93)
    then holds 0x93, a quote mark there, and the script no longer parses (regression)."""
    data = script.read_bytes()
    if all(b < 0x80 for b in data):
        return
    assert data.startswith(b"\xef\xbb\xbf"), f"{script.name}: UTF-8 with BOM needed"


@pytest.mark.skipif(POWERSHELL is None, reason="Windows PowerShell missing (scripts run only on Windows)")
def test_print_pdf_reports_a_sheet_the_browser_did_not_write(tmp_path):
    """A browser that writes nothing left the old PDF in place and still said „PDF: …“ (regression)."""
    (tmp_path / "blatt.html").write_text("<p>x</p>", encoding="utf-8")
    (tmp_path / "blatt.pdf").write_bytes(b"old")
    stumm = tmp_path / "stumm.cmd"
    stumm.write_text("@exit /b 0\n", encoding="ascii")
    lauf = subprocess.run(
        [POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(TOOLS / "print-pdf.ps1"),
         "-Ordner", str(tmp_path), "-Browser", str(stumm)],
        capture_output=True, text=True, timeout=120,
    )
    assert lauf.returncode == 1, lauf.stdout + lauf.stderr
    assert "FEHLER" in lauf.stdout
    assert (tmp_path / "blatt.pdf").read_bytes() == b"old"


@pytest.mark.skipif(POWERSHELL is None, reason="Windows PowerShell missing (scripts run only on Windows)")
def test_print_pdf_reports_a_pdf_it_could_not_replace(tmp_path):
    """The old PDF open in a viewer: the move failed, the script still said „PDF: …“ and ended with 0."""
    (tmp_path / "blatt.html").write_text("<p>x</p>", encoding="utf-8")
    (tmp_path / "blatt.pdf").write_bytes(b"old")
    schreibt = tmp_path / "schreibt.cmd"
    schreibt.write_text('@echo new> "%~dp0blatt.neu.pdf"\n', encoding="ascii")
    with (tmp_path / "blatt.pdf").open("rb"):  # held open: Windows refuses to replace it
        lauf = subprocess.run(
            [POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(TOOLS / "print-pdf.ps1"),
             "-Ordner", str(tmp_path), "-Browser", str(schreibt)],
            capture_output=True, text=True, timeout=120,
        )
    assert lauf.returncode == 1, lauf.stdout + lauf.stderr
    assert "FEHLER" in lauf.stdout
    assert (tmp_path / "blatt.pdf").read_bytes() == b"old"
    assert not (tmp_path / "blatt.neu.pdf").exists()


@pytest.mark.skipif(POWERSHELL is None, reason="Windows PowerShell missing (scripts run only on Windows)")
@pytest.mark.parametrize("ordner", ["Kurs #1", "a%20b", "Kurs [1]"])
def test_print_pdf_gives_the_browser_the_address_of_the_sheet(tmp_path, ordner):
    """Regression: with „#“ or „%20“ in the path Edge printed its error page, which replaced the PDF; a folder with
    brackets was read as a pattern."""
    (tmp_path / ordner).mkdir()
    (tmp_path / ordner / "blatt.html").write_text("<p>x</p>", encoding="utf-8")
    browser = tmp_path / "browser.cmd"
    browser.write_text('@echo %* > "%~dp0args.txt"\n', encoding="ascii")
    lauf = subprocess.run(
        [POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(TOOLS / "print-pdf.ps1"),
         "-Ordner", str(tmp_path / ordner), "-Browser", str(browser)],
        capture_output=True, text=True, timeout=120,
    )
    assert (tmp_path / "args.txt").is_file(), lauf.stdout + lauf.stderr
    adresse = re.search(r'"file:///([^"]+)"', (tmp_path / "args.txt").read_text(encoding="ascii"))[1]
    assert "#" not in adresse
    assert Path(unquote(adresse)) == (tmp_path / ordner / "blatt.html")
