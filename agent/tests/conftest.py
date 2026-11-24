import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ["AGENT_SECRET"] = "test-secret-test-secret"
os.environ["ADZUNA_APP_ID"] = ""
os.environ["ANTHROPIC_API_KEY"] = ""


@pytest.fixture(autouse=True)
def private_cache(tmp_path, monkeypatch):
    """Every test gets its own empty cache folder."""
    monkeypatch.setenv("CACHE_DIR", str(tmp_path / "cache"))
    from app.config import get_settings

    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


CV_TEXT = """AYESHA KHAN
Lahore, Pakistan | ayesha.khan@example.com | +92 300 1234567
github.com/ayesha-dev | linkedin.com/in/ayeshakhan

SUMMARY
Final year computer science student who likes building useful web apps.

SKILLS
Languages: JavaScript, Python, C++, Go
Frameworks: React.js, Node, Express, Tailwind
Tools: MongoDB, Git, Docker, REST APIs

EXPERIENCE
Frontend Intern - Pixel Forge
Jun 2025 - Aug 2025
- Built reusable components with React and TypeScript
- Cut page load time by 30%

Teaching Assistant, COMSATS University
Sep 2024 - Jan 2025
- Helped 60 students in data structures labs

PROJECTS
Job Tracker | React, Node.js, MongoDB
- Kanban board with drag and drop and email reminders
Library System: Role based access and search for 4,000 books
- Built with Express and MySQL

EDUCATION
BS Computer Science, COMSATS University Islamabad, 2022 - 2026
FSc Pre-Engineering
Punjab College, 2020 - 2022

CERTIFICATIONS
- Meta Front-End Developer (Coursera)

LANGUAGES
English, Urdu
"""


@pytest.fixture
def cv_text():
    return CV_TEXT


@pytest.fixture
def make_pdf():
    def make(text: str, **save) -> bytes:
        import pymupdf

        doc = pymupdf.open()
        page = doc.new_page()
        y = 50
        for raw in text.split("\n"):
            if y > 790:
                page, y = doc.new_page(), 50
            page.insert_text((50, y), raw, fontsize=10)
            y += 14
        return doc.tobytes(**save)

    return make


@pytest.fixture
def make_docx():
    def make(text: str) -> bytes:
        import io

        import docx

        d = docx.Document()
        for raw in text.split("\n"):
            if raw.startswith("- "):
                d.add_paragraph(raw[2:], style="List Bullet")
            else:
                d.add_paragraph(raw)
        out = io.BytesIO()
        d.save(out)
        return out.getvalue()

    return make
