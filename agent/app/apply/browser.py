"""Opens Greenhouse and Lever application forms with the browser that is already installed (Chrome or Edge).

Before approval (read_form):
- invisible browser, empty profile, no cookies
- only GET requests, only public hosts, the page can't leave the job board
- all traffic goes through a local gate (gate.py). When the form is loaded the gate is CUT,
  and only then values are typed for the preview picture. Nothing can leave any more, on any channel
- no file is attached, nothing is clicked except drop-down lists, the browser is closed

After approval (open_filled):
- a visible window with the approved values. The user checks it and presses Submit.
Captchas are never touched.
"""
import asyncio
import base64
import re
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import Page, async_playwright

from ..config import get_settings
from ..sources.base import safe_url
from .fields import FILLABLE
from .gate import Gate

BOARD_HOSTS = ("job-boards.greenhouse.io", "boards.greenhouse.io", "jobs.lever.co")
CHANNELS = ("chrome", "msedge", None)  # None = Playwright's own Chromium, if someone installed it
MAX_WINDOWS = 3
FORM_WAIT_MS = 15_000
_one_at_a_time = asyncio.Semaphore(1)  # browsers are heavy
_open_windows: dict[str, object] = {}


class ApplyError(Exception):
    """Safe to show."""

    def __init__(self, message: str, retry: bool = False):
        super().__init__(message)
        self.retry = retry


def check_url(url: str) -> str:
    ok = safe_url(url, *BOARD_HOSTS)
    if not ok:
        raise ApplyError("The agent fills in Greenhouse and Lever forms only. Open other sites yourself.")
    return ok


def same_board(url: str) -> bool:
    return bool(safe_url(url, *BOARD_HOSTS))


# ------------------------------------------------------------------ read the form
# Runs in the page. Returns plain data about visible controls and marks each with data-jt="n".
_READ = r"""() => {
  const forms = [...document.querySelectorAll('form')];
  const form = forms.sort((a, b) => b.querySelectorAll('input,select,textarea').length - a.querySelectorAll('input,select,textarea').length)[0];
  if (!form) return null;
  const text = (e) => (e ? e.innerText || e.textContent || '' : '').replace(/\s+/g, ' ').trim();
  const shown = (e) => {
    if (e.type === 'file') return true;                       // file inputs are usually hidden behind a button
    if (e.closest('[aria-hidden=true]')) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return (r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none') || (['radio', 'checkbox'].includes(e.type) && e.labels && [...e.labels].some((l) => l.getBoundingClientRect().height > 1));
  };
  const byId = (e) => (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => id && document.getElementById(id)).filter(Boolean).map(text).join(' ');
  const own = (e) => byId(e) || text(e.labels && e.labels[0]) || e.getAttribute('aria-label') || '';
  const block = (e) => e.closest('.application-question, .field-wrapper, .select__container, .phone-input, fieldset, .field');
  const question = (e) => { const b = block(e); return text(b && b.querySelector('.application-label, legend, label, .label')) ; };
  const out = [], groups = {};
  let n = 0;
  for (const e of form.querySelectorAll('input, select, textarea')) {
    const tag = e.tagName.toLowerCase(), t = (e.type || '').toLowerCase();
    if (['hidden', 'submit', 'button', 'image', 'reset', 'search'].includes(t) || e.disabled || e.readOnly) continue;
    if (!shown(e) || e.tabIndex === -1 && !['radio', 'checkbox', 'file'].includes(t) && !e.id && !e.name) continue;
    const key = e.name || e.id;
    if (!key) continue;                                       // helper inputs of custom widgets
    e.setAttribute('data-jt', String(n));
    const star = (s) => /[*✱]/.test(s);
    if (t === 'radio' || t === 'checkbox') {
      const g = groups[key];
      const label = question(e) || own(e);
      const option = own(e) || e.value;
      if (g) { g.options.push(option); g.marks.push(n); g.required = g.required || e.required; }
      else { groups[key] = { key, label, type: t, required: e.required || star(label), options: [option], marks: [n] }; out.push(groups[key]); }
    } else {
      // the text of a <label> around a <select> also holds all its options
      const direct = !['file'].includes(t) && tag !== 'select';
      let label = direct ? own(e) || question(e) || e.placeholder || '' : question(e) || own(e);
      if (tag === 'select') label = label.split(text(e.options[0]) || '(none)')[0].trim() || label.slice(0, 120);
      const type = tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea' : e.getAttribute('role') === 'combobox' ? 'combobox' : t;
      out.push({ key, label, type, required: e.required || e.getAttribute('aria-required') === 'true' || star(label),
        options: tag === 'select' ? [...e.options].filter((o) => o.value).map(text) : [], marks: [n] });
    }
    n++;
  }
  return out;
}"""


async def _choices(page: Page, box):
    """The options of THIS drop-down (a page can hold several lists)."""
    owner = await box.get_attribute("aria-controls") or await box.get_attribute("aria-owns") or ""
    if owner:
        return page.locator(f'[id="{owner}"] [role=option]'.replace("\\", ""))
    return page.locator("[role=option]").locator("visible=true")


async def _combobox_options(page: Page, mark: int) -> list[str]:
    box = page.locator(f'[data-jt="{mark}"]')
    try:
        await box.click(timeout=2000)
        options = await _choices(page, box)
        await options.first.wait_for(state="visible", timeout=2500)
        texts = await options.all_inner_texts()
        return [t.strip() for t in texts if t.strip()][:300]
    except PlaywrightError:
        return []
    finally:
        await page.keyboard.press("Escape")


async def _collect(page: Page) -> list[dict]:
    raw = await page.evaluate(_READ)
    if not raw:
        raise ApplyError("No application form was found on this page. The job may be closed.")
    return raw


async def _fill(page: Page, raw: list[dict], fields: list[dict]) -> list[str]:
    """Type the values. Returns the keys that could not be filled."""
    marks = {r["key"]: r for r in raw}
    failed = []
    for f in fields:
        value, r = f["value"], marks.get(f["key"])
        if not value or f["category"] not in {"auto", "ask"} or f["type"] not in FILLABLE or not r:
            continue
        box = page.locator(f'[data-jt="{r["marks"][0]}"]')
        try:
            if f["type"] in {"radio", "checkbox"}:
                for option in value if isinstance(value, list) else [value]:
                    await page.locator(f'[data-jt="{r["marks"][f["options"].index(option)]}"]').check(timeout=3000, force=True)
            elif f["type"] == "select":
                await box.select_option(label=value, timeout=3000)
            elif f["type"] == "combobox":
                await box.click(timeout=3000)
                await box.fill(value, timeout=3000)
                await (await _choices(page, box)).get_by_text(value, exact=True).first.click(timeout=2500)
            else:
                await box.fill(value, timeout=3000)
        except (PlaywrightError, ValueError):
            failed.append(f["key"])
    return failed


# ------------------------------------------------------------------ browsers
async def _launch(p, headless: bool, **options):
    last = None
    for channel in CHANNELS:
        try:
            return await p.chromium.launch(channel=channel, headless=headless, **options)
        except PlaywrightError as exc:
            last = exc
    raise ApplyError("No browser found. Install Chrome or Edge on the computer where the agent runs.") from last


async def _goto(page: Page, url: str) -> None:
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
        await page.locator("form input").first.wait_for(state="attached", timeout=FORM_WAIT_MS)
        await page.wait_for_timeout(1200)  # widgets finish drawing
    except PlaywrightError as exc:
        if not same_board(page.url):
            raise ApplyError("This job sends you to another website. Apply there yourself.") from exc
        raise ApplyError("The application form did not load. The job may be closed, or the site is slow.", retry=True) from exc
    if not same_board(page.url):
        raise ApplyError("This job sends you to another website. Apply there yourself.")


@asynccontextmanager
async def _sealed_page(p):
    """A page that can only read, and whose network can be cut. Yields (page, cut)."""
    gate = await Gate().start()
    try:
        browser = await _launch(
            p,
            headless=True,
            proxy={"server": f"http://127.0.0.1:{gate.port}", "bypass": "<-loopback>"},  # also localhost goes through the gate
            args=[
                "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",  # no DNS lookups of its own
                "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
                "--disable-quic",
                "--disable-background-networking",
                "--disable-features=msEdgeEditorSpellcheck,SpellcheckService",
            ],
        )
        try:
            context = await browser.new_context(service_workers="block", accept_downloads=False, viewport={"width": 1000, "height": 1400})

            async def only_reading(route):
                request = route.request
                leaves = request.is_navigation_request() and request.frame.parent_frame is None and not same_board(request.url)
                if gate.is_cut or request.method != "GET" or leaves or request.resource_type == "media" or (not request.is_navigation_request() and re.search(r"captcha", request.url, re.I)):
                    await route.abort()
                else:
                    await route.continue_()

            await context.route("**/*", only_reading)
            await context.route_web_socket("**/*", lambda ws: ws.close())
            page = await context.new_page()
            page.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
            context.on("page", lambda other: asyncio.ensure_future(other.close()) if other != page else None)

            async def cut():
                gate.cut()
                await context.set_offline(True)

            yield page, cut
        finally:
            gate.cut()  # before the browser closes: pages may send things while closing
            await browser.close()
    finally:
        gate.cut()


async def read_form(url: str, make_plan) -> dict:
    """Load the form, cut the network, fill a copy for the picture. make_plan(raw) -> fields."""
    url = check_url(url)
    async with _one_at_a_time, async_playwright() as p:
        async with _sealed_page(p) as (page, cut):
            await _goto(page, url)
            await cut()  # from here on nothing can leave this browser
            raw = await _collect(page)
            fields = make_plan(raw)
            for r in raw:  # read the choices of drop-down widgets the user may answer
                f = next((x for x in fields if x["key"] == r["key"]), None)
                if f and f["type"] == "combobox" and f["category"] == "ask":
                    r["options"] = await _combobox_options(page, r["marks"][0])
            fields = make_plan(raw)
            failed = await _fill(page, raw, fields)
            for f in fields:
                if f["key"] in failed:
                    f["value"], f["filledBy"] = "", ""
            await page.keyboard.press("Escape")
            shot = await page.locator("form").filter(has=page.locator("[data-jt]")).first.screenshot(type="jpeg", quality=60, timeout=15_000, animations="disabled")
            return {"fields": fields, "screenshot": base64.b64encode(shot).decode()}


async def _has_captcha(page: Page) -> bool:
    return await page.locator("iframe[src*=captcha], .h-captcha, .g-recaptcha, script[src*=captcha]").count() > 0


async def open_filled(thread_id: str, url: str, check_form, fields: list[dict], cv: dict | None, auto_submit: bool, headless: bool = False) -> dict:
    """Visible window with the approved values. Stays open for the user."""
    url = check_url(url)
    if len(_open_windows) >= MAX_WINDOWS:
        raise ApplyError(f"{MAX_WINDOWS} application windows are open already. Finish or close one first.")
    p = await async_playwright().start()
    browser = None
    try:
        browser = await _launch(p, headless)
        context = await browser.new_context(no_viewport=True) if not headless else await browser.new_context()
        page = await context.new_page()
        await _goto(page, url)
        raw = await _collect(page)
        by_key = {f["key"]: f for f in fields}
        for r in raw:  # choices were read before the approval; here only compare the rest
            if r["type"] == "combobox" and r["key"] in by_key:
                r["options"] = by_key[r["key"]]["options"]
        check_form(raw)
        failed = await _fill(page, raw, fields)
        attached = False
        if cv:
            for f in fields:
                if f["category"] == "file" and f.get("profileKey") == "cv":
                    mark = next((r["marks"][0] for r in raw if r["key"] == f["key"]), None)
                    if mark is not None:
                        try:
                            await page.locator(f'[data-jt="{mark}"]').set_input_files({"name": cv["name"], "mimeType": cv["mime"], "buffer": cv["data"]}, timeout=10_000)
                            attached = True
                        except PlaywrightError:
                            failed.append(f["key"])
        labels = {f["key"]: f["label"] for f in fields}
        result = {"status": "opened", "cvAttached": attached, "notFilled": [labels.get(k, k) for k in failed]}

        if auto_submit and get_settings().allow_auto_submit:
            from .fields import left_for_user

            if failed or left_for_user(fields) or await _has_captcha(page):
                result["note"] = "Not submitted automatically: a captcha or an empty required field needs you."
            else:
                await page.locator("form [type=submit], form button:has-text('Submit')").first.click(timeout=5000)
                try:
                    await page.get_by_text(re.compile(r"thank you|application (?:was |has been )?(?:received|submitted)", re.I)).first.wait_for(timeout=15_000)
                    result["status"] = "submitted"
                except PlaywrightError:
                    result["note"] = "Submit was pressed, but the site did not confirm it. Check the window."
    except BaseException:
        if browser:
            await browser.close()
        await p.stop()
        raise

    _open_windows[thread_id] = browser

    async def closed():
        _open_windows.pop(thread_id, None)
        await p.stop()

    browser.on("disconnected", lambda _: asyncio.ensure_future(closed()))
    page.on("close", lambda _: asyncio.ensure_future(browser.close()))
    return result


async def close_all() -> None:
    for browser in list(_open_windows.values()):
        await browser.close()
