"""Does a story page, a sentence card or an ABC list word fit on its printed A4 sheet? Pure — no HTML.

`.page` has a fixed height with `overflow:hidden`, `.scard` a fixed height: what does not fit is cut off
without a warning. This module estimates the printed height from the text, mirroring the sizes in
`src/render/html_page.py` (keep the two in step), like `MAX_LINES_PER_COLUMN` does for the ABC list.

The estimate errs on the safe side: character widths are those of DejaVu Sans Bold (the widest font of the
stack, wider than Segoe UI) plus 2 %, and the German gloss is measured with them too. Calibrated against
Chromium renders of the two lessons and of random stories: the estimate was never below the rendered height.
Row heights do not depend on the font: `.page` sets `line-height:1.164` (DejaVu's own), so Segoe UI (1.33 em
by itself, Edge on Windows) prints the same heights.
"""

from math import ceil

from src.logic.decode import parse_decoded

PX_PER_MM = 96 / 25.4

# Advance widths of DejaVu Sans Bold in 1/100 em (measured in Chromium); other characters count as 1.1 em.
_WIDTHS = {
    31: "'", 34: "ijl", 35: " ", 37: "/IJ\\|", 38: ",.’·", 40: ":;", 42: "-", 44: "f", 46: "!()[]", 48: "t",
    49: "r", 50: "_`–°", 52: '"*', 58: "?z", 59: "c", 60: "s", 64: "L", 65: "vxy«»", 66: "„“”", 67: "akä",
    68: "EFTeé", 69: "oö", 70: "0123456789$", 71: "hnu{}ü", 72: "SYbdgpqß", 73: "CPZ", 76: "B", 77: "AKRVXÄ",
    81: "UÜ", 82: "G", 83: "D", 84: "#+<=>HN^~×", 85: "OQÖ", 87: "&", 92: "w", 100: "%@M…—", 104: "m", 110: "W",
}
_EM = {c: w / 100 for w, chars in _WIDTHS.items() for c in chars}
_UNKNOWN_EM = 1.1
SAFETY = 1.02  # rounding, sub-pixel layout
REGULAR = 0.95  # DejaVu Sans Book against Bold, for the subtitle and the legend text (most letters ≤ 0.9)

# Page: 296 mm high, 13 mm padding at the top, 12 mm at the bottom (the footer sits in it); 182 mm wide.
PAGE_BOTTOM_MM = 296 - 12
PAGE_TOP_MM = 13
CONTENT_WIDTH_MM = 210 - 2 * 14

# Story heading on the first page: interlinear title (30 px), subtitle (13 px), legend.
TITLE_PX = 30
TITLE_ROW_MM = 15.1
TITLE_MARGIN_MM = 2
SUB_PX = 13
SUB_ROW_MM = 4
SUB_MARGIN_MM = 6
LEGEND_PX = 12
LEGEND_ROW_MM = 9  # the turn circles are 9 mm; a role pill is lower
LEGEND_GAP_MM = 2
LEGEND_MARGIN_MM = 5
PILL_EXTRA_MM = 6 + 1.1  # padding 2 × 3 mm and the 2 px border
TURN_MM = 9 + 1
LEGEND_TEXT_EXTRA_MM = 5  # margin of `.legend-t1`
CHORUS_LEGEND = ("= abwechselnd lesen, jede Nummer ist ein Leseteil", "= alle zusammen")

# A story line (`.sline`, 22 px): number 6 mm + speaker 22 mm + two gaps of 3 mm left of the text.
LINE_PX = 22
LINE_TEXT_WIDTH_MM = CONTENT_WIDTH_MM - 6 - 22 - 2 * 3
LINE_BASE_MM = 4.7  # padding 2 × 3.2 mm and the border, less one row gap
LINE_ROW_MM = 13.0  # one row of English with its gloss, plus the row gap
# The speaker pill of a line is 22 mm wide (`.sline .role`, nowrap); a longer name runs left-aligned into the
# right padding. It must end at least 1 mm inside the 2 px border.
SPEAKER_PILL_MM = 22
SPEAKER_NAME_MAX_MM = SPEAKER_PILL_MM - 1.1 / 2 - 3 - 1

# A sentence card (`.scard`, 87 mm, 30 px): padding 5/7 mm, 2 px border, head up to 14 mm + 5 mm margin.
CARD_PX = 30
CARD_TEXT_WIDTH_MM = CONTENT_WIDTH_MM - 2 * 7 - 1.1
CARD_MAX_ROWS = 3

# ABC list (`.abc`): two columns with a 6 mm gap; per column the letter box 13 mm + 2.5 mm margin, then two
# word cells with a 2.5 mm gap; per cell the picture 8 mm + 1.8 mm gap. The English word (17 px bold) is
# nowrap: a longer one runs into the next cell's picture.
ABC_EN_PX = 17
ABC_CELL_MM = ((CONTENT_WIDTH_MM - 6) / 2 - 13 - 2.5 - 2.5) / 2
ABC_TEXT_WIDTH_MM = ABC_CELL_MM - 8 - 1.8

GAP_EM = 0.42  # `.il` column gap


def text_width_mm(text: str, font_px: float, bold: bool = True) -> float:
    return sum(_EM.get(c, _UNKNOWN_EM) for c in text) * font_px / PX_PER_MM * SAFETY * (1 if bold else REGULAR)


def _wrap(widths: list[float], gap: float, width: float) -> int:
    """Rows a flex-wrap line needs; an item wider than the line takes a row of its own."""
    rows, used = 0, None
    for w in widths:
        if used is None or used + gap + w > width:
            rows, used = rows + 1, w
        else:
            used += gap + w
    return max(rows, 1)


def _token_widths(text: str, font_px: float) -> list[float]:
    # The gloss is set at 0.56 em under the English word; the wider of the two sets the token's width.
    return [max(text_width_mm(t.en, font_px), text_width_mm(t.de, font_px * 0.56)) for t in parse_decoded(text)]


def interlinear_rows(text: str, font_px: float, width_mm: float) -> int:
    return _wrap(_token_widths(text, font_px), GAP_EM * font_px / PX_PER_MM, width_mm)


def too_wide_tokens(text: str, font_px: float, width_mm: float) -> list[str]:
    return [t.en for t, w in zip(parse_decoded(text), _token_widths(text, font_px)) if w > width_mm]


def _plain_rows(text: str, font_px: float, width_mm: float) -> int:
    return _wrap([text_width_mm(w, font_px, bold=False) for w in text.split()], text_width_mm(" ", font_px, bold=False), width_mm)


def _legend_widths(story: dict) -> list[float]:
    def pill(key: str) -> float:
        return text_width_mm(story["roles"][key]["name"], LEGEND_PX) + PILL_EXTRA_MM

    if "chorusRoles" not in story:
        return [pill(k) for k in story["roles"]]
    first, last = (text_width_mm(t, LEGEND_PX, bold=False) + LEGEND_TEXT_EXTRA_MM for t in CHORUS_LEGEND)
    return [TURN_MM] * 3 + [first] + [pill(k) for k in story["chorusRoles"]] + [last]


def first_head_mm(story: dict) -> float:
    title = interlinear_rows(story["title"], TITLE_PX, CONTENT_WIDTH_MM)
    sub = _plain_rows(story["subtitle"], SUB_PX, CONTENT_WIDTH_MM)
    legend = _wrap(_legend_widths(story), LEGEND_GAP_MM, CONTENT_WIDTH_MM)
    return (PAGE_TOP_MM + title * TITLE_ROW_MM + (title - 1) * 0.35 * TITLE_PX / PX_PER_MM + TITLE_MARGIN_MM
            + sub * SUB_ROW_MM + SUB_MARGIN_MM
            + legend * LEGEND_ROW_MM + (legend - 1) * LEGEND_GAP_MM + LEGEND_MARGIN_MM)


def next_head_mm(story: dict) -> float:
    return PAGE_TOP_MM + _plain_rows(f"{story['plainTitle']} – Fortsetzung", SUB_PX, CONTENT_WIDTH_MM) * SUB_ROW_MM + SUB_MARGIN_MM


def line_mm(text: str) -> float:
    return LINE_BASE_MM + interlinear_rows(text, LINE_PX, LINE_TEXT_WIDTH_MM) * LINE_ROW_MM


def story_fit_errors(story: dict, per_page: int) -> list[str]:
    """Pages of the printed story whose lines would be cut off, and speaker names wider than their pill.
    Expects a valid story."""
    errors = []
    lines = story["lines"]
    for i, start in enumerate(range(0, len(lines), per_page)):
        page = lines[start : start + per_page]
        height = (first_head_mm(story) if i == 0 else next_head_mm(story)) + sum(line_mm(l["text"]) for l in page)
        if height > PAGE_BOTTOM_MM:
            errors.append(f"story page {i + 1} (lines {start + 1}–{start + len(page)}): needs about {ceil(height)} mm, "
                          f"only {PAGE_BOTTOM_MM} mm fit on the page – lower linesPerPage or shorten the lines")
    # With chorusRoles only the chorus lines show the pill, the others a turn number.
    shown = [k for k in story["roles"] if any(l["role"] == k for l in lines)
             and ("chorusRoles" not in story or k in story["chorusRoles"])]
    for key in shown:
        name = story["roles"][key]["name"]
        if text_width_mm(name, LEGEND_PX) > SPEAKER_NAME_MAX_MM:
            errors.append(f"story: role '{key}' name '{name}' is too wide for the {SPEAKER_PILL_MM} mm speaker pill "
                          "(it would run into the text) – shorten the name")
    for n, line in enumerate(lines, 1):
        for word in too_wide_tokens(line["text"], LINE_PX, LINE_TEXT_WIDTH_MM):
            errors.append(f"story line {n}: '{word}' is wider than the line")
    return errors


def card_fit_errors(story: dict) -> list[str]:
    """Sentence cards whose text would run out of the card. Expects a valid story."""
    errors = []
    for n, line in enumerate(story["lines"], 1):
        rows = interlinear_rows(line["text"], CARD_PX, CARD_TEXT_WIDTH_MM)
        if rows > CARD_MAX_ROWS:
            errors.append(f"sentence card {n}: about {rows} rows of text, at most {CARD_MAX_ROWS} fit on the card "
                          "– shorten the line")
        for word in too_wide_tokens(line["text"], CARD_PX, CARD_TEXT_WIDTH_MM):
            errors.append(f"sentence card {n}: '{word}' is wider than the card")
    return errors


def abc_fit_errors(items: list[dict]) -> list[str]:
    """Words of the ABC list wider than their cell. Expects items with an English word."""
    errors = []
    for item in items:
        width = text_width_mm(item["en"], ABC_EN_PX)
        if width > ABC_TEXT_WIDTH_MM:
            errors.append(f"abc '{item['en']}': about {ceil(width)} mm wide, only {ABC_TEXT_WIDTH_MM:.0f} mm fit in "
                          "its cell of the ABC list – use a shorter word")
    return errors
