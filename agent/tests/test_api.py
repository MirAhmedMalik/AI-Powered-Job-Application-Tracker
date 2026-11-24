import pytest
from fastapi.testclient import TestClient

from app.config import MAX_CV_BYTES
from app.main import app

AUTH = {"x-agent-secret": "test-secret-test-secret"}


@pytest.fixture
def api():
    with TestClient(app) as c:
        yield c


def test_health_is_open_and_everything_else_needs_the_secret(api):
    assert api.get("/health").json() == {"ok": True}
    for method, path in [("get", "/feeds"), ("post", "/cv/parse"), ("post", "/feeds/fetch"), ("post", "/links/resolve"), ("get", "/capabilities"), ("post", "/match"), ("post", "/match/explain"), ("post", "/apply/start"), ("post", "/apply/resume")]:
        assert getattr(api, method)(path).status_code == 401
        assert getattr(api, method)(path, headers={"x-agent-secret": "wrong"}).status_code == 401
    for path in ["/docs", "/openapi.json", "/redoc"]:
        assert api.get(path).status_code == 404


def test_cv_parse(api, cv_text, make_pdf):
    r = api.post("/cv/parse", content=make_pdf(cv_text), headers=AUTH)
    assert r.status_code == 200 and r.json()["profile"]["name"] == "Ayesha Khan"
    for body, message in [(b"", "empty"), (b"MZ nope", "PDF or DOCX"), (b"%PDF-" + b"0" * MAX_CV_BYTES, "5 MB")]:
        r = api.post("/cv/parse", content=body, headers=AUTH)
        assert r.status_code == 422 and message in r.json()["message"] and r.json()["retry"] is False


def test_feeds_list(api):
    feeds = api.get("/feeds", headers=AUTH).json()["feeds"]
    keys = {f["key"] for f in feeds}
    assert {"remotive", "remoteok", "greenhouse:gitlab", "lever:spotify"} <= keys
    assert not any(k.startswith("adzuna") for k in keys)
    assert all(f["credit"]["home"].startswith("https://") for f in feeds)


def test_bad_input_is_not_echoed(api):
    r = api.post("/links/resolve", json={"url": ["secret-value"]}, headers=AUTH)
    assert r.status_code == 400 and "secret-value" not in r.text
    r = api.post("/links/resolve", json={"url": "https://www.linkedin.com/jobs/view/1"}, headers=AUTH)
    assert r.status_code == 200 and r.json()["source"] == "LinkedIn"
    assert api.post("/feeds/fetch", json={"key": "nope"}, headers=AUTH).status_code == 422


def test_nothing_is_logged_from_a_cv(api, cv_text, make_pdf, caplog, capfd):
    caplog.set_level(0)
    api.post("/cv/parse", content=make_pdf(cv_text), headers=AUTH)
    out = capfd.readouterr()
    assert "ayesha" not in (caplog.text + out.out + out.err).lower()


def test_match_and_capabilities(api):
    assert api.get("/capabilities", headers=AUTH).json() == {"apply": True, "autoSubmit": False, "explain": False, "embeddings": "light"}
    r = api.post("/match", json={"profile": {"skills": ["React"]}, "postings": [{"id": "a", "title": "React Intern", "description": "React"}]}, headers=AUTH).json()
    assert r["method"] == "light" and r["results"][0]["id"] == "a" and r["results"][0]["score"] > 50
    r = api.post("/match/explain", json={"profile": {}, "posting": {"id": "a", "title": "x"}, "result": {}}, headers=AUTH)
    assert r.status_code == 422 and "not set up" in r.json()["message"]


def test_apply_rules(api, monkeypatch):
    from app.config import get_settings

    start = {"threadId": "thread-123456", "url": "https://www.linkedin.com/jobs/view/1", "profile": {}}
    r = api.post("/apply/start", json=start, headers=AUTH)
    assert r.status_code == 422 and "Greenhouse and Lever" in r.json()["message"]
    r = api.post("/apply/resume", json={"threadId": "thread-123456", "approved": True}, headers=AUTH)
    assert r.status_code == 422 and "no longer waiting" in r.json()["message"]
    for bad in ("yes", 1, None, "true "):
        assert api.post("/apply/resume", json={"threadId": "thread-123456", "approved": bad}, headers=AUTH).status_code in (400, 422)
    monkeypatch.setenv("APPLY_MODE", "off")
    get_settings.cache_clear()
    assert api.get("/capabilities", headers=AUTH).json()["apply"] is False
    r = api.post("/apply/start", json=start, headers=AUTH)
    assert r.status_code == 422 and "off on this server" in r.json()["message"]
