"""CV text to a structured profile, with rules only (no AI, no network). The user can correct every field."""
import re
from datetime import date

from ..textutil import line
from .skills import find_skills

HEADINGS = {
    "summary": "summary, profile, about, about me, objective, career objective, professional summary, personal statement, career summary",
    "skills": "skills, technical skills, key skills, core skills, skills and tools, skills & tools, technologies, tech stack, core competencies, competencies, tools, tools and technologies, technical expertise, programming skills, soft skills",
    "experience": "experience, work experience, professional experience, employment, employment history, work history, internships, internship, internship experience, relevant experience, career history",
    "education": "education, academic background, academics, education and training, academic qualifications, qualifications, educational background",
    "projects": "projects, personal projects, academic projects, key projects, selected projects, portfolio, notable projects, project experience, university projects, final year project",
    "certifications": "certifications, certificates, licenses and certifications, courses, training, online courses, courses and certifications",
    "languages": "languages, language skills",
    "other": "awards, achievements, honors, publications, interests, hobbies, references, volunteering, volunteer experience, extracurricular activities, leadership, activities, additional information, declaration, contact, contact information, personal information",
}
_HEADING = {name.strip(): key for key, names in HEADINGS.items() for name in names.split(",")}

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
PHONE = re.compile(r"(?<![\w/.])\+?\(?\d[\d\s().-]{7,17}\d(?!\w)")
LINK = re.compile(r"(?:https?://)?(?:www\.)?((?:github|linkedin|gitlab|behance|dribbble|kaggle|leetcode)\.(?:com|net)/[\w./%-]+)", re.I)
SITE = re.compile(r"https?://[\w.-]+\.[a-z]{2,}[\w./%-]*", re.I)
BULLET = re.compile(r"^\s*(?:[-–—*•●▪◦‣·○■➢✓]|\d{1,2}[.)])\s+")
DEGREE = re.compile(
    r"\b(b\.?\s?sc?\.?|bs|bscs|bsse|bba|b\.?e\.?|b\.?tech|beng|bachelors?|bachelor's|m\.?\s?sc?\.?|ms|mba|m\.?tech|masters?|master's|ph\.?d|doctorate|"
    r"associate|diploma|intermediate|matric(?:ulation)?|fsc|ics|f\.?sc|a[- ]levels?|o[- ]levels?|hssc|ssc|high school|bootcamp)\b", re.I)
SCHOOL = re.compile(r"\b(university|college|institute|school|academy|nust|fast[- ]?nuces|lums|comsats|uet|giki|iba|bahria|polytechnic)\b", re.I)

_MONTHS = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
_WHEN = r"(?:(?P<{0}m>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+|(?P<{0}n>0?[1-9]|1[0-2])\s*/\s*)?(?P<{0}y>(?:19|20)\d\d)"
RANGE = re.compile(_WHEN.format("a") + r"\s*(?:-|–|—|to|until)\s*(?:" + _WHEN.format("b") + r"|(?P<now>present|current|now|ongoing|today))", re.I)
YEAR = re.compile(r"\b(?:19|20)\d\d\b")


def _heading(raw: str) -> tuple[str, str] | None:
    """('skills', 'React, Node') for 'Skills: React, Node'; ('skills', '') for a plain heading."""
    text = raw.strip()
    if not text or len(text) > 300 or BULLET.match(text):
        return None
    head, sep, rest = text.partition(":")
    key = _HEADING.get(re.sub(r"[^a-z& ]+", " ", head.lower()).strip())
    if key and len(head) <= 45 and (sep or len(text) <= 45):
        return key, rest.strip()
    return None


def split_sections(text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"top": []}
    current = "top"
    for raw in text.split("\n"):
        hit = _heading(raw)
        # "Languages: JavaScript, Python" under Skills is a list of skills, not spoken languages
        if hit and not (current == "skills" and hit[1] and hit[0] in {"languages", "skills"}):
            current = hit[0]
            sections.setdefault(current, [])
            if hit[1]:
                sections[current].append(hit[1])
        else:
            sections.setdefault(current, []).append(raw)
    return sections


def _name(lines: list[str]) -> str:
    for raw in lines[:8]:
        text = re.split(r"\s[|,•]\s|\s{3,}", line(raw, 80))[0].strip(" ,|-")
        words = text.split()
        if 2 <= len(words) <= 5 and not re.search(r"[@\d/:]", text) and not find_skills(text, listing=True):
            if all(re.fullmatch(r"[^\W\d_][\w'.-]*", w) for w in words) and not re.search(
                r"\b(curriculum|vitae|resume|developer|engineer|designer|student|intern|manager|analyst)\b", text, re.I
            ):
                return text.title() if text.isupper() or text.islower() else text
    return ""


def _phone(text: str) -> str:
    for m in PHONE.finditer(text):
        value = m.group(0).strip()
        digits = re.sub(r"\D", "", value)
        if 9 <= len(digits) <= 15 and not RANGE.search(value):
            return value
    return ""


def _entries(lines: list[str]) -> list[list[str]]:
    """Group lines: a new entry starts after a blank line, or at a plain line that follows bullets."""
    out: list[list[str]] = []
    blank = True
    bullets = any(BULLET.match(x) for x in lines)
    for raw in lines:
        if not raw.strip():
            blank = True
            continue
        is_bullet = bool(BULLET.match(raw))
        after_bullets = bool(out) and any(BULLET.match(x) for x in out[-1])
        wrapped = bool(out) and after_bullets and (raw[:1].islower() or len(out[-1][-1]) > 70 and not RANGE.search(raw) and not blank)
        if not out or (blank and not is_bullet) or (bullets and not is_bullet and after_bullets and not wrapped):
            out.append([raw])
        else:
            out[-1].append(raw)
        blank = False
    return out


def _years(text: str) -> str:
    m = RANGE.search(text)
    if m:
        return line(m.group(0), 40)
    years = YEAR.findall(text)
    return f"{years[0]} - {years[-1]}" if len(years) > 1 and years[0] != years[-1] else (years[0] if years else "")


def _without_dates(text: str) -> str:
    text = RANGE.sub(" ", text)
    text = re.sub(r"\(\s*\)", " ", text)
    return re.sub(r"\s{2,}", " ", text).strip(" ,|-–—•")


def _detail(lines: list[str]) -> str:
    return line(" ".join(BULLET.sub("", x) for x in lines), 600)


def _projects(lines: list[str]) -> list[dict]:
    out = []
    for group in _entries(lines):
        # a flat bullet list: every bullet is one project
        items = [[x] for x in group] if all(BULLET.match(x) for x in group) else [group]
        for item in items:
            head = _without_dates(line(BULLET.sub("", item[0]), 300))
            parts = re.split(r"\s*(?::\s|\s[|–—-]\s)\s*", head, maxsplit=1)
            title, rest = parts[0], parts[1] if len(parts) > 1 else ""
            if len(title) > 90 and not rest:
                title, rest = title[:60].rsplit(" ", 1)[0], head
            detail = line(" ".join(filter(None, [rest, _detail(item[1:])])), 600)
            if len(title) >= 3 and not SITE.fullmatch(title):
                out.append({"title": line(title, 100), "description": detail, "skills": find_skills(f"{head} {detail}")[:12]})
    return out[:12]


def _experience(lines: list[str]) -> list[dict]:
    out = []
    for group in _entries(lines):
        plain = [x for x in group if not BULLET.match(x)] or group[:1]
        head = [_without_dates(line(BULLET.sub("", x), 200)) for x in plain[:3]]
        head = [h for h in head if h]
        if not head:
            continue
        parts = re.split(r"\s*(?:\s[|–—]\s|\s-\s|,\s|\sat\s)\s*", head[0], maxsplit=1)
        company = parts[1] if len(parts) > 1 else (head[1] if len(head) > 1 and len(head[1]) <= 80 else "")
        out.append({
            "title": line(parts[0], 100),
            "company": line(company, 100),
            "years": _years(" ".join(group)),
            "description": _detail([x for x in group if BULLET.match(x)] or plain[2:]),
        })
    return out[:12]


def _education(lines: list[str]) -> list[dict]:
    out: list[dict] = []
    for raw in lines:
        text = line(BULLET.sub("", raw), 220)
        if not text:
            continue
        degree, school, years = bool(DEGREE.search(text)), bool(SCHOOL.search(text)), _years(text)
        last = out[-1] if out else None
        value = _without_dates(text)
        if degree and school:
            # "BS Computer Science, FAST University, 2022 - 2026": cut where the school part starts
            parts = re.split(r"\s*(?:,\s|\s[|–—-]\s|\sat\s|\sfrom\s)\s*", value)
            cut = next((i for i, p in enumerate(parts) if SCHOOL.search(p)), len(parts))
            a, b = ", ".join(parts[:cut]), ", ".join(parts[cut:])
            if not a:  # the school came first
                cut = next((i for i, p in enumerate(parts) if DEGREE.search(p)), len(parts))
                a, b = ", ".join(parts[cut:]), ", ".join(parts[:cut])
            out.append({"degree": line(a or value, 140), "school": line(re.sub(r",?\s*(?:19|20)\d\d\s*$", "", b), 140), "years": years})
        elif degree and (not last or last["degree"]):
            out.append({"degree": line(value, 140), "school": "", "years": years})
        elif school and (not last or last["school"]):
            out.append({"degree": "", "school": line(value, 140), "years": years})
        elif last:
            if degree:
                last["degree"] = line(value, 140)
            elif school:
                last["school"] = line(value, 140)
            if years and not last["years"]:
                last["years"] = years
    return [e for e in out if e["degree"] or e["school"]][:8]


def experience_months(text: str, today: date | None = None) -> int:
    """Months covered by date ranges (overlaps counted once)."""
    today = today or date.today()
    spans = []
    for m in RANGE.finditer(text):
        def month(p, default):
            if m.group(p + "m"):
                return _MONTHS[m.group(p + "m").lower()]
            return int(m.group(p + "n")) if m.group(p + "n") else default
        start = int(m.group("ay")) * 12 + month("a", 1)
        end = today.year * 12 + today.month if m.group("now") else int(m.group("by")) * 12 + month("b", 12)
        if start <= end <= today.year * 12 + today.month + 1 and end - start < 600:
            spans.append((start, end + 1))
    total, edge = 0, 0
    for a, b in sorted(spans):
        a = max(a, edge)
        if b > a:
            total, edge = total + b - a, b
    return total


def parse_cv(text: str) -> dict:
    sections = split_sections(text)
    get = lambda key: sections.get(key, [])
    skill_text = "\n".join(get("skills"))

    skills = find_skills(skill_text, listing=True)
    skills += [s for s in find_skills("\n".join(v for k, ls in sections.items() if k not in {"skills", "languages", "other"} for v in ls)) if s not in skills]

    flat = text.replace("\n", " ")
    links = list(dict.fromkeys("https://" + m.group(1).rstrip("./") for m in LINK.finditer(flat)))[:6]
    email = EMAIL.search(text)
    experience = _experience(get("experience"))
    profile = {
        "name": _name(get("top")),
        "email": email.group(0).lower() if email else "",
        "phone": _phone("\n".join(get("top")) or flat[:600]),
        "links": links,
        "summary": line(" ".join(get("summary")), 600),
        "skills": skills[:60],
        "education": _education(get("education")),
        "projects": _projects(get("projects")),
        "experience": experience,
        "certifications": [c for c in (line(BULLET.sub("", x), 140) for x in get("certifications")) if len(c) > 2][:12],
        "experienceMonths": experience_months("\n".join(get("experience"))),
    }
    profile["warnings"] = [
        message
        for missing, message in [
            (not profile["skills"], "No known skills found. Add them by hand."),
            (not profile["education"], "No education section found."),
            (not profile["projects"] and not experience, "No projects or experience found."),
        ]
        if missing
    ]
    return profile
