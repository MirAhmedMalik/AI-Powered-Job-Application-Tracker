import asyncio
import base64
from urllib.parse import urlsplit

import pytest
from forms import Site

from app.apply import browser, gate, graph
from app.apply.browser import ApplyError
from app.apply.fields import AnswerError, apply_answers, classify, form_hash, left_for_user, plan

PROFILE = {"firstName": "Ayesha", "lastName": "Khan", "fullName": "Ayesha Khan", "email": "ayesha@example.com", "phone": "+92 300 1234567",
           "linkedin": "https://linkedin.com/in/ayesha", "github": "https://github.com/ayesha", "website": "", "location": "", "company": "", "hasCv": True}
CV = {"name": "cv.pdf", "mime": "application/pdf", "data": b"%PDF-1.4 my cv"}


# ------------------------------------------------------------------ field rules
@pytest.mark.parametrize("label", [
    "Password", "Social Security Number", "CNIC", "National ID number", "Passport number", "Date of Birth", "What is your age?", "Gender", "Gender identity", "Pronouns",
    "Race / Ethnicity", "Are you Hispanic/Latino?", "Veteran Status", "Disability status", "Do you have a disability?", "Religion", "Marital status", "Nationality",
    "Have you been convicted of a crime?", "Bank account number", "Please let us know if you need any accommodations", "Health conditions",
    "Please let us know if there are any adjustments we can make to assist you",
])
def test_sensitive_labels(label):
    assert classify({"label": label, "key": "q_1", "type": "text"})[0] == "sensitive"


@pytest.mark.parametrize("f", [
    {"label": "", "key": "gender", "type": "combobox"}, {"label": "Question 4", "key": "survey[field0]", "type": "radio", "options": ["Woman", "Man", "Prefer not to say"]},
    {"label": "Code", "key": "x", "type": "password"}, {"label": "", "key": "date_of_birth", "type": "text"}, {"label": "ID", "key": "hispanic_ethnicity", "type": "select"},
])
def test_sensitive_by_name_options_or_type(f):
    assert classify(f)[0] == "sensitive"


@pytest.mark.parametrize("label,key,want", [
    ("First Name*", "first_name", "firstName"), ("Last Name *", "last_name", "lastName"), ("Full name ✱", "name", "fullName"), ("Email*", "email", "email"),
    ("Phone", "phone", "phone"), ("LinkedIn Profile", "question_39", "linkedin"), ("LinkedIn URL", "urls[LinkedIn]", "linkedin"), ("GitHub URL", "urls[GitHub]", "github"),
    ("Portfolio URL", "urls[Portfolio]", "website"), ("Current location ✱", "location", "location"), ("Current company ✱", "org", "company"),
])
def test_auto_fields(label, key, want):
    assert classify({"label": label, "key": key, "type": "text"}) == ("auto", want)


@pytest.mark.parametrize("label", ["What's the name you'd prefer us to use?", "Name of your manager", "Email of a reference", "Why us?", "Phone number of your emergency contact", "Will you require sponsorship?", "Salary expectations"])
def test_other_questions_are_asked(label):
    assert classify({"label": label, "key": "question_1", "type": "text"}) == ("ask", "")


@pytest.mark.parametrize("label,kind", [("I agree to the privacy policy", "checkbox"), ("I certify that this is true", "checkbox"), ("Signature", "text"), ("Spotify has my consent to contact me", "checkbox")])
def test_consent_is_left_to_the_user(label, kind):
    assert classify({"label": label, "key": "q", "type": kind})[0] == "consent"


def test_answers_are_checked():
    fields = plan([
        {"key": "name", "label": "Full name", "type": "text", "required": True}, {"key": "why", "label": "Why?", "type": "textarea", "required": True},
        {"key": "s", "label": "Sponsorship?", "type": "radio", "options": ["Yes", "No"]}, {"key": "t", "label": "Tools", "type": "checkbox", "options": ["Git", "Docker"]},
        {"key": "g", "label": "Gender", "type": "select", "options": ["A", "B"]}, {"key": "a", "label": "I agree to the terms of use", "type": "checkbox", "options": ["I agree"]},
    ], PROFILE)
    out = {f["key"]: f for f in apply_answers(fields, {"why": " Because ", "s": "No", "t": ["Git"], "name": "A. Khan", "g": ""})}
    assert (out["why"]["value"], out["why"]["filledBy"], out["s"]["value"], out["t"]["value"], out["name"]["filledBy"]) == ("Because", "user", "No", ["Git"], "user")
    for bad in ({"g": "A"}, {"a": ["I agree"]}, {"s": "Maybe"}, {"t": ["Other"]}, {"nope": "x"}, {"why": "x" * 5000}):
        with pytest.raises(AnswerError):
            apply_answers(fields, bad)
    assert left_for_user(fields) == ["Why?"]
    assert fields[1]["value"] == "", "the plan itself is not changed"


def test_form_hash_follows_the_form_not_the_values():
    raw = [{"key": "a", "label": "Email", "type": "text", "required": True}]
    assert form_hash(plan(raw, PROFILE)) == form_hash(plan(raw, {}))
    assert form_hash(plan(raw, {})) != form_hash(plan([{**raw[0], "label": "Other"}], {}))


@pytest.mark.parametrize("url", ["https://www.linkedin.com/jobs/view/1", "https://www.rozee.pk/x", "http://jobs.lever.co/a/b", "https://jobs.lever.co.evil.io/a", "https://example.com",
                                 "file:///etc/passwd", "http://127.0.0.1/", "javascript:1", ""])
def test_only_greenhouse_and_lever(url):
    with pytest.raises(ApplyError, match="Greenhouse and Lever"):
        browser.check_url(url)


# ------------------------------------------------------------------ real browser, local pages
def has_browser() -> bool:
    async def probe():
        async with browser.async_playwright() as p:
            await (await browser._launch(p, True)).close()

    try:
        asyncio.run(probe())
        return True
    except Exception:
        return False


needs_browser = pytest.mark.skipif(not has_browser(), reason="no Chrome or Edge here")


@pytest.fixture
def site(monkeypatch):
    s = Site()
    local = lambda url, *_: url if urlsplit(str(url)).netloc == urlsplit(s.base).netloc else ""
    monkeypatch.setattr(browser, "safe_url", local)
    monkeypatch.setattr(browser, "FORM_WAIT_MS", 3000)
    graph._started.clear()

    async def public(host):
        return host if host == "127.0.0.1" else ""

    monkeypatch.setattr(gate, "public_address", public)
    # tests never open a visible window
    real = browser.open_filled
    monkeypatch.setattr(browser, "open_filled", lambda *a, **k: real(*a, **{**k, "headless": True}))
    yield s
    s.server.shutdown()


def by_label(fields):
    return {f["label"].rstrip(" *✱"): f for f in fields}


@needs_browser
def test_greenhouse_preview_leaks_nothing(site):
    out = asyncio.run(graph.start("t1", site.base + "/gh", PROFILE))
    f = by_label(out["fields"])
    assert out["status"] == "awaiting_approval"
    assert (f["First Name"]["value"], f["Email"]["value"], f["Phone"]["value"], f["LinkedIn Profile"]["value"]) == ("Ayesha", "ayesha@example.com", "+92 300 1234567", "https://linkedin.com/in/ayesha")
    assert f["Will you require sponsorship?"]["options"] == ["Yes", "No"] and f["Will you require sponsorship?"]["value"] == ""
    for label in ("Gender", "National ID number", "Create a password"):
        assert (f[label]["category"], f[label]["value"]) == ("sensitive", "")
    assert f["I agree to the privacy policy"]["category"] == "consent"
    assert (f["Resume/CV"]["category"], f["Resume/CV"]["filledBy"]) == ("file", "cv")
    assert base64.b64decode(out["screenshot"])[:2] == b"\xff\xd8"
    # the hostile page tried to send everything by fetch, beacon, image, websocket and on close
    assert site.sent() == [], "nothing may leave before approval"
    graph.forget("t1")


@needs_browser
def test_lever_preview(site):
    out = asyncio.run(graph.start("t2", site.base + "/lever", PROFILE))
    f = by_label(out["fields"])
    assert (f["Full name"]["value"], f["GitHub URL"]["value"]) == ("Ayesha Khan", "https://github.com/ayesha")
    assert f["Have you worked here before?"]["options"] == ["Yes", "No"] and f["Have you worked here before?"]["required"]
    assert f["Office"]["options"] == ["Lahore", "Karachi"]
    assert f["Pronouns"]["category"] == "sensitive"
    assert "Race" not in f, "hidden survey questions are ignored"
    assert all(not x["value"] for x in out["fields"] if x["category"] in {"sensitive", "consent"})
    assert site.sent() == []
    graph.forget("t2")


@needs_browser
def test_approve_opens_the_filled_page_and_submits_nothing(site):
    async def flow():
        out = await graph.start("t3", site.base + "/lever", PROFILE)
        f = by_label(out["fields"])
        answers = {f["Have you worked here before?"]["key"]: "No", f["Which tools do you use?"]["key"]: ["Docker"], f["Office"]["key"]: "Karachi", f["Current company"]["key"]: "Pixel Forge"}
        result = await graph.resume("t3", {"approved": True, "formHash": out["formHash"], "answers": answers}, CV)
        page = browser._open_windows["t3"].contexts[0].pages[0]
        values = await page.evaluate("""() => ({name: document.querySelector('[name=name]').value, org: document.querySelector('[name=org]').value, office: document.querySelector('[name=office]').value,
          worked: document.querySelector('[name="cards[1][field0]"]:checked').value, tools: [...document.querySelectorAll('[name="cards[2][field0]"]:checked')].map(e => e.value),
          pronouns: document.querySelectorAll('[name=pronouns]:checked').length, consent: document.querySelectorAll('[name="consent[marketing]"]:checked').length,
          file: document.querySelector('[name=resume]').files[0].name})""")
        await browser.close_all()
        await asyncio.sleep(0.3)
        return result, values

    result, values = asyncio.run(flow())
    assert (result["status"], result["cvAttached"], result["notFilled"], result["leftForYou"]) == ("opened", True, [], [])
    assert values == {"name": "Ayesha Khan", "org": "Pixel Forge", "office": "2", "worked": "n", "tools": ["2"], "pronouns": 0, "consent": 0, "file": "cv.pdf"}
    assert [r for r in site.requests if "submit" in r[1]] == [], "the agent does not press Submit"
    assert browser._open_windows == {}


@needs_browser
def test_reject_opens_nothing(site):
    async def flow():
        await graph.start("t4", site.base + "/lever", PROFILE)
        n = len(site.requests)
        result = await graph.resume("t4", {"approved": False})
        return result, len(site.requests) - n

    assert asyncio.run(flow()) == ({"status": "rejected"}, 0)
    assert browser._open_windows == {}


@needs_browser
@pytest.mark.parametrize("decision", [
    {}, {"approved": "yes"}, {"approved": 1}, {"approved": None},
])
def test_anything_but_a_clear_yes_is_a_no(site, decision):
    async def flow():
        await graph.start("t5", site.base + "/lever", PROFILE)
        return await graph.resume("t5", decision)

    assert asyncio.run(flow())["status"] == "rejected"


@needs_browser
def test_approval_is_tied_to_the_form_and_works_once(site):
    async def flow():
        out = await graph.start("t6", site.base + "/lever", PROFILE)
        ok = {"approved": True, "formHash": out["formHash"]}
        with pytest.raises(ApplyError, match="does not belong"):
            await graph.resume("t6", {**ok, "formHash": "other"})
        key = by_label(out["fields"])["Pronouns"]["key"]
        with pytest.raises(AnswerError, match="only be filled in by you"):
            await graph.resume("t6", {**ok, "answers": {key: ["She/her"]}})
        # still waiting after the two bad tries; now the employer changes the form
        site.pages["/lever"] = site.pages["/lever"].replace("Current company", "Bank account number")
        with pytest.raises(ApplyError, match="form changed"):
            await graph.resume("t6", ok)
        with pytest.raises(ApplyError, match="no longer waiting"):
            await graph.resume("t6", ok)
        with pytest.raises(ApplyError, match="no longer waiting"):
            await graph.resume("never-started", ok)

    asyncio.run(flow())
    assert browser._open_windows == {}


@needs_browser
def test_auto_submit_needs_both_switches_and_no_captcha(site, monkeypatch):
    from app.config import get_settings

    async def flow(path, auto, allowed):
        monkeypatch.setenv("ALLOW_AUTO_SUBMIT", allowed)
        get_settings.cache_clear()
        out = await graph.start("t7", site.base + path, PROFILE)
        key = by_label(out["fields"])["Have you worked here before?"]["key"]
        r = await graph.resume("t7", {"approved": True, "formHash": out["formHash"], "answers": {key: "No"}, "autoSubmit": auto}, CV)
        await browser.close_all()
        await asyncio.sleep(0.3)
        return r["status"], [x for x in site.requests if "submit" in x[1]]

    assert get_settings().allow_auto_submit is False, "off by default"
    assert asyncio.run(flow("/lever", True, "false")) == ("opened", [])
    assert asyncio.run(flow("/lever", False, "true")) == ("opened", [])
    assert asyncio.run(flow("/captcha", True, "true")) == ("opened", [])
    assert asyncio.run(flow("/lever", True, "true")) == ("submitted", [("POST", "/submit")])


@needs_browser
def test_pages_without_a_form_or_that_leave_the_board(site):
    site.pages["/away"] = "<script>location.href='https://example.com/other'</script>"
    with pytest.raises(ApplyError, match="did not load"):
        asyncio.run(graph.start("t8", site.base + "/noform", PROFILE))
    with pytest.raises(ApplyError):
        asyncio.run(graph.start("t9", site.base + "/away", PROFILE))
    assert graph._started == {}


@needs_browser
def test_private_network_is_out_of_reach(site, monkeypatch):
    async def none(host):
        return ""

    monkeypatch.setattr(gate, "public_address", none)
    with pytest.raises(ApplyError):
        asyncio.run(graph.start("t10", site.base + "/lever", PROFILE))
    assert site.requests == []


def test_public_address():
    run = asyncio.run
    for host in ("127.0.0.1", "localhost", "169.254.169.254", "10.0.0.5", "192.168.1.1", "::1", "0.0.0.0", "no-such-host.invalid"):
        assert run(gate.public_address(host)) == "", host
    assert run(gate.public_address("8.8.8.8")) == "8.8.8.8"


def test_gate_refuses_writing_other_ports_and_everything_after_cut(site):
    async def ask(g, text):
        r, w = await asyncio.open_connection("127.0.0.1", g.port)
        w.write(text.encode())
        data = await asyncio.wait_for(r.read(), 5)
        w.close()
        return data.split(b"\r\n")[0].decode()

    async def flow():
        g = await gate.Gate().start()
        out = [await ask(g, f"GET {site.base}/lever HTTP/1.1\r\nHost: x\r\n\r\n"), await ask(g, f"POST {site.base}/submit HTTP/1.1\r\nHost: x\r\n\r\n"),
               await ask(g, "CONNECT 127.0.0.1:22 HTTP/1.1\r\n\r\n"), await ask(g, "nonsense\r\n\r\n")]
        r, w = await asyncio.open_connection("127.0.0.1", g.port)  # open before the cut
        g.cut()
        try:
            w.write(f"GET {site.base}/leak HTTP/1.1\r\nHost: x\r\n\r\n".encode())
            await w.drain()
            late = await asyncio.wait_for(r.read(), 3)
        except OSError:
            late = b""
        with pytest.raises(OSError):
            await asyncio.open_connection("127.0.0.1", g.port)
        return out, late

    out, late = asyncio.run(flow())
    assert [x.split(" ")[1] if x else "" for x in out] == ["200", "403", "403", ""]
    assert b"200" not in late and site.sent() == []


def test_waiting_forms_are_forgotten_after_a_day(monkeypatch):
    graph._started["old"] = 0
    graph._clean_old()
    assert "old" not in graph._started
