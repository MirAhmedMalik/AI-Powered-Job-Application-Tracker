"""Runs the CV worker with a time limit."""
import asyncio
import json
import subprocess
import sys

from ..config import ROOT, get_settings
from .extract import CvError

_slots = asyncio.Semaphore(2)  # parsing is CPU work: at most two at once


def _run(data: bytes, timeout: int) -> dict:
    try:
        done = subprocess.run(
            [sys.executable, "-m", "app.cv.worker"],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,  # library messages may quote the document
            timeout=timeout,
            cwd=ROOT,
        )
        return json.loads(done.stdout)
    except subprocess.TimeoutExpired:
        raise CvError("Reading this file took too long. Try a simpler PDF.") from None
    except (json.JSONDecodeError, OSError):
        raise CvError("This file could not be read. Try exporting it as a new PDF.") from None


async def parse_file(data: bytes) -> dict:
    async with _slots:
        result = await asyncio.to_thread(_run, data, get_settings().cv_timeout_seconds)
    if not result.pop("ok"):
        raise CvError(result["error"])
    return result
