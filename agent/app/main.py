"""JobTracker agent. Only the Node server talks to it (shared secret), never a browser.

Run:  python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
"""
import asyncio
import base64
import binascii
import hmac
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StrictBool

from .apply import browser, graph
from .apply.browser import ApplyError
from .apply.fields import AnswerError
from .config import MAX_CV_BYTES, get_settings
from .cv.extract import CvError
from .cv.service import parse_file
from .match.explain import ExplainError, explain
from .match.score import score_all
from .sources.base import SourceError, close_client
from .sources.links import resolve_link
from .sources.registry import fetch_feed, list_feeds


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_settings()  # fail at startup when AGENT_SECRET is missing
    yield
    await browser.close_all()
    await close_client()


app = FastAPI(title="JobTracker agent", version="1.0.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def require_secret(x_agent_secret: str = Header(default="")) -> None:
    if not hmac.compare_digest(x_agent_secret.encode(), get_settings().agent_secret.encode()):
        raise HTTPException(401, "Wrong agent secret")


@app.exception_handler(HTTPException)
async def _http(_: Request, exc: HTTPException):
    return JSONResponse({"message": exc.detail}, exc.status_code)


@app.exception_handler(RequestValidationError)
async def _invalid(_: Request, __: RequestValidationError):
    return JSONResponse({"message": "Invalid request"}, 400)  # never echo the input back


@app.exception_handler(CvError)
async def _cv(_: Request, exc: CvError):
    return JSONResponse({"message": str(exc), "retry": False}, 422)


@app.exception_handler(SourceError)
async def _source(_: Request, exc: SourceError):
    return JSONResponse({"message": str(exc), "retry": exc.retry, "retryAfter": exc.retry_after}, 502 if exc.retry else 422)


@app.exception_handler(ApplyError)
@app.exception_handler(ExplainError)
async def _apply(_: Request, exc):
    return JSONResponse({"message": str(exc), "retry": exc.retry}, 502 if exc.retry else 422)


@app.exception_handler(AnswerError)
async def _answer(_: Request, exc: AnswerError):
    return JSONResponse({"message": str(exc), "retry": False}, 422)


@app.get("/health")
async def health():
    return {"ok": True}


secured = [Depends(require_secret)]


@app.post("/cv/parse", dependencies=secured)
async def cv_parse(request: Request):
    """Body = the file itself. Returns {type, pages, text, profile}. Nothing is stored here."""
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_CV_BYTES:
            raise CvError("This file is larger than 5 MB.")
    if not data:
        raise CvError("The file is empty.")
    return await parse_file(bytes(data))


@app.get("/feeds", dependencies=secured)
async def get_feeds():
    return {"feeds": list_feeds()}


class FeedRequest(BaseModel):
    key: str = Field(min_length=1, max_length=100)


@app.post("/feeds/fetch", dependencies=secured)
async def post_fetch(body: FeedRequest):
    return await fetch_feed(body.key)


class LinkRequest(BaseModel):
    url: str = Field(min_length=1, max_length=500)


@app.post("/links/resolve", dependencies=secured)
async def post_link(body: LinkRequest):
    return await resolve_link(body.url)


@app.get("/capabilities", dependencies=secured)
async def capabilities():
    s = get_settings()
    return {"apply": s.apply_mode == "local", "autoSubmit": s.allow_auto_submit, "explain": bool(s.anthropic_api_key), "embeddings": s.embeddings}


# ---------------------------------------------------------------- matching
class MatchPosting(BaseModel):
    id: str = Field(max_length=60)
    title: str = Field(max_length=200)
    description: str = Field(default="", max_length=20_000)
    tags: list[str] = Field(default=[], max_length=30)
    location: str = Field(default="", max_length=200)
    company: str = Field(default="", max_length=200)
    employment: str = Field(default="", max_length=60)


class MatchRequest(BaseModel):
    profile: dict
    text: str = Field(default="", max_length=60_000)
    postings: list[MatchPosting] = Field(max_length=1000)


@app.post("/match", dependencies=secured)
async def post_match(body: MatchRequest):
    return await asyncio.to_thread(score_all, body.profile, body.text, [p.model_dump() for p in body.postings], get_settings().embeddings)


class ExplainRequest(BaseModel):
    profile: dict
    posting: MatchPosting
    result: dict


@app.post("/match/explain", dependencies=secured)
async def post_explain(body: ExplainRequest):
    return await asyncio.to_thread(explain, body.profile, body.posting.model_dump(), body.result)


# ---------------------------------------------------------------- applying (always with a person's approval)
def _apply_on() -> None:
    if get_settings().apply_mode != "local":
        raise ApplyError("Filling in forms is off on this server. Run the agent on your own computer to use it.")


class StartRequest(BaseModel):
    threadId: str = Field(pattern=r"^[a-zA-Z0-9-]{8,64}$")
    url: str = Field(max_length=500)
    profile: dict


@app.post("/apply/start", dependencies=secured)
async def apply_start(body: StartRequest):
    """Read the form, fill a sealed copy, stop. Returns fields + picture for the person to check."""
    _apply_on()
    return await graph.start(body.threadId, body.url, body.profile)


class CvFile(BaseModel):
    name: str = Field(max_length=140)
    mime: str = Field(max_length=120)
    data: str = Field(max_length=MAX_CV_BYTES * 4 // 3 + 8)  # base64


class ResumeRequest(BaseModel):
    threadId: str = Field(pattern=r"^[a-zA-Z0-9-]{8,64}$")
    approved: StrictBool  # only a real true counts as a yes
    formHash: str = Field(default="", max_length=64)
    answers: dict = {}
    autoSubmit: bool = False
    cv: CvFile | None = None


@app.post("/apply/resume", dependencies=secured)
async def apply_resume(body: ResumeRequest):
    """Continue after the person's decision. Approved: opens a visible, filled window."""
    if body.approved:
        _apply_on()
    cv = None
    if body.cv:
        try:
            cv = {"name": body.cv.name, "mime": body.cv.mime, "data": base64.b64decode(body.cv.data, validate=True)}
        except binascii.Error:
            raise AnswerError("The CV file could not be read.") from None
    return await graph.resume(body.threadId, body.model_dump(include={"approved", "formHash", "answers", "autoSubmit"}), cv)
