"""Result cache on disk. It enforces a minimum time between calls to a source, also after a restart."""
import asyncio
import json
import re
import time
from collections import defaultdict
from pathlib import Path

from ..config import get_settings
from .base import SourceError

_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
FAIL_WAIT = 10 * 60  # after an error, leave the source alone for a while


def _path(key: str) -> Path:
    folder = get_settings().cache_dir
    folder.mkdir(parents=True, exist_ok=True)
    return folder / (re.sub(r"[^a-z0-9_-]", "_", key.lower()) + ".json")


def _read(key: str) -> dict:
    try:
        return json.loads(_path(key).read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def _write(key: str, entry: dict) -> None:
    path = _path(key)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(entry), "utf-8")
    tmp.replace(path)  # a crash never leaves half a file


async def cached(key: str, min_seconds: int, load) -> dict:
    """{jobs, fetchedAt, stale, nextAt}. load() runs only when the saved result is older than min_seconds."""
    async with _locks[key]:  # two requests at once make one call
        entry = _read(key)
        now = time.time()
        fresh = "jobs" in entry and now - entry["fetchedAt"] < min_seconds
        wait_until = entry.get("waitUntil", 0)
        if fresh or (now < wait_until and "jobs" in entry):
            return {"jobs": entry["jobs"], "fetchedAt": entry["fetchedAt"], "stale": not fresh, "nextAt": max(entry["fetchedAt"] + min_seconds, wait_until)}
        if now < wait_until:
            raise SourceError("This source failed a moment ago. Trying again later.", retry_after=int(wait_until - now))
        try:
            jobs = await load()
        except SourceError as exc:
            until = now + (exc.retry_after or FAIL_WAIT)
            _write(key, {**entry, "waitUntil": until})
            if "jobs" in entry:  # old results are better than none
                return {"jobs": entry["jobs"], "fetchedAt": entry["fetchedAt"], "stale": True, "nextAt": until}
            raise
        _write(key, {"jobs": jobs, "fetchedAt": now, "waitUntil": 0})
        return {"jobs": jobs, "fetchedAt": now, "stale": False, "nextAt": now + min_seconds}
