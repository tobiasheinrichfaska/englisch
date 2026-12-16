"""Render a validated lesson dict into one self-contained, printable A4 HTML document."""

from html import escape

from src.logic.abc import abc_columns, abc_rows, letter_split, max_column_lines, row_lines
from src.logic.decode import parse_decoded
from src.logic.fit import CHORUS_LEGEND
from src.logic.lesson import chunk, turn_labels

CSS = """
*{box-sizing:border-box}
@page{size:A4;margin:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#dfe3e8;color:#222;font-family:"DejaVu Sans","Segoe UI",Verdana,sans-serif}
.page{width:210mm;height:296mm;padding:13mm 14mm 12mm;margin:8mm auto;background:#fff;line-height:1.164;
  box-shadow:0 2px 10px rgba(0,0,0,.18);position:relative;overflow:hidden;break-after:page;page-break-after:always}
.page:last-child{break-after:auto;page-break-after:auto}
@media print{body{background:#fff}.page{margin:0;box-shadow:none}}
.c-green{--main:#43a047;--dark:#256b2f;--bg:#e8f5e9}
.c-blue{--main:#2f7ad0;--dark:#1f4e8c;--bg:#e8f0fb}
.c-purple{--main:#8e4fb5;--dark:#5e2d7a;--bg:#f4e8f7}
.c-orange{--main:#e8821e;--dark:#a14d00;--bg:#fdf0e1}
.c-grey{--main:#78909c;--dark:#455a64;--bg:#eceff1}
.c-red{--main:#e53935;--dark:#b71c1c;--bg:#fdecea}
h1{margin:0 0 2mm;font-size:30px;letter-spacing:.5px}
.sub{margin:0 0 6mm;color:#666;font-size:13px}
.foot{position:absolute;left:14mm;right:14mm;bottom:6mm;font-size:10px;color:#888;font-style:italic}
/* interlinear decoding */
.il{display:flex;flex-wrap:wrap;column-gap:.42em;row-gap:.35em;align-items:flex-start}
.tok{display:inline-flex;flex-direction:column}
.tok .en{font-weight:700}
.tok .de{font-size:.56em;color:#2f6aa8;font-style:italic;margin-top:.12em;white-space:nowrap}
/* story */
.story-title{font-size:30px;margin-bottom:2mm}
.legend{display:flex;gap:2mm;margin-bottom:5mm;flex-wrap:wrap}
.role{display:inline-block;background:var(--bg);color:var(--dark);border:2px solid var(--main);border-radius:20px;padding:.5mm 3mm;font-weight:700;font-size:12px;white-space:nowrap}
.sline{display:flex;gap:3mm;align-items:flex-start;padding:3.2mm 0;border-bottom:1px dotted #ccc;font-size:22px}
.sline .role{width:22mm;text-align:center;flex:none;margin-top:1mm}
.sline .no{width:6mm;flex:none;color:#aaa;font-size:11px;margin-top:2mm;text-align:right}
/* sentence cards */
.scard{height:87mm;border:2px dashed #bbb;border-radius:4px;padding:5mm 7mm;margin-bottom:3mm;display:flex;flex-direction:column}
.scard .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:5mm}
.scard .num{color:#aaa;font-size:12px}
.scard .il{font-size:30px;row-gap:.6em;flex:1;align-content:center}
/* turn-taking */
.turn{display:inline-flex;align-items:center;justify-content:center;width:9mm;height:9mm;border-radius:50%;
  background:#455a64;color:#fff;font-weight:700;font-size:15px;flex:none;margin-right:1mm}
.sline .turn{margin:0 13mm 0 0;width:9mm}
.legend-t1{font-size:12px;color:#666;align-self:center;margin:0 4mm 0 1mm}
.scard .turn{width:14mm;height:14mm;font-size:24px}
/* ABC list (A–M left, N–Z right) */
.ahead{display:flex;justify-content:space-between;align-items:baseline}
.ahead .name{font-size:15px;color:#555}
.abc{display:grid;grid-template-columns:1fr 1fr;column-gap:6mm;align-items:start}
.arow{display:flex;align-items:center;border-bottom:1px solid #cfd8dc;min-width:0}
.arow .L{width:13mm;height:calc(var(--u) - 2.6mm);flex:none;display:flex;align-items:center;justify-content:center;font-size:25px;font-weight:700;
  color:var(--dark);background:var(--bg);border:2px solid var(--main);border-radius:7px;margin-right:2.5mm}
.arow .ws{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;column-gap:2.5mm;align-self:stretch;flex:1;min-width:0}
.aw{display:flex;align-items:center;gap:1.8mm;min-width:0}
.aw .emo{font-size:25px;line-height:1;flex:none;width:8mm;text-align:center}
.aw .en{font-size:17px;font-weight:700;line-height:1.1;white-space:nowrap}
.aw .en b{color:var(--main)}
.aw .de{font-size:11px;color:#2f6aa8;font-style:italic;line-height:1.2}
.arow .line{grid-column:1/-1;align-self:end;border-bottom:1.5px dotted #90a4ae;margin-bottom:3mm}
"""


def _e(text) -> str:
    return escape(str(text))


def interlinear(text: str) -> str:
    return '<div class="il">' + "".join(
        f'<span class="tok"><span class="en">{_e(t.en)}</span><span class="de">{_e(t.de)}</span></span>'
        for t in parse_decoded(text)
    ) + "</div>"


def page(body: str, footer: str) -> str:
    return f'<section class="page">{body}<div class="foot">{_e(footer)}</div></section>'


def _role(roles: dict, key: str) -> str:
    r = roles[key]
    return f'<span class="role c-{_e(r["color"])}">{_e(r["name"])}</span>'


def _speaker(story: dict, line: dict, turn: int | None) -> str:
    """Role pill – or, in turn-taking mode, the turn number (chorus lines keep their pill)."""
    if turn is not None:
        return f'<span class="turn">{turn}</span>'
    return _role(story["roles"], line["role"])


def render_story(lesson):
    story = lesson["story"]
    roles = story["roles"]
    turns = turn_labels(story)
    if "chorusRoles" in story:
        legend = ('<span class="turn">1</span><span class="turn">2</span><span class="turn">3</span>'
                  f'<span class="legend-t1">{CHORUS_LEGEND[0]}</span>'
                  + "".join(_role(roles, k) for k in story["chorusRoles"])
                  + f'<span class="legend-t1">{CHORUS_LEGEND[1]}</span>')
    else:
        legend = "".join(_role(roles, k) for k in roles)
    pages = []
    numbered = list(zip(range(1, len(story["lines"]) + 1), story["lines"], turns))
    for i, lines in enumerate(chunk(numbered, story.get("linesPerPage", 10))):
        rows = "".join(
            f'<div class="sline"><span class="no">{"" if "chorusRoles" in story else n}</span>{_speaker(story, line, turn)}'
            f'{interlinear(line["text"])}</div>'
            for n, line, turn in lines
        )
        head = (
            f'<div class="story-title">{interlinear(story["title"])}</div>'
            f'<p class="sub">{_e(story["subtitle"])}</p><div class="legend">{legend}</div>'
            if i == 0 else f'<p class="sub">{_e(story["plainTitle"])} – Fortsetzung</p>'
        )
        pages.append(page(head + rows, lesson["footer"]))
    return pages


def render_cards(lesson):
    story = lesson["story"]
    roles = story["roles"]
    total = len(story["lines"])
    turns = turn_labels(story)
    cards = [
        f'<div class="scard"><div class="head">{_speaker(story, line, turn)}'
        f'<span class="num">{_e(story["plainTitle"])} · {n}/{total}</span></div>{interlinear(line["text"])}</div>'
        for n, (line, turn) in enumerate(zip(story["lines"], turns), 1)
    ]
    return [page("".join(group), lesson["footer"] + " · Satzkarten – ausschneiden") for group in chunk(cards, 3)]


ABC_GRID_HEIGHT_MM = 229
ABC_MAX_UNIT_MM = 17.6


def _abc_word(w: dict, letter: str) -> str:
    pre, hit, post = letter_split(w["en"], letter)
    return (f'<div class="aw"><span class="emo">{_e(w["emoji"])}</span><span>'
            f'<span class="en">{_e(pre)}<b>{_e(hit)}</b>{_e(post)}</span><br>'
            f'<span class="de">{_e(w["de"])}</span></span></div>')


def _abc_page(head: str, rows, footer: str) -> str:
    """Two columns A–M / N–Z; a letter with 3–4 words takes two lines, an empty letter gets a writing line.
    The line height shrinks so the longer column still fits on one page."""
    unit = min(ABC_MAX_UNIT_MM, ABC_GRID_HEIGHT_MM / max_column_lines(rows))
    cols = []
    for col in abc_columns(rows):
        html = ""
        for letter, words in col:
            cells = "".join(_abc_word(w, letter) for w in words) or '<span class="line"></span>'
            html += (f'<div class="arow" style="height:{unit * row_lines(words):.2f}mm">'
                     f'<span class="L">{letter.upper()}</span><div class="ws">{cells}</div></div>')
        cols.append(f"<div>{html}</div>")
    return page(head + f'<div class="abc c-green" style="--u:{unit:.2f}mm">{"".join(cols)}</div>', footer)


def render_abc_list(lesson):
    inside = [w for w in lesson["vocab"] if w.get("abc")]
    hint = "".join(f' Bei {w["abc"].upper()} steckt der Buchstabe im Wort: {w["en"]}.' for w in inside)
    head = (f'<h1>{_e(lesson.get("abcTitle", "ABC LIST"))}</h1>'
            f'<p class="sub">{_e(lesson.get("abcSubtitle", "") + hint)}</p>')
    return [_abc_page(head, abc_rows(lesson["vocab"]), lesson["footer"])]


def render_abc_blank(lesson):
    b = lesson["abcBlank"]
    head = (f'<div class="ahead"><h1>{_e(b["title"])}</h1><span class="name">Name: ____________________</span></div>'
            f'<p class="sub"><b>{_e(b["topic"])}</b> · {_e(b["subtitle"])}</p>')
    return [_abc_page(head, abc_rows([]), lesson["footer"])]


SECTION_RENDERERS = {
    "story": render_story,
    "cards": render_cards,
    "abc_list": render_abc_list,
    "abc_blank": render_abc_blank,
}


def render_lesson(lesson: dict) -> str:
    pages = [p for section in lesson["sections"] for p in SECTION_RENDERERS[section](lesson)]
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f'<title>{_e(lesson["title"])}</title><style>{CSS}</style></head><body>'
        + "".join(pages) + "</body></html>"
    )
