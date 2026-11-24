"""What each form field is, and what may go into it. Pure logic, no browser.

Categories:
- auto       filled from the CV (name, email, phone, links, location)
- ask        the user may answer it in the preview
- file       the CV (or a cover letter) upload
- sensitive  never filled by us, whatever anyone sends
- consent    agreements and signatures: only the user ticks them, on the page itself
"""
import hashlib
import json
import re

from ..textutil import line

# checked first, on label and field name
_SENSITIVE = re.compile(
    r"pass ?word|passcode|\bpin\b|one[- ]time|security (?:code|question)|"
    r"social security|\bssn\b|\bsin\b|national (?:id|identity|insurance)|\bcnic\b|\bnic\b|identity (?:card|number)|passport|driver'?s? licen[cs]e|tax (?:id|number)|\bid number\b|"
    r"date of birth|birth ?(?:date|day)|\bdob\b|\bage\b|how old|"
    r"gender|\bsex\b|pronoun|orientation|transgender|lgbt|"
    r"\brac(?:e|ial)\b|ethnic|hispanic|latin[oax]|religio|\bcaste\b|nationalit|citizenship|"
    r"disab|veteran|military|protected class|"
    r"marital|married|pregnan|children|family status|"
    r"medical|health|vaccin|accommodation|adjustments? we can make|"
    r"criminal|convict|felony|background check|"
    r"bank|\biban\b|account number|credit card|card number|\bcvv\b|routing number",
    re.I,
)
_CONSENT = re.compile(
    r"\bconsent\b|i (?:agree|acknowledge|certify|confirm|accept|understand|have read)|privacy (?:policy|notice)|terms (?:of|and)|gdpr|marketing|newsletter|signature|sign here|electronically|talent (?:community|pool)",
    re.I,
)

# (profile key, label pattern, field name pattern)
_AUTO = [
    ("firstName", r"^(?:legal )?(?:first|given)[ _-]?name$", r"^(?:first_?name|given_?name)$"),
    ("lastName", r"^(?:legal )?(?:last|family|sur)[ _-]?name$|^surname$", r"^(?:last_?name|family_?name|surname)$"),
    ("fullName", r"^(?:your )?(?:full|legal|candidate)?[ _-]?name$|^full legal name$", r"^(?:full_?name|name)$"),
    ("email", r"^(?:your )?e-?mail(?: address)?$", r"^e-?mail$"),
    ("phone", r"^(?:mobile|cell)?[ /]*(?:phone|telephone|mobile)(?: number)?$", r"^(?:phone|mobile|tel)$"),
    ("linkedin", r"\blinked ?in\b", r"linked_?in"),
    ("github", r"\bgit ?hub\b", r"git_?hub"),
    ("website", r"^(?:personal )?(?:website|portfolio|web ?site)(?: url| link)?$|^portfolio url$|^website,? (?:blog|portfolio).*$", r"portfolio|website"),
    ("location", r"^(?:current )?(?:location|city)(?: \(city\))?$", r"^(?:location|city)$"),
    ("company", r"^current (?:company|employer|organi[sz]ation)$", r"^org$"),
]
_AUTO_RX = [(k, re.compile(a, re.I), re.compile(b, re.I)) for k, a, b in _AUTO]
_TEXT = {"text", "email", "tel", "url", "textarea"}
FILLABLE = _TEXT | {"select", "combobox", "radio", "checkbox"}
MAX_ANSWER = 4000


def _bare(label: str) -> str:
    return re.sub(r"[*✱:?]|\(optional\)|\(required\)", "", label).strip().lower()


def classify(f: dict) -> tuple[str, str]:
    """(category, profile key or '')"""
    label, key, kind = f.get("label", ""), f.get("key", ""), f.get("type", "")
    if kind == "password" or _SENSITIVE.search(label) or _SENSITIVE.search(re.sub(r"[_\-\[\]]", " ", key)):
        return "sensitive", ""
    # surveys about who you are: any group whose answers are such things
    options = " | ".join(f.get("options") or [])
    if re.search(r"\b(woman|non-binary|prefer not to (?:say|disclose)|decline to self|asian|caucasian)\b", options, re.I):
        return "sensitive", ""
    if kind == "file":
        return "file", "cv" if re.search(r"resume|résumé|\bcv\b", f"{label} {key}", re.I) else ""
    if _CONSENT.search(label) or re.search(r"consent|gdpr", key, re.I) or (kind == "checkbox" and _CONSENT.search(options)):
        return "consent", ""
    if kind in _TEXT:
        bare = _bare(label)
        for profile_key, by_label, by_key in _AUTO_RX:
            if by_label.search(bare) if bare else by_key.search(key):
                return "auto", profile_key
        for profile_key, _, by_key in _AUTO_RX:
            if by_key.search(key) and len(bare) < 30:
                return "auto", profile_key
    return "ask", ""


def plan(raw_fields: list[dict], profile: dict) -> list[dict]:
    """Fields for the preview, with the values we would fill in."""
    out = []
    for raw in raw_fields:
        f = {
            "key": line(raw.get("key"), 200), "label": line(raw.get("label"), 300), "type": line(raw.get("type"), 20),
            "required": bool(raw.get("required")), "options": [line(o, 120) for o in (raw.get("options") or []) if line(o, 120)][:300],
        }
        if not f["key"]:
            continue
        f["category"], profile_key = classify(f)
        if f["type"] not in FILLABLE and f["category"] in {"auto", "ask"}:
            f["category"] = "sensitive"  # a kind of control we don't know: hands off
        f["value"] = line(profile.get(profile_key), 300) if f["category"] == "auto" else ""
        f["filledBy"] = "cv" if f["value"] or (f["category"] == "file" and profile_key == "cv" and profile.get("hasCv")) else ""
        f["profileKey"] = profile_key
        out.append(f)
    return out


def form_hash(fields: list[dict]) -> str:
    """Changes when the form changes. The approval is tied to it."""
    shape = [[f["key"], f["label"], f["type"], f["required"], f["options"]] for f in fields]
    return hashlib.sha256(json.dumps(shape, ensure_ascii=False).encode()).hexdigest()[:32]


class AnswerError(Exception):
    """Safe to show."""


def apply_answers(fields: list[dict], answers: dict) -> list[dict]:
    """The user's approved values on top of the plan. Refuses anything that may not be filled."""
    by_key = {f["key"]: f for f in fields}
    out = {k: dict(f) for k, f in by_key.items()}
    for key, value in (answers or {}).items():
        f = by_key.get(key)
        if not f:
            raise AnswerError("The form has changed. Prepare it again.")
        if f["category"] not in {"auto", "ask"}:
            if value in ("", [], None):
                continue
            raise AnswerError(f"\"{f['label'][:60]}\" can only be filled in by you, on the page itself.")
        if f["type"] == "checkbox":
            chosen = value if isinstance(value, list) else [value] if value else []
            if any(c not in f["options"] for c in chosen):
                raise AnswerError(f"Choose one of the listed answers for \"{f['label'][:60]}\".")
            out[key]["value"] = list(chosen)
        else:
            text = str(value if value is not None else "").strip()
            if len(text) > MAX_ANSWER:
                raise AnswerError(f"The answer for \"{f['label'][:60]}\" is too long.")
            if text and f["type"] in {"select", "radio", "combobox"} and f["options"] and text not in f["options"]:
                raise AnswerError(f"Choose one of the listed answers for \"{f['label'][:60]}\".")
            out[key]["value"] = text
        if out[key]["value"] != f["value"]:
            out[key]["filledBy"] = "user" if out[key]["value"] else ""
    return list(out.values())


def left_for_user(fields: list[dict]) -> list[str]:
    """Labels of required fields that stay empty."""
    return [f["label"] or f["key"] for f in fields if f["required"] and not f["value"] and not (f["category"] == "file" and f["filledBy"])]
