"""One function per source. Official public APIs only: no page scraping anywhere.

Rules we follow:
- Remotive: at most about 4 calls a day, link back to the Remotive URL, name Remotive, never behind a sign-up.
- Remote OK: link back (a normal followed link) to the Remote OK URL, name Remote OK, no logo.
- Greenhouse, Lever: the public job board APIs that companies publish for this purpose.
- Adzuna: optional key, link back to Adzuna.
"""
import json
import re
from datetime import datetime, timezone
from functools import lru_cache

from ..config import ROOT, get_settings
from ..textutil import html_to_text, line
from .base import Posting, SourceError, get_json, guess_type, safe_url, tags

SLUG = re.compile(r"[a-z0-9][a-z0-9_-]{0,59}", re.I)


@lru_cache
def companies() -> dict:
    data = json.loads((ROOT / "config" / "companies.json").read_text("utf-8"))
    for kind in ("greenhouse", "lever"):
        data[kind] = [c for c in data.get(kind, []) if SLUG.fullmatch(str(c.get("slug", "")))]
    return data


@lru_cache
def _title_filter():
    words = companies().get("title_keywords", [])
    return re.compile(r"\b(" + "|".join(re.escape(w) for w in words) + r")s?\b", re.I) if words else re.compile("")


def _iso(value) -> str:
    """Any usual date form to ISO UTC, or ''."""
    try:
        if isinstance(value, (int, float)):
            d = datetime.fromtimestamp(value / 1000 if value > 1e11 else value, timezone.utc)
        else:
            d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            d = d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d.astimezone(timezone.utc)
        return d.isoformat()
    except (ValueError, OverflowError, OSError):
        return ""


def _collect(items, make) -> list[dict]:
    """Turn raw items into postings. One broken item never spoils the rest."""
    out, seen = [], set()
    for item in items if isinstance(items, list) else []:
        try:
            p = make(item)
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
        if p and p.externalId and p.title and p.company and p.url and p.externalId not in seen:
            seen.add(p.externalId)
            out.append(p.to_dict())
    return out


def _money(low, high) -> str:
    low, high = int(low or 0), int(high or 0)
    if low <= 0 and high <= 0:
        return ""
    return f"USD {low:,} a year" if low == high else f"USD {low:,} to {high:,} a year" if low and high else f"USD {max(low, high):,} a year"


# ------------------------------------------------------------------ Remotive
def remotive_posting(j: dict) -> Posting:
    url = safe_url(j["url"], "remotive.com")
    return Posting(
        source="Remotive", externalId=line(j["id"], 40), url=url, applyUrl=url,
        company=line(j["company_name"], 120), title=line(j["title"], 120),
        location=line(j.get("candidate_required_location"), 120), jobType="Remote",
        employment=line(str(j.get("job_type") or "").replace("_", " "), 40), category=line(j.get("category"), 60),
        tags=tags(j.get("tags")), salary=line(j.get("salary"), 80),
        description=html_to_text(j.get("description")), postedAt=_iso(j.get("publication_date")),
    )


async def remotive() -> list[dict]:
    data = await get_json("https://remotive.com/api/remote-jobs")
    return _collect(data.get("jobs"), remotive_posting)


# ------------------------------------------------------------------ Remote OK
def remoteok_posting(j: dict) -> Posting | None:
    if "legal" in j:  # the first item is the terms of service
        return None
    url = safe_url(j["url"], "remoteok.com")
    return Posting(
        source="RemoteOK", externalId=line(j["id"], 40), url=url, applyUrl=url,
        company=line(j["company"], 120), title=line(j["position"], 120),
        location=line(j.get("location"), 120) or "Worldwide", jobType="Remote", tags=tags(j.get("tags")),
        salary=_money(j.get("salary_min"), j.get("salary_max")),
        description=html_to_text(j.get("description")), postedAt=_iso(j.get("date")),
    )


async def remoteok() -> list[dict]:
    return _collect(await get_json("https://remoteok.com/api"), remoteok_posting)


# ------------------------------------------------------------------ Greenhouse
def greenhouse_posting(j: dict, slug: str, company: str = "") -> Posting:
    location = line((j.get("location") or {}).get("name"), 120)
    job_id = line(j["id"], 40)
    # some companies put their own site in absolute_url; the board page always exists
    board_url = f"https://job-boards.greenhouse.io/{slug}/jobs/{job_id}"
    return Posting(
        source="Greenhouse", externalId=f"{slug}:{job_id}", board=slug, url=board_url, applyUrl=board_url,
        company=line(j.get("company_name") or company or slug, 120), title=line(j["title"], 120), location=location,
        jobType=guess_type(location, *[o.get("name", "") for o in j.get("offices") or []], j["title"]),
        category=line(((j.get("departments") or [{}])[0] or {}).get("name"), 60),
        description=html_to_text(j.get("content")), postedAt=_iso(j.get("first_published") or j.get("updated_at")),
    )


async def greenhouse(slug: str, company: str = "") -> list[dict]:
    data = await get_json(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", {"content": "true"})
    wanted = [j for j in data.get("jobs") or [] if isinstance(j, dict) and _title_filter().search(str(j.get("title", "")))]
    wanted.sort(key=lambda j: str(j.get("first_published") or j.get("updated_at") or ""), reverse=True)
    return _collect(wanted[: companies().get("max_jobs_per_board", 120)], lambda j: greenhouse_posting(j, slug, company))


# ------------------------------------------------------------------ Lever
def lever_posting(j: dict, slug: str, company: str = "") -> Posting:
    cat = j.get("categories") or {}
    kind = {"remote": "Remote", "hybrid": "Hybrid", "onsite": "Onsite", "on-site": "Onsite"}.get(str(j.get("workplaceType", "")).lower(), "")
    parts = [j.get("descriptionPlain") or html_to_text(j.get("description"))]
    for block in j.get("lists") or []:
        parts.append(f"{block.get('text', '')}\n{html_to_text(block.get('content'))}")
    pay = j.get("salaryRange") or {}
    salary = f"{pay.get('currency', '')} {int(pay['min']):,} to {int(pay['max']):,}" if pay.get("min") and pay.get("max") else ""
    return Posting(
        source="Lever", externalId=f"{slug}:{line(j['id'], 60)}", board=slug,
        url=safe_url(j["hostedUrl"], "lever.co"), applyUrl=safe_url(j.get("applyUrl"), "lever.co") or safe_url(j["hostedUrl"], "lever.co"),
        company=line(company or slug.title(), 120), title=line(j["text"], 120), location=line(cat.get("location"), 120),
        jobType=kind or guess_type(cat.get("location", "")), employment=line(cat.get("commitment"), 40), category=line(cat.get("team"), 60),
        salary=line(salary, 80), description=html_to_text("\n\n".join(p.replace("\n", "<br>") for p in parts if p)), postedAt=_iso(j.get("createdAt")),
    )


async def lever(slug: str, company: str = "") -> list[dict]:
    data = await get_json(f"https://api.lever.co/v0/postings/{slug}", {"mode": "json"})
    wanted = [j for j in data if isinstance(j, dict) and _title_filter().search(str(j.get("text", "")))] if isinstance(data, list) else []
    wanted.sort(key=lambda j: j.get("createdAt") or 0, reverse=True)
    return _collect(wanted[: companies().get("max_jobs_per_board", 120)], lambda j: lever_posting(j, slug, company))


# ------------------------------------------------------------------ Adzuna (optional)
def adzuna_posting(j: dict) -> Posting:
    url = safe_url(j["redirect_url"], "adzuna.com", "adzuna.co.uk", "adzuna.de", "adzuna.fr", "adzuna.in", "adzuna.ca", "adzuna.com.au", "adzuna.nl", "adzuna.pl", "adzuna.sg")
    return Posting(
        source="Adzuna", externalId=line(j["id"], 40), url=url, applyUrl=url,
        company=line((j.get("company") or {}).get("display_name"), 120), title=html_to_text(j["title"], 120),
        location=line((j.get("location") or {}).get("display_name"), 120), jobType=guess_type(j["title"], j.get("description", "")),
        employment=line(str(j.get("contract_time") or "").replace("_", " "), 40), category=line((j.get("category") or {}).get("label"), 60),
        description=html_to_text(j.get("description")), postedAt=_iso(j.get("created")),
    )


async def adzuna(country: str) -> list[dict]:
    s = get_settings()
    if not (s.adzuna_app_id and s.adzuna_app_key):
        raise SourceError("Adzuna is not set up.", retry=False)
    data = await get_json(
        f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
        {"app_id": s.adzuna_app_id, "app_key": s.adzuna_app_key, "what": s.adzuna_query, "results_per_page": "50", "max_days_old": "14", "content-type": "application/json"},
    )
    return _collect(data.get("results"), adzuna_posting)
