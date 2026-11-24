"""PDF / DOCX bytes to plain text. Runs inside a short-lived child process (see worker.py)."""
import io
import zipfile

from ..config import MAX_CV_BYTES
from ..textutil import clean

MAX_PAGES = 20
MAX_CHARS = 40_000
MIN_CHARS = 80
MAX_UNZIPPED = 40 * 1024 * 1024  # a small .docx can unpack to gigabytes ("zip bomb")


class CvError(Exception):
    """A problem the user can fix. The message is shown to them."""


def detect_type(data: bytes) -> str:
    """Look at the content, never at the file name."""
    if data[:1024].lstrip().startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if "word/document.xml" in z.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            pass
    raise CvError("Upload a PDF or DOCX file.")


def _pdf_text(data: bytes) -> tuple[str, int]:
    import pymupdf

    pymupdf.TOOLS.mupdf_display_errors(False)
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise CvError("This PDF is damaged and can't be read. Export it again and retry.") from exc
    with doc:
        if doc.needs_pass:
            raise CvError("This PDF is protected with a password. Save a copy without one and retry.")
        if doc.page_count > MAX_PAGES:
            raise CvError(f"This PDF has {doc.page_count} pages. A CV can have up to {MAX_PAGES}.")
        return "\n".join(page.get_text("text") for page in doc), doc.page_count


def _docx_text(data: bytes) -> tuple[str, int]:
    import docx

    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if len(z.infolist()) > 2000 or sum(i.file_size for i in z.infolist()) > MAX_UNZIPPED:
            raise CvError("This DOCX is too large inside. Remove big images and retry.")
    try:
        doc = docx.Document(io.BytesIO(data))
    except Exception as exc:
        raise CvError("This DOCX is damaged and can't be read. Save it again and retry.") from exc

    out: list[str] = []
    for section in doc.sections:  # many templates keep the name and phone in the header
        out += [p.text for p in section.header.paragraphs]

    def walk(container):
        for block in container.iter_inner_content():
            if hasattr(block, "rows"):
                for row in block.rows:
                    seen = set()
                    for cell in row.cells:  # merged cells appear several times
                        if id(cell._tc) not in seen:
                            seen.add(id(cell._tc))
                            walk(cell)
            else:
                style = (block.style.name or "").lower() if block.style is not None else ""
                bullet = "list" in style and block.text.strip()
                out.append(("- " if bullet else "") + block.text)

    walk(doc)
    return "\n".join(out), 0


def extract_text(data: bytes) -> dict:
    if len(data) > MAX_CV_BYTES:
        raise CvError("This file is larger than 5 MB.")
    kind = detect_type(data)
    raw, pages = _pdf_text(data) if kind == "pdf" else _docx_text(data)
    text = clean(raw, MAX_CHARS)
    if len(text) < MIN_CHARS:
        raise CvError("No text found in this file. If it is a scan or a picture, export it from Word or Google Docs as a text PDF.")
    return {"type": kind, "pages": pages, "text": text}
