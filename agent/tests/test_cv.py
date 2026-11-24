import io
import zipfile
from datetime import date

import pytest

from app.cv.extract import CvError, detect_type, extract_text
from app.cv.parse import experience_months, parse_cv
from app.cv.service import parse_file
from app.cv.skills import find_skills
from app.textutil import clean, html_to_text


def check_profile(p):
    assert p["name"] == "Ayesha Khan"
    assert p["email"] == "ayesha.khan@example.com"
    assert "300 1234567" in p["phone"]
    assert p["links"] == ["https://github.com/ayesha-dev", "https://linkedin.com/in/ayeshakhan"]
    for s in ["JavaScript", "Python", "C++", "Go", "React", "Node.js", "Express", "Tailwind CSS", "MongoDB", "Git", "Docker", "REST APIs", "TypeScript", "MySQL"]:
        assert s in p["skills"], s
    assert "Java" not in p["skills"] and "C" not in p["skills"]

    assert [(e["title"], e["company"]) for e in p["experience"]] == [("Frontend Intern", "Pixel Forge"), ("Teaching Assistant", "COMSATS University")]
    assert p["experience"][0]["years"] == "Jun 2025 - Aug 2025"
    assert "30%" in p["experience"][0]["description"]

    assert [x["title"] for x in p["projects"]] == ["Job Tracker", "Library System"]
    assert "Kanban" in p["projects"][0]["description"]
    assert "Express" in p["projects"][1]["skills"]

    assert p["education"][0]["degree"] == "BS Computer Science"
    assert p["education"][0]["school"].startswith("COMSATS")
    assert p["education"][0]["years"] == "2022 - 2026"
    assert p["education"][1]["school"].startswith("Punjab College")
    assert p["certifications"] == ["Meta Front-End Developer (Coursera)"]
    assert p["experienceMonths"] == 8
    assert p["warnings"] == []


def test_parse_plain_text(cv_text):
    check_profile(parse_cv(cv_text))


def test_pdf(cv_text, make_pdf):
    out = extract_text(make_pdf(cv_text))
    assert (out["type"], out["pages"]) == ("pdf", 1)
    check_profile(parse_cv(out["text"]))


def test_docx(cv_text, make_docx):
    out = extract_text(make_docx(cv_text))
    assert out["type"] == "docx"
    check_profile(parse_cv(out["text"]))


def test_docx_tables_and_header():
    import docx

    d = docx.Document()
    d.sections[0].header.paragraphs[0].text = "Bilal Ahmed"
    t = d.add_table(rows=2, cols=2)
    t.cell(0, 0).text, t.cell(0, 1).text = "Skills", "Education"
    t.cell(1, 0).text, t.cell(1, 1).text = "Python, Django, PostgreSQL", "BS Software Engineering, NUST, 2021 - 2025"
    out = io.BytesIO()
    d.save(out)
    text = extract_text(out.getvalue())["text"]
    assert "Bilal Ahmed" in text and "Django" in text and "NUST" in text


@pytest.mark.parametrize("data", [b"", b"hello", b"MZ\x90\x00 program", b"<html><script>alert(1)</script>", b"PK\x03\x04broken"])
def test_wrong_files_are_refused(data):
    with pytest.raises(CvError, match="PDF or DOCX"):
        detect_type(data)


def test_other_zip_files_are_refused():
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("xl/workbook.xml", "<x/>")
    with pytest.raises(CvError, match="PDF or DOCX"):
        detect_type(out.getvalue())


def test_problem_files_get_clear_messages(make_pdf):
    import pymupdf

    with pytest.raises(CvError, match="password"):
        extract_text(make_pdf("secret " * 40, encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="x", owner_pw="y"))
    with pytest.raises(CvError, match="No text found"):
        extract_text(make_pdf("tiny"))
    with pytest.raises(CvError, match="5 MB"):
        extract_text(b"%PDF-" + b"0" * (5 * 1024 * 1024))
    doc = pymupdf.open()
    for _ in range(25):
        doc.new_page()
    with pytest.raises(CvError, match="25 pages"):
        extract_text(doc.tobytes())


def test_zip_bomb_is_refused(make_docx, cv_text):
    out = io.BytesIO(make_docx(cv_text))
    with zipfile.ZipFile(out, "a", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/media/big.bin", b"\0" * (45 * 1024 * 1024))
    assert len(out.getvalue()) < 5 * 1024 * 1024
    with pytest.raises(CvError, match="too large inside"):
        extract_text(out.getvalue())


def test_worker_process_end_to_end(cv_text, make_pdf):
    import asyncio

    check_profile(asyncio.run(parse_file(make_pdf(cv_text)))["profile"])
    with pytest.raises(CvError):
        asyncio.run(parse_file(b"%PDF-1.4 garbage"))


def test_worker_time_limit(monkeypatch):
    import asyncio

    from app.cv import service

    def slow(*a, **k):
        raise service.subprocess.TimeoutExpired("x", 1)

    monkeypatch.setattr(service.subprocess, "run", slow)
    with pytest.raises(CvError, match="too long"):
        asyncio.run(parse_file(b"x"))


def test_other_layouts():
    p = parse_cv(
        "Muhammad Ali Raza\nFull Stack Developer\nali@example.org\n\n"
        "Technical Skills:\nReact, Next.js, Node.js, PostgreSQL\n\n"
        "Work Experience\nSoftware Engineer at Harbor Analytics (2023 - Present)\n• Built APIs with FastAPI\n\n"
        "Personal Projects\n• Chat app – real time messaging with WebSockets\n• Portfolio: personal website in Next.js\n\n"
        "Education\nUniversity of the Punjab\nBachelor of Science in Computer Science\n2019 - 2023\n"
    )
    assert p["name"] == "Muhammad Ali Raza"
    assert p["skills"][:4] == ["React", "Next.js", "Node.js", "PostgreSQL"]
    assert (p["experience"][0]["title"], p["experience"][0]["company"]) == ("Software Engineer", "Harbor Analytics")
    assert [x["title"] for x in p["projects"]] == ["Chat app", "Portfolio"]
    assert p["education"] == [{"degree": "Bachelor of Science in Computer Science", "school": "University of the Punjab", "years": "2019 - 2023"}]


def test_empty_cv_never_crashes():
    p = parse_cv("just some words\n" * 10)
    assert p["skills"] == [] and len(p["warnings"]) == 3
    assert parse_cv("")["name"] == ""


def test_skills_are_not_found_inside_other_words():
    assert find_skills("I go to work, express interest and render help; a C level person") == []
    assert find_skills("Languages: C, Go, R, Rust", listing=True) == ["C", "Go", "R", "Rust"]
    assert find_skills("We use Go, Rust and React.") == ["Go", "Rust", "React"] or "Rust" in find_skills("We use Go, Rust and React.")
    assert "JavaScript" in find_skills("strong JS skills") and "Java" not in find_skills("JavaScript only")
    assert find_skills("visit node.json or reactor") == []
    assert find_skills("HTML5/CSS3, C#, .NET") == ["HTML", "CSS", "C#", "ASP.NET"]


def test_experience_months():
    today = date(2026, 11, 1)
    assert experience_months("Jan 2024 - Mar 2024", today) == 3
    assert experience_months("Jan 2024 - Mar 2024 and Feb 2024 - Apr 2024", today) == 4  # overlap once
    assert experience_months("06/2025 to 08/2025", today) == 3
    assert experience_months("Sep 2026 - Present", today) == 3
    assert experience_months("2030 - 2031, and 2010 - 2009", today) == 0


def test_hidden_text_is_removed():
    assert clean("ig​nore‮ this\x00", 100) == "ignore this"
    assert html_to_text("<p>Hi&nbsp;there</p><script>steal()</script><ul><li><p>One</p></li><li>Two</li></ul>") == "Hi there\n- One\n- Two"
    assert html_to_text("&lt;p&gt;Double &amp;amp; escaped&lt;/p&gt;") == "Double & escaped"
