"""Add a job by link.

Greenhouse and Lever links are looked up through their public API.
Every other site (Rozee.pk, Indeed, LinkedIn, Glassdoor, ...) is NEVER opened by the agent:
we only read the address itself, and the user types the details.
"""
import re
from urllib.parse import urlsplit

from . import fetchers
from .base import SourceError, get_json
from .cache import cached

_SITES = [
    ("rozee.pk", "Rozee"), ("indeed.com", "Indeed"), ("linkedin.com", "LinkedIn"), ("glassdoor.com", "Glassdoor"),
    ("remotive.com", "Remotive"), ("remoteok.com", "RemoteOK"), ("greenhouse.io", "Greenhouse"), ("lever.co", "Lever"),
]
_GREENHOUSE = re.compile(r"^/(?:embed/job_app\?for=)?([a-z0-9_-]{1,60})/jobs/(\d{1,20})/?$", re.I)
_LEVER = re.compile(r"^/([a-z0-9_-]{1,60})/([0-9a-f]{8}-[0-9a-f-]{27})(?:/apply)?/?$", re.I)


def read_link(url: str) -> dict:
    """What the address alone tells us. Makes no request."""
    url = (url or "").strip()
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
    except ValueError:
        host = ""
        parts = None
    if not parts or parts.scheme not in {"http", "https"} or "." not in host or len(url) > 500 or re.search(r"\s", url):
        raise SourceError("Enter a full link that starts with https://", retry=False)

    source = next((name for site, name in _SITES if host == site or host.endswith("." + site)), "Other")
    out = {"url": url, "host": host.removeprefix("www."), "source": source, "lookup": None}
    if host in {"boards.greenhouse.io", "job-boards.greenhouse.io"} and (m := _GREENHOUSE.match(parts.path)):
        out["lookup"] = ("greenhouse", m.group(1).lower(), m.group(2))
    elif host == "jobs.lever.co" and (m := _LEVER.match(parts.path)):
        out["lookup"] = ("lever", m.group(1), m.group(2).lower())
    return out


async def resolve_link(url: str) -> dict:
    """{source, url, host, posting|None, note}"""
    info = read_link(url)
    lookup = info.pop("lookup")
    if not lookup:
        known = info["source"] != "Other"
        info["posting"] = None
        info["note"] = (
            f"We never open {info['host']} automatically. Copy the company, role and description from the page."
            if known else "Copy the company, role and description from the page."
        )
        return info

    kind, slug, job_id = lookup

    async def load():
        if kind == "greenhouse":
            return [fetchers.greenhouse_posting(await get_json(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs/{job_id}"), slug).to_dict()]
        return [fetchers.lever_posting(await get_json(f"https://api.lever.co/v0/postings/{slug}/{job_id}"), slug).to_dict()]

    try:
        result = await cached(f"link-{kind}-{slug}-{job_id}", 3600, load)
    except (AttributeError, KeyError, TypeError) as exc:
        raise SourceError("This job could not be read.", retry=False) from exc
    info["posting"] = result["jobs"][0]
    info["note"] = ""
    return info
