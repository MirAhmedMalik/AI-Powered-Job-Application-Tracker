"""Text cleaning shared by the CV parser and the job fetchers. All input is untrusted."""
import html
import re
import unicodedata
from html.parser import HTMLParser

# zero-width, bidi-control and other invisible characters (used to hide text from people)
_INVISIBLE = re.compile("[­​-‏‪-‮⁠-⁩﻿\U000e0000-\U000e007f]")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")


def clean(text: str, limit: int) -> str:
    """Plain, visible text: normal letters (ligatures split), no hidden characters, tidy spaces."""
    text = unicodedata.normalize("NFKC", text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = _CONTROL.sub(" ", _INVISIBLE.sub("", text))
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text[:limit].rstrip()


def line(text, limit: int) -> str:
    """One line of clean text."""
    return re.sub(r"\s+", " ", clean(str(text or ""), limit * 2)).strip()[:limit]


_BLOCK = {"p", "div", "br", "ul", "ol", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "table"}
_SKIP = {"script", "style", "noscript", "template", "iframe", "object", "svg", "head"}


class _ToText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in _SKIP:
            self.skip += 1
        elif tag == "li":
            self.out.append("\n- ")
        elif tag in _BLOCK:
            self.out.append("\n")

    def handle_startendtag(self, tag, attrs):
        if tag in _BLOCK:
            self.out.append("\n")

    def handle_endtag(self, tag):
        if tag in _SKIP:
            self.skip = max(0, self.skip - 1)
        elif tag in _BLOCK and tag != "li":
            self.out.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(data)


def html_to_text(value: str, limit: int = 8000) -> str:
    """HTML (also double-escaped HTML, as Greenhouse sends it) to plain text. No markup survives."""
    value = str(value or "")[: limit * 12]
    if "&lt;" in value and "<" not in value:
        value = html.unescape(value)
    parser = _ToText()
    parser.feed(value)
    parser.close()
    text = re.sub(r"[ \t]+\n", "\n", "".join(parser.out))
    text = re.sub(r"\n-\s*\n+", "\n- ", text)  # "<li><p>text" puts the text on the next line
    text = re.sub(r"\n{2,}(?=- )", "\n", text)
    return clean(text, limit)
