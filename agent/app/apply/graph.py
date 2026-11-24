"""The approval flow as a LangGraph:

    prepare -> approval (interrupt: waits for a person) -> open_page -> end
                                      \\-> end (rejected)

open_page can be reached only through the interrupt, with an approval for exactly this form.
State lives in memory only: names, emails and answers are never written to disk here.
"""
import time
from typing import Any, TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from . import browser
from .browser import ApplyError
from .fields import AnswerError, apply_answers, form_hash, left_for_user, plan

WAIT_HOURS = 24
_started: dict[str, float] = {}  # thread -> time, for threads that wait
_cv: dict[str, dict] = {}  # CV bytes for one resume, kept out of the checkpoints


class State(TypedDict, total=False):
    url: str
    profile: dict
    fields: list[dict]
    formHash: str
    screenshot: str
    decision: dict[str, Any]
    result: dict[str, Any]


def _hash(fields: list[dict]) -> str:
    return form_hash(fields)


async def prepare(state: State) -> State:
    out = await browser.read_form(state["url"], lambda raw: plan(raw, state["profile"]))
    return {"fields": out["fields"], "formHash": _hash(out["fields"]), "screenshot": out["screenshot"]}


def approval(state: State) -> State:
    # stops here until a person decides; nothing before this point was sent anywhere
    decision = interrupt({"fields": state["fields"], "formHash": state["formHash"], "screenshot": state["screenshot"]})
    return {"decision": decision}


def route(state: State, ) -> str:
    return "open_page" if state["decision"].get("approved") is True else END


async def open_page(state: State, config) -> State:
    decision = state["decision"]
    if decision.get("formHash") != state["formHash"]:
        raise ApplyError("The approval does not belong to this form. Prepare it again.")
    fields = apply_answers(state["fields"], decision.get("answers") or {})
    thread = config["configurable"]["thread_id"]

    def check_form(raw: list[dict]) -> None:
        if _hash(plan(raw, {})) != state["formHash"]:
            raise ApplyError("The form changed since you approved it. Prepare it again.")

    result = await browser.open_filled(thread, state["url"], check_form, fields, _cv.get(thread), decision.get("autoSubmit") is True)
    return {"result": {**result, "leftForYou": left_for_user(fields)}}


_saver = InMemorySaver()
_builder = StateGraph(State)
_builder.add_node("prepare", prepare)
_builder.add_node("approval", approval)
_builder.add_node("open_page", open_page)
_builder.add_edge(START, "prepare")
_builder.add_edge("prepare", "approval")
_builder.add_conditional_edges("approval", route, ["open_page", END])
_builder.add_edge("open_page", END)
graph = _builder.compile(checkpointer=_saver)


def _config(thread_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id}}


def forget(thread_id: str) -> None:
    _saver.delete_thread(thread_id)
    _started.pop(thread_id, None)
    _cv.pop(thread_id, None)


def _clean_old() -> None:
    for thread, since in list(_started.items()):
        if time.time() - since > WAIT_HOURS * 3600:
            forget(thread)


async def start(thread_id: str, url: str, profile: dict) -> dict:
    """Run until the interrupt. Returns what the person has to approve."""
    _clean_old()
    browser.check_url(url)
    forget(thread_id)
    try:
        out = await graph.ainvoke({"url": url, "profile": profile}, _config(thread_id))
    except BaseException:
        forget(thread_id)
        raise
    waiting = out["__interrupt__"][0].value
    _started[thread_id] = time.time()
    return {"status": "awaiting_approval", **waiting}


async def resume(thread_id: str, decision: dict, cv: dict | None = None) -> dict:
    snapshot = await graph.aget_state(_config(thread_id))
    if snapshot.next != ("approval",):
        raise ApplyError("The agent was restarted or this form is no longer waiting. Prepare it again.")
    if decision.get("approved") is True:
        # checked before the graph continues, so a wrong answer leaves the form waiting
        if decision.get("formHash") != snapshot.values["formHash"]:
            raise ApplyError("The approval does not belong to this form. Prepare it again.")
        apply_answers(snapshot.values["fields"], decision.get("answers") or {})
    _cv[thread_id] = cv
    try:
        out = await graph.ainvoke(Command(resume=decision), _config(thread_id))
    finally:
        forget(thread_id)  # one approval works once
    return out.get("result") or {"status": "rejected"}


__all__ = ["AnswerError", "ApplyError", "forget", "resume", "start"]
