"""
Plain text from Open Library's descriptions and bios (#39).

Open Library writes author bios and book descriptions in Markdown, sometimes
with HTML mixed in, and often tacks on a "----" line followed by lists of
related works ("Also contained in:", "See also"). We show bios and summaries
as plain text, so clean_ol_text() turns all of that into readable prose:
the related-works sections go, any other section after a rule (a second
description) stays as its own paragraph.

    "**Dean Koontz** is an [American](https://…) author."
        -> "Dean Koontz is an American author."

Paragraph breaks are kept (a blank line between paragraphs); everything else
is collapsed to single spaces.
"""

import html
import re

# A line that is only a rule: "----", "***", "___" (Open Library puts its
# "Also contained in" lists after one of these)
_RULE = re.compile(r"^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$", re.M)
# How a section that isn't description starts, Markdown and all:
# "Also contained in:", "**Contains**", "See also:", "This work has also been
# published in multiple volumes", "###German-language description:"
_NOT_DESCRIPTION = re.compile(
    r"^[\s*_#]*(?:also\s+contained\s+in|contained\s+in|contains|see\s+also|"
    r"this\s+work\s+has\s+also\s+been\s+published|[\w-]+-language\s+description)\b",
    re.I,
)

# [text](url) and ![alt](url). The text may hold one level of brackets
# ("Angels & Demons [1/2]") and the url one level of parentheses
# ("…/David_Mitchell_(author)").
_LINK_TEXT = r"\[((?:[^\[\]]|\[[^\]]*\])*)\]"
_LINK_URL = r"\((?:[^()\s]|\([^()]*\))*(?:\s+\"[^\"]*\")?\)"
_IMAGE = re.compile(r"!" + _LINK_TEXT + _LINK_URL)
_LINK = re.compile(_LINK_TEXT + _LINK_URL)
# "([source](https://…))": the citation itself, not part of the text
_SOURCE_LINK = re.compile(r"\(\s*\[\s*source\s*\]" + _LINK_URL + r"\s*\)", re.I)
# Reference-style link definitions: "  [1]: https://…"
_LINK_DEF = re.compile(r"^[ \t]*\[[^\]]+\]:[ \t]*\S+.*$", re.M)
# Reference-style links: "[Source][1]" -> "Source"
_REF_LINK = re.compile(r"\[([^\[\]]+)\]\[[^\[\]]*\]")
# A citation in brackets after a sentence: "(Source.)", "(source)"
_SOURCE_NOTE = re.compile(r"\s*\(\s*source\s*\.?\s*\)", re.I)
# Footnote markers left in the text: "[1]", "[1][1]", Wikipedia's "[c]", and
# the same with Markdown escapes: "\\[3\\]"
_FOOTNOTE = re.compile(r"(?:\\?\[\\?(?:\d+|[a-z])\\?\])+")
# A line that is only a list item or a link: kept apart, joined with commas
_LIST_LINE = re.compile(r"^[ \t]*(?:[-*+]|\d+\.)[ \t]+(.*)$", re.M)
_LINK_LINE = re.compile(r"^[ \t]*(" + r"\[(?:[^\[\]]|\[[^\]]*\])*\]" + r"\((?:[^()\s]|\([^()]*\))*\))[ \t]*$", re.M)
_ITEM_END = "\ue000"  # private-use: not whitespace, never in real text
# A bare URL in angle brackets: <https://…>
_AUTOLINK = re.compile(r"<(https?://[^>\s]+)>")

_BREAK_TAGS = re.compile(r"<\s*(?:br|/p|/div|/li)\s*/?\s*>", re.I)
_SUP = re.compile(r"<\s*sup\b[^>]*>.*?<\s*/\s*sup\s*>", re.I | re.S)
_TAG = re.compile(r"</?[a-zA-Z][^>]*>")

_BOLD = re.compile(r"(\*\*|__)(?=\S)(.+?)(?<=\S)\1", re.S)
# *italic* and _italic_, but not snake_case or a lone "*"
_ITALIC = re.compile(r"(?<![\w*])([*_])(?=\S)(.+?)(?<=\S)\1(?![\w*])", re.S)
_HEADING = re.compile(r"^[ \t]*#{1,6}[ \t]+", re.M)
_QUOTE = re.compile(r"^[ \t]*>[ \t]?", re.M)
# Credit lines, not part of the bio: "Source: … on Wikipedia", "(Source: …)",
# "Source and more information: https://…", "Photo source: …", "Bio source: …",
# "Photo by …", "Photo: …", "(From https://…)", "Duplicate of …", or a line
# that's only a URL
_SOURCE_LINE = re.compile(
    r"^[ \t]*\(?[ \t]*(?:(?:(?:photo|bio|image|picture|cover)[ \t]+)?(?:source|credit)s?\b"
    r"|(?:photo|image|picture)[ \t]*(?::|by\b)"
    r"|from[ \t]+https?://"
    r"|duplicate[ \t]+of\b"  # Open Library's merge notes: "Duplicate of https://…"
    r"|<?https?://\S+>?[ \t]*$).*$",
    re.I | re.M,
)
# A URL hanging off the end of a paragraph: "… Book Award. https://…"
_TRAILING_URL = re.compile(r"\s*\(?https?://\S+\)?$")


def clean_ol_text(text):
    """Plain prose from Open Library Markdown/HTML. None and blanks give None."""
    if isinstance(text, dict):  # Open Library sometimes sends {"type": …, "value": …}
        text = text.get("value")
    if not text or not str(text).strip():
        return None

    text = str(text).replace("\r\n", "\n").replace("\r", "\n")

    # Sections between rules: keep the description(s), drop the lists of
    # related works and descriptions repeated in another language
    first, *after_rules = _RULE.split(text)[::2]
    kept = [first] + [s for s in after_rules if not _NOT_DESCRIPTION.match(s)]
    text = "\n\n".join(s for s in kept if s.strip())

    # HTML first, so the Markdown rules see plain characters
    text = _SUP.sub("", text)
    text = _BREAK_TAGS.sub("\n", text)
    text = _TAG.sub("", text)
    text = html.unescape(text)

    # Markdown. List items and link-only lines get an end mark, so a list of
    # titles reads "A, B, C" rather than running together.
    text = _LIST_LINE.sub(lambda m: m.group(1) + _ITEM_END, text)
    text = _LINK_LINE.sub(lambda m: m.group(1) + _ITEM_END, text)
    text = _LINK_DEF.sub("", text)
    text = _SOURCE_LINK.sub("", text)
    text = _IMAGE.sub("", text)
    text = _LINK.sub(r"\1", text)
    text = _AUTOLINK.sub(r"\1", text)
    text = _REF_LINK.sub(r"\1", text)
    text = _FOOTNOTE.sub("", text)
    text = _BOLD.sub(r"\2", text)
    text = _ITALIC.sub(r"\2", text)
    text = _HEADING.sub("", text)
    text = _QUOTE.sub("", text)
    text = _SOURCE_LINE.sub("", text)
    text = _SOURCE_NOTE.sub("", text)
    text = text.replace("\\", "")  # Markdown escapes: "\*" -> "*"

    # Whitespace: keep paragraph breaks, collapse the rest
    paragraphs = []
    for block in re.split(r"\n[ \t]*\n", text):
        block = re.sub(r"\s+", " ", block).strip()
        block = re.sub(_ITEM_END + r"\s*(?=\S)", ", ", block).replace(_ITEM_END, "")
        block = _TRAILING_URL.sub("", block).strip()
        if block:
            paragraphs.append(block)
    return "\n\n".join(paragraphs) or None
