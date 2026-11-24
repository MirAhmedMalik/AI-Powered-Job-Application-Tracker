"""Which feeds exist, how often each may be called, and how to credit it."""
import re

from ..config import get_settings
from . import fetchers
from .base import SourceError
from .cache import cached

HOUR = 3600

CREDIT = {
    "Remotive": {"name": "Remotive", "home": "https://remotive.com"},
    "RemoteOK": {"name": "Remote OK", "home": "https://remoteok.com"},
    "Greenhouse": {"name": "Greenhouse", "home": "https://www.greenhouse.com"},
    "Lever": {"name": "Lever", "home": "https://www.lever.co"},
    "Adzuna": {"name": "Adzuna", "home": "https://www.adzuna.com"},
}


def feeds() -> dict[str, dict]:
    """feed key -> {source, label, minSeconds, load}"""
    out = {
        # 4 calls a day is what Remotive allows
        "remotive": {"source": "Remotive", "label": "Remotive", "minSeconds": 6 * HOUR, "load": fetchers.remotive},
        "remoteok": {"source": "RemoteOK", "label": "Remote OK", "minSeconds": 6 * HOUR, "load": fetchers.remoteok},
    }
    data = fetchers.companies()
    for c in data["greenhouse"]:
        out[f"greenhouse:{c['slug']}"] = {
            "source": "Greenhouse", "label": f"{c['name']} (Greenhouse)", "minSeconds": 6 * HOUR,
            "load": lambda c=c: fetchers.greenhouse(c["slug"], c["name"]),
        }
    for c in data["lever"]:
        out[f"lever:{c['slug']}"] = {
            "source": "Lever", "label": f"{c['name']} (Lever)", "minSeconds": 6 * HOUR,
            "load": lambda c=c: fetchers.lever(c["slug"], c["name"]),
        }
    s = get_settings()
    if s.adzuna_app_id and s.adzuna_app_key:
        for country in re.findall(r"[a-z]{2}", s.adzuna_countries.lower())[:4]:
            out[f"adzuna:{country}"] = {
                "source": "Adzuna", "label": f"Adzuna ({country.upper()})", "minSeconds": 12 * HOUR,
                "load": lambda country=country: fetchers.adzuna(country),
            }
    return out


def list_feeds() -> list[dict]:
    return [
        {"key": key, "source": f["source"], "label": f["label"], "minSeconds": f["minSeconds"], "credit": CREDIT[f["source"]]}
        for key, f in feeds().items()
    ]


async def fetch_feed(key: str) -> dict:
    feed = feeds().get(key)
    if not feed:
        raise SourceError("Unknown job feed.", retry=False)
    result = await cached(key, feed["minSeconds"], feed["load"])
    return {"key": key, "source": feed["source"], **result}
