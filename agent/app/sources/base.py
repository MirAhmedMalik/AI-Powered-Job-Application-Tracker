"""Shared parts of all job sources: the posting shape, safe URLs and a careful HTTP client."""
import asyncio
import re
from dataclasses import asdict, dataclass, field
from urllib.parse import urlsplit

import httpx

from ..textutil import line

MAX_BYTES = 20 * 1024 * 1024
USER_AGENT = "job-tracker-agent/1.0"
_client: httpx.AsyncClient | None = None


class SourceError(Exception):
    """Safe to show. retry=True means trying again later can help."""

    def __init__(self, message: str, retry: bool = True, retry_after: int = 0):
        super().__init__(message)
        self.retry = retry
        self.retry_after = retry_after


@dataclass
class Posting:
    source: str  # Remotive, RemoteOK, Greenhouse, Lever, Adzuna (same words as Job.source)
    externalId: str
    url: str  # link-back page on the source: always shown next to the source name
    applyUrl: str
    company: str
    title: str
    location: str = ""
    jobType: str = ""  # Remote, Hybrid, Onsite or empty
    employment: str = ""
    category: str = ""
    tags: list[str] = field(default_factory=list)
    salary: str = ""
    description: str = ""
    postedAt: str = ""  # ISO date or empty
    board: str = ""  # company slug (Greenhouse, Lever)

    def to_dict(self) -> dict:
        return asdict(self)


def safe_url(value, *hosts: str) -> str:
    """The URL if it is https on one of the hosts (or a subdomain), else ''."""
    try:
        parts = urlsplit(str(value or "").strip())
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        return ""
    if parts.scheme != "https" or parts.username or port not in (None, 443) or re.search(r"[\s\x00-\x1f\\]", str(value)):
        return ""
    return parts.geturl()[:500] if any(host == h or host.endswith("." + h) for h in hosts) else ""


def guess_type(*texts: str) -> str:
    text = " ".join(t or "" for t in texts).lower()
    if re.search(r"\bhybrid\b", text):
        return "Hybrid"
    return "Remote" if re.search(r"\b(remote|anywhere|worldwide|distributed|home[- ]based)\b", text) else ""


def tags(values, limit: int = 12) -> list[str]:
    out: list[str] = []
    for v in values or []:
        t = line(v, 40)
        if t and t.lower() not in {x.lower() for x in out}:
            out.append(t)
    return out[:limit]


def client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(45, connect=10),
            follow_redirects=False,  # a redirect could leave the hosts we trust
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
    return _client


async def close_client() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def get_json(url: str, params: dict | None = None, attempts: int = 3):
    """GET JSON with a size limit. Retries slow or failing servers, never hammers them."""
    for attempt in range(1, attempts + 1):
        try:
            async with client().stream("GET", url, params=params) as res:
                if res.status_code == 429:
                    after = res.headers.get("retry-after", "")
                    raise SourceError("This source asked us to slow down.", retry_after=int(after) if after.isdigit() else 3600)
                if res.status_code == 404:
                    raise SourceError("Not found on this source.", retry=False)
                if res.status_code >= 500:
                    raise httpx.HTTPStatusError("server error", request=res.request, response=res)
                if res.status_code != 200:
                    raise SourceError(f"This source answered with status {res.status_code}.", retry=False)
                body = bytearray()
                async for chunk in res.aiter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise SourceError("The answer from this source is too large.", retry=False)
            return httpx.Response(200, content=bytes(body)).json()
        except ValueError as exc:  # not JSON
            raise SourceError("This source sent an unreadable answer.") from exc
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            if attempt == attempts:
                raise SourceError("This source can't be reached right now.") from exc
            await asyncio.sleep(1.5 * attempt)
