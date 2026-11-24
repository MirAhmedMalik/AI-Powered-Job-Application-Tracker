import asyncio
import time

import httpx
import pytest

from app.sources import base, cache, fetchers, registry
from app.sources.base import SourceError, safe_url
from app.sources.links import read_link, resolve_link

REMOTIVE = {"jobs": [
    {"id": 1, "url": "https://remotive.com/remote-jobs/dev/one-1", "title": "React Developer", "company_name": "Acme", "job_type": "full_time",
     "tags": ["react", "React", "css"], "candidate_required_location": "Worldwide", "salary": "$50k", "publication_date": "2026-11-19T14:58:42",
     "description": "<p>Build <b>things</b></p><script>bad()</script>"},
    {"id": 2, "url": "https://evil.example/x", "title": "Wrong host", "company_name": "Evil"},
    {"id": 3, "url": "javascript:alert(1)", "title": "Script link", "company_name": "Evil"},
    {"id": 4},
    "not a job",
]}


@pytest.fixture
def web(monkeypatch):
    """Fake internet: web.routes[url] = json, int status, or exception. web.calls lists what was requested."""
    class Web:
        routes: dict = {}
        calls: list = []

    w = Web()
    w.routes, w.calls = {}, []

    def handle(request: httpx.Request):
        url = str(request.url).split("?")[0]
        w.calls.append(url)
        answer = w.routes.get(url, 404)
        if isinstance(answer, list) and answer and isinstance(answer[0], (int, Exception)):
            answer = answer.pop(0) if len(answer) > 1 else answer[0]
        if isinstance(answer, Exception):
            raise answer
        if isinstance(answer, httpx.Response):
            return answer
        return httpx.Response(answer) if isinstance(answer, int) else httpx.Response(200, json=answer)

    monkeypatch.setattr(base, "_client", httpx.AsyncClient(transport=httpx.MockTransport(handle), follow_redirects=False))

    async def no_wait(_):
        return None

    monkeypatch.setattr(base.asyncio, "sleep", no_wait)
    cache._locks.clear()
    return w


run = asyncio.run


def test_remotive_is_cleaned_and_credited(web):
    web.routes["https://remotive.com/api/remote-jobs"] = REMOTIVE
    out = run(registry.fetch_feed("remotive"))
    assert [j["externalId"] for j in out["jobs"]] == ["1"], "bad hosts, script links and broken items are dropped"
    j = out["jobs"][0]
    assert j["source"] == "Remotive" and j["url"] == j["applyUrl"] == "https://remotive.com/remote-jobs/dev/one-1"
    assert j["description"] == "Build things"
    assert j["tags"] == ["react", "css"] and j["jobType"] == "Remote" and j["employment"] == "full time"
    assert j["postedAt"].startswith("2026-11-19T14:58:42")
    assert registry.CREDIT["Remotive"]["name"] == "Remotive"


def test_remoteok_skips_the_legal_item(web):
    web.routes["https://remoteok.com/api"] = [
        {"legal": "terms"},
        {"id": "9", "url": "https://remoteOK.com/remote-jobs/x-9", "position": "Python Dev", "company": "Thrive", "location": "", "tags": ["python"],
         "salary_min": 60000, "salary_max": 90000, "date": "2026-11-23T16:00:27+00:00", "description": "<p>Hi</p>"},
    ]
    j = run(registry.fetch_feed("remoteok"))["jobs"][0]
    assert (j["title"], j["location"], j["salary"]) == ("Python Dev", "Worldwide", "USD 60,000 to 90,000 a year")


def test_greenhouse_filters_titles_and_builds_board_links(web):
    web.routes["https://boards-api.greenhouse.io/v1/boards/gitlab/jobs"] = {"jobs": [
        {"id": 7, "title": "Frontend Engineer", "company_name": "GitLab", "location": {"name": "Remote, APAC"}, "absolute_url": "https://evil.example/x",
         "first_published": "2026-11-23T17:02:31-05:00", "content": "&lt;p&gt;React&lt;/p&gt;", "departments": [{"name": "Engineering"}]},
        {"id": 8, "title": "Account Executive", "location": {"name": "Paris"}},
        {"id": 9, "title": "Office Manager", "location": None},
    ]}
    jobs = run(registry.fetch_feed("greenhouse:gitlab"))["jobs"]
    assert len(jobs) == 1
    j = jobs[0]
    assert j["externalId"] == "gitlab:7" and j["applyUrl"] == "https://job-boards.greenhouse.io/gitlab/jobs/7"
    assert (j["jobType"], j["category"], j["description"], j["postedAt"][:16]) == ("Remote", "Engineering", "React", "2026-11-23T22:02")


def test_lever(web):
    web.routes["https://api.lever.co/v0/postings/spotify"] = [
        {"id": "2a55d6c9-c564-443a-be3e-a3851db5a93b", "text": "Backend Engineer", "categories": {"location": "London", "team": "Data", "commitment": "Permanent"},
         "workplaceType": "hybrid", "hostedUrl": "https://jobs.lever.co/spotify/2a55", "applyUrl": "https://jobs.lever.co/spotify/2a55/apply", "createdAt": 1792767640768,
         "descriptionPlain": "Intro\nMore", "lists": [{"text": "You will", "content": "<li>Build</li><li>Ship</li>"}]},
        {"id": "x", "text": "Lawyer", "hostedUrl": "https://jobs.lever.co/spotify/x"},
    ]
    jobs = run(registry.fetch_feed("lever:spotify"))["jobs"]
    assert len(jobs) == 1
    j = jobs[0]
    assert (j["company"], j["jobType"], j["applyUrl"][-5:]) == ("Spotify", "Hybrid", "apply")
    assert j["description"] == "Intro\nMore\n\nYou will\n- Build\n- Ship"


def test_min_time_between_calls(web):
    web.routes["https://remotive.com/api/remote-jobs"] = REMOTIVE
    first = run(registry.fetch_feed("remotive"))
    again = run(registry.fetch_feed("remotive"))
    assert len(web.calls) == 1 and again["jobs"] == first["jobs"] and not again["stale"]
    assert first["nextAt"] - first["fetchedAt"] == 6 * 3600
    # 4 calls a day at most
    assert 24 * 3600 / registry.feeds()["remotive"]["minSeconds"] <= 4


def test_requests_at_the_same_time_make_one_call(web):
    web.routes["https://remotive.com/api/remote-jobs"] = REMOTIVE

    async def many():
        return await asyncio.gather(*[registry.fetch_feed("remotive") for _ in range(5)])

    assert len(run(many())) == 5 and len(web.calls) == 1


def test_old_results_are_used_when_a_source_fails(web, monkeypatch):
    url = "https://remotive.com/api/remote-jobs"
    web.routes[url] = REMOTIVE
    run(registry.fetch_feed("remotive"))
    later = time.time() + 7 * 3600
    monkeypatch.setattr(cache.time, "time", lambda: later)
    web.routes[url] = 500
    out = run(registry.fetch_feed("remotive"))
    assert out["stale"] and len(out["jobs"]) == 1
    n = len(web.calls)
    assert run(registry.fetch_feed("remotive"))["stale"] and len(web.calls) == n, "a failing source is left alone for a while"


def test_retries_then_gives_up(web):
    url = "https://remoteok.com/api"
    web.routes[url] = [httpx.ConnectTimeout("slow"), 503, [{"legal": ""}]]
    assert run(registry.fetch_feed("remoteok"))["jobs"] == [] and len(web.calls) == 3
    web.calls.clear()
    web.routes["https://api.lever.co/v0/postings/palantir"] = 500
    with pytest.raises(SourceError, match="can't be reached"):
        run(registry.fetch_feed("lever:palantir"))
    assert len(web.calls) == 3


def test_429_is_respected(web):
    web.routes["https://remoteok.com/api"] = httpx.Response(429, headers={"retry-after": "1200"})
    with pytest.raises(SourceError) as e:
        run(registry.fetch_feed("remoteok"))
    assert e.value.retry_after == 1200 and len(web.calls) == 1
    with pytest.raises(SourceError):
        run(registry.fetch_feed("remoteok"))
    assert len(web.calls) == 1


@pytest.mark.parametrize("answer", [httpx.Response(302, headers={"location": "http://169.254.169.254/"}), httpx.Response(200, content=b"<html>"), 403])
def test_redirects_html_and_errors_are_refused(web, answer):
    web.routes["https://remoteok.com/api"] = answer
    with pytest.raises(SourceError):
        run(registry.fetch_feed("remoteok"))
    assert set(web.calls) == {"https://remoteok.com/api"}


def test_huge_answers_are_refused(web, monkeypatch):
    monkeypatch.setattr(base, "MAX_BYTES", 1000)
    web.routes["https://remoteok.com/api"] = [{"legal": "x" * 5000}]
    with pytest.raises(SourceError, match="too large"):
        run(registry.fetch_feed("remoteok"))


def test_unknown_feed_and_adzuna_off(web):
    for key in ["nope", "greenhouse:not-in-list", "adzuna:gb", "greenhouse:../../x"]:
        with pytest.raises(SourceError, match="Unknown"):
            run(registry.fetch_feed(key))
    assert web.calls == []


def test_adzuna_when_set_up(web, monkeypatch):
    monkeypatch.setenv("ADZUNA_APP_ID", "id")
    monkeypatch.setenv("ADZUNA_APP_KEY", "key")
    fetchers.get_settings.cache_clear()
    web.routes["https://api.adzuna.com/v1/api/jobs/gb/search/1"] = {"results": [
        {"id": "5", "redirect_url": "https://www.adzuna.co.uk/jobs/land/ad/5", "title": "<strong>Junior</strong> Developer", "company": {"display_name": "Harbor"}}]}
    assert run(registry.fetch_feed("adzuna:gb"))["jobs"][0]["title"] == "Junior Developer"


@pytest.mark.parametrize("bad", ["http://remotive.com/x", "https://remotive.com.evil.io/", "https://evilremotive.com/", "https://user@remotive.com/",
                                 "https://remotive.com:8080/", "//remotive.com", "javascript:1", "https://remotive.com/\nx", None, 5, "https://[bad"])
def test_safe_url_refuses(bad):
    assert safe_url(bad, "remotive.com") == ""


def test_safe_url_accepts():
    assert safe_url("https://www.remotive.com/a?b=1", "remotive.com") == "https://www.remotive.com/a?b=1"


@pytest.mark.parametrize("url,source", [
    ("https://www.rozee.pk/job/detail/123", "Rozee"), ("https://pk.indeed.com/viewjob?jk=1", "Indeed"), ("https://www.linkedin.com/jobs/view/1", "LinkedIn"),
    ("https://www.glassdoor.com/job/1", "Glassdoor"), ("https://careers.example.com/x", "Other"), ("http://127.0.0.1:8000/admin", "Other"), ("http://169.254.169.254/", "Other"),
    ("https://linkedin.com.evil.io/jobs", "Other"), ("https://remotive.com/remote-jobs/x", "Remotive"),
])
def test_links_to_other_sites_are_never_opened(web, url, source):
    out = run(resolve_link(url))
    assert out["source"] == source and out["posting"] is None
    assert web.calls == [], "no request may be made"


def test_link_lookup_greenhouse_and_lever(web):
    web.routes["https://boards-api.greenhouse.io/v1/boards/acme/jobs/42"] = {"id": 42, "title": "Dev", "company_name": "Acme", "location": {"name": "Lahore"}, "content": "x"}
    out = run(resolve_link("https://boards.greenhouse.io/acme/jobs/42?gh_src=abc"))
    assert out["posting"]["company"] == "Acme" and "lookup" not in out
    uid = "2a55d6c9-c564-443a-be3e-a3851db5a93b"
    web.routes[f"https://api.lever.co/v0/postings/acme/{uid}"] = {"id": uid, "text": "Dev", "hostedUrl": f"https://jobs.lever.co/acme/{uid}"}
    assert run(resolve_link(f"https://jobs.lever.co/acme/{uid}/apply"))["posting"]["title"] == "Dev"
    assert read_link("https://job-boards.greenhouse.io/acme/../../jobs/1")["lookup"] is None


@pytest.mark.parametrize("bad", ["", "hello", "ftp://x.com/a", "https://", "https://nodots/", "https://a b.com", "https://x.com/" + "a" * 600])
def test_bad_links(bad):
    with pytest.raises(SourceError, match="https://"):
        read_link(bad)
