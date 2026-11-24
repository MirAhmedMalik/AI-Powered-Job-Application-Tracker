"""python -m app.cv.worker: CV bytes on stdin, JSON on stdout.

A separate process, so a broken or hostile file can hang or crash only itself.
Nothing is written to disk or to the log.
"""
import json
import os
import sys


def main() -> None:
    data = sys.stdin.buffer.read()
    out_fd = os.dup(1)
    os.dup2(os.open(os.devnull, os.O_WRONLY), 1)  # a library that prints can not spoil our answer
    try:
        from .extract import CvError, extract_text
        from .parse import parse_cv

        try:
            result = extract_text(data)
            result["profile"] = parse_cv(result["text"])
            out = {"ok": True, **result}
        except CvError as exc:
            out = {"ok": False, "error": str(exc)}
    except Exception:  # details could contain CV text, so they are dropped on purpose
        out = {"ok": False, "error": "This file could not be read. Try exporting it as a new PDF."}
    with os.fdopen(out_fd, "wb") as stream:
        stream.write(json.dumps(out).encode("utf-8"))


if __name__ == "__main__":
    main()
