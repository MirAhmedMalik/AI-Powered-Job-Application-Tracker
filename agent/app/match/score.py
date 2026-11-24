"""Score job ads against a CV, 0 to 100, with a short reason. No AI and no network.

score = 50% skills + 20% text similarity + 30% level fit
A job that is far above the person's level is capped, however many skills match.
"""
import re

from ..cv.skills import find_skills
from ..textutil import line
from .embed import similarities

# half credit: knowing one of these helps with the others
_RELATED = [
    {"React", "Next.js", "Vue", "Nuxt", "Angular", "Svelte", "React Native"}, {"Node.js", "Express", "NestJS"}, {"Django", "Flask", "FastAPI"},
    {"PostgreSQL", "MySQL", "SQLite", "SQL Server", "Oracle", "SQL"}, {"MongoDB", "DynamoDB", "Firebase", "Cassandra"}, {"AWS", "Azure", "Google Cloud"},
    {"GitHub Actions", "GitLab CI", "Jenkins", "CI/CD"}, {"Jest", "Vitest", "Mocha", "Cypress", "Playwright", "React Testing Library", "Unit testing"},
    {"TensorFlow", "PyTorch", "Keras", "Deep Learning"}, {"Machine Learning", "scikit-learn", "Deep Learning"}, {"Tailwind CSS", "Bootstrap", "Sass", "CSS", "Material UI"},
    {"JavaScript", "TypeScript"}, {"Docker", "Kubernetes"}, {"Power BI", "Tableau", "Data visualization"}, {"Java", "Kotlin", "Spring Boot"}, {"Flutter", "React Native", "Android", "iOS"},
    {"LLMs", "LangChain", "LangGraph", "RAG", "Prompt engineering", "OpenAI API", "Claude API"}, {"Figma", "UI design", "Prototyping", "Wireframing"},
]
_COMMON = {"Git", "GitHub", "Agile", "Scrum", "Jira", "Linux", "HTML", "CSS", "Project management", "Code review", "Excel", "Technical writing", "Networking"}

_LEVELS = [
    (3, re.compile(r"\b(staff|principal|lead|head|director|vp|vice president|manager|architect|chief|distinguished|fellow)\b", re.I)),
    (2, re.compile(r"\b(senior|sr\.?|experienced|iii|iv)\b", re.I)),
    (0, re.compile(r"\b(intern|internship|trainee|junior|jr\.?|graduate|entry[- ]level|new grad|apprentice|working student|early career)\b", re.I)),
]
_YEARS = re.compile(r"(\d{1,2})\s*(?:\+|-\s*\d{1,2}|to\s+\d{1,2}|or more|plus)?\s*\+?\s*years?['’]?\s+(?:of\s+)?(?:[\w/-]+\s+){0,5}?experience", re.I)
_LEVEL_NAMES = ["intern or junior", "mid-level", "senior", "lead"]
_REGION = re.compile(r"\b(usa|u\.s\.|united states|us only|canada|uk only|united kingdom|emea|europe|eu only|latam|australia)\b", re.I)


def job_level(title: str, description: str = "") -> tuple[int, int]:
    """(level 0..3, years asked for or 0)"""
    years = min((int(y) for y in _YEARS.findall(description[:8000]) if 0 < int(y) <= 20), default=0)
    level = next((lv for lv, rx in _LEVELS if rx.search(title)), None)
    if level is None:
        level = 1 if not years else 0 if years <= 1 else 1 if years <= 3 else 2 if years <= 7 else 3
    return level, years


def person_level(months: int) -> int:
    return 0 if months < 12 else 1 if months < 36 else 2 if months < 84 else 3


def _related(skill: str, mine: set[str]) -> bool:
    return any(skill in group and group & mine for group in _RELATED)


def job_skills(posting: dict) -> dict[str, float]:
    """skill -> weight. Skills in the title count most."""
    title = find_skills(posting["title"], listing=True)
    body = find_skills(posting.get("description", ""))
    listed = find_skills(", ".join(posting.get("tags") or []), listing=True)
    out: dict[str, float] = {}
    for s in [*title, *body, *listed]:
        out.setdefault(s, 0.4 if s in _COMMON else 1.0)
    for s in title:
        out[s] = 2.5
    return out


def _text(posting: dict) -> str:
    return f"{posting['title']} {posting['title']} {' '.join(posting.get('tags') or [])} {posting.get('description', '')}"


def cv_text(profile: dict, text: str) -> str:
    """The parts that describe the person's work (no name, email or phone)."""
    parts = [" ".join(profile.get("skills", [])) * 2, profile.get("summary", "")]
    parts += [f"{p.get('title', '')} {p.get('description', '')}" for p in profile.get("projects", [])]
    parts += [f"{e.get('title', '')} {e.get('description', '')}" for e in profile.get("experience", [])]
    parts += [e.get("degree", "") for e in profile.get("education", [])]
    joined = " ".join(parts)
    return joined if len(joined) > 200 else f"{joined} {text}"


def _list(items: list[str], n: int = 4) -> str:
    return ", ".join(items[:n]) + (f" and {len(items) - n} more" if len(items) > n else "")


def score_one(posting: dict, mine: set[str], months: int, similarity: float) -> dict:
    wanted = job_skills(posting)
    matched = [s for s in wanted if s in mine]
    related = [s for s in wanted if s not in mine and _related(s, mine)]
    missing = [s for s in wanted if s not in mine]
    total = sum(wanted.values())
    if total >= 1.5:
        coverage = (sum(wanted[s] for s in matched) + 0.5 * sum(wanted[s] for s in related)) / total
    else:
        coverage = 0.15  # the ad names almost no skills we know

    level, years = job_level(posting["title"], posting.get("description", ""))
    mine_level = person_level(months)
    gap = level - mine_level
    fit = [1.0, 0.55, 0.15, 0.0][gap] if gap >= 0 else 0.9 if gap == -1 else 0.6
    if years and months < years * 12 * 0.5:
        fit = min(fit, 0.5 if years <= 2 else 0.2)

    score = 100 * (0.5 * coverage + 0.2 * similarity + 0.3 * fit)
    if gap >= 2:
        score = min(score, 45 if gap == 2 else 30)
    if total < 1.5:
        score = min(score, 40)

    parts = []
    if total >= 1.5:
        parts.append(f"{len(matched)} of {len(wanted)} skills match" + (f": {_list(matched)}." if matched else "."))
        if missing:
            parts.append(f"Missing: {_list(missing, 3)}.")
    else:
        parts.append("The ad names few known skills, so this is a rough guess.")
    if years:
        have = f"{months // 12} years" if months >= 24 else f"{months} months" if months else "no dated experience"
        parts.append(f"Asks for {years}+ years, your CV shows {have}.")
    elif gap >= 1:
        parts.append(f"This is a {_LEVEL_NAMES[level]} role, your CV looks {_LEVEL_NAMES[mine_level]}.")
    region = _REGION.search(posting.get("location", ""))
    flags = []
    if region:
        flags.append(f"Location: {line(posting['location'], 60)}")
    if gap >= 2:
        flags.append("Above your level")
    return {
        "id": str(posting["id"]), "score": max(0, min(100, round(score))), "reason": " ".join(parts),
        "matched": matched[:20], "missing": missing[:20], "flags": flags, "level": level,
        "parts": {"skills": round(coverage * 100), "text": round(similarity * 100), "level": round(fit * 100)},
    }


def score_all(profile: dict, text: str, postings: list[dict], method: str = "light") -> dict:
    mine = {s for s in profile.get("skills", [])}
    # skills the user typed in their own words count under our name for them
    mine |= set(find_skills(", ".join(mine), listing=True))
    months = int(profile.get("experienceMonths") or 0)
    sims, used = similarities(cv_text(profile, text), [_text(p) for p in postings], method) if postings else ([], method)
    return {"method": used, "results": [score_one(p, mine, months, s) for p, s in zip(postings, sims)]}
