"""Bounded Tutor -> independent Verifier -> deterministic Host approval."""
from __future__ import annotations

import asyncio
import copy
import json
import re
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

from jsonschema.exceptions import ValidationError
from mcp import Client, StdioServerParameters
from mcp.types import TextContent

from contracts.models import Advice, AdviceProposal, AdviceVerdict, AttemptEvidence, AttemptTiming, CoachingMethod, GenerationMetadata, InstrumentId, EventTiming, PracticeDrill, PracticeFeedback, ValidationIssue, ValidationResult
from contracts.validation import validate_contract
from server.coaching import measured_groups, options, practice_scope
from server.mcp.prompts import TUTOR_VERSION, VERIFIER_VERSION
from server.planner.service import PlannerError, TransportFunc, call_model, parse_candidate_response, resolve_generation_metadata
from server.practice_store import PracticeStore, StoredAttempt
from server.records import write_record

ROOT = Path(__file__).resolve().parents[1]
TUTOR_CLOSING_ECHO = re.compile(r'(?:early|late|on_time|missed)?"?[}\]]+')


class AdviceError(Exception):
    def __init__(self, code: str, validation: ValidationResult | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.validation = validation


@dataclass
class AdviceOutcome:
    advice: Advice | None = None
    feedback: PracticeFeedback | None = None


COACHING_TIPS: dict[CoachingMethod, str] = {
    "isolate_then_add": "先單獨打標出的鼓件，跟著節拍器把這幾個拍點打穩，再加回其他鼓件。",
    "count_subdivisions": "先用嘴數拍內的細分，再邊數邊打標出的鼓點，熟悉每一下落在拍內的位置。",
    "play_with_click": "跟著節拍器循環練習標出的片段，專注把每一下放在譜面指定的位置。",
    "repeat_and_check": "照原譜再打一輪，打完比較標出的拍點，確認這些位置是否更穩定。",
}


def present_feedback(feedback: PracticeFeedback | None) -> PracticeFeedback | None:
    if feedback is None:
        return None
    # Stored feedback predates the separation of observations and coaching.
    if feedback.get("rulesVersion"):
        return feedback
    method = feedback.get("method")
    if method is None:
        fallback: CoachingMethod = (
            "isolate_then_add" if any(citation["timing"] == "missed" for citation in feedback["citations"])
            else "play_with_click"
        )
        return {"tip": COACHING_TIPS[fallback], "citations": feedback["citations"]}
    return {"tip": COACHING_TIPS[method], "method": method, "citations": feedback["citations"]}


def compare_performance(attempt: StoredAttempt) -> dict[str, object]:
    performance = attempt.request["performance"]
    actual: list[float | None] = [None] * attempt.result["expectedCount"]
    for match in attempt.result["matches"]:
        actual[match["patternEventIndex"]] = round(performance[match["performanceEventIndex"]]["timeMs"], 1)
    extras = [performance[index] for index in attempt.result["extraPerformanceEventIndices"][:24]]
    return {"actualMsByTarget": actual,
            "extraHits": [[event["instrumentId"], round(event["timeMs"], 1)] for event in extras]}


def issue(path: str, message: str) -> ValidationIssue:
    return {"code": "SCHEMA_INVALID", "path": path, "message": message}


def parse_tutor_proposal(raw: str, generation: GenerationMetadata) -> object:
    try:
        return parse_candidate_response(raw, generation)
    except PlannerError:
        # Some completions echo the final timing label and closing delimiters after a full object.
        # Only recover that suffix shape. The recovered object still goes through all proposal checks.
        try:
            decoded, end = json.JSONDecoder().raw_decode(raw.lstrip())
        except ValueError:
            decoded, end = None, 0
        suffix = raw.lstrip()[end:]
        if (isinstance(decoded, dict) and suffix.startswith(("\n", "\r\n")) and len(suffix) <= 512 and suffix.strip()
                and all(TUTOR_CLOSING_ECHO.fullmatch(line.strip()) for line in suffix.strip().splitlines())):
            return decoded
        raise


def model_timing(timing: AttemptTiming) -> dict[str, object]:
    """Keep explicit indices in the model input while fitting the largest supported chart."""
    bars = [{"early": 0, "on_time": 0, "late": 0, "missed": 0} for _ in range(4)]
    for event in timing["events"]:
        bars[int(event["beat"] // 4)][event["timing"]] += 1
    return {"onTimeWindowMs": timing["onTimeWindowMs"],
            "bars": bars,
            "columns": ["eventIndex", "beat", "instrumentId", "offsetMs", "timing"],
            "events": [[index, event["beat"], event["instrumentId"], event["offsetMs"], event["timing"]]
                       for index, event in enumerate(timing["events"])]}


def drill_contains(drill: PracticeDrill, beat: float, instrument: InstrumentId) -> bool:
    return (drill["startBeat"] <= beat < drill["startBeat"] + drill["beatCount"]
            and drill["instrumentId"] in (None, instrument))


def focused_repeat(evidence: AttemptEvidence, timing: AttemptTiming) -> AdviceProposal | None:
    missed: dict[tuple[int, InstrumentId], list[int]] = {}
    for index, event in enumerate(timing["events"]):
        if event["timing"] == "missed":
            key = (int(event["beat"] // 4) * 4, event["instrumentId"])
            missed.setdefault(key, []).append(index)
    if not missed:
        return None
    (start, drum), indices = max(missed.items(), key=lambda entry: len(entry[1]))
    if len(indices) < 2:
        return None
    return {
        "action": "repeat", "targetBpm": evidence["bpm"],
        "evidence": [{"metric": "missCount", "value": evidence["missCount"]}],
        "drill": {"startBeat": start, "beatCount": 4, "instrumentId": drum,
                  "citations": [{"eventIndex": index, "timing": "missed"} for index in indices[:8]]},
    }


def clear_missed_section(focus: AdviceProposal, timing: AttemptTiming) -> bool:
    drill = focus["drill"]
    if drill is None or len(drill["citations"]) < 3:
        return False
    section = [event for event in timing["events"] if drill_contains(drill, event["beat"], event["instrumentId"])]
    if not section or any(event["timing"] != "missed" for event in section):
        return False
    other_misses: dict[tuple[int, InstrumentId], int] = {}
    for event in timing["events"]:
        if event["timing"] == "missed" and not drill_contains(drill, event["beat"], event["instrumentId"]):
            group = (int(event["beat"] // 4), event["instrumentId"])
            other_misses[group] = other_misses.get(group, 0) + 1
    return len(section) > max(other_misses.values(), default=0)


def citation_lookup(proposal: object, timing: AttemptTiming) -> list[dict[str, object]]:
    try:
        validate_contract("AdviceProposal", proposal)
    except ValidationError:
        return []
    drill = cast(AdviceProposal, proposal).get("drill")
    if drill is None:
        return []
    events = timing["events"]
    rows: list[dict[str, object]] = []
    for citation in drill["citations"]:
        index = citation["eventIndex"]
        if index >= len(events):
            rows.append({"eventIndex": index, "exists": False})
            continue
        event = events[index]
        rows.append({"eventIndex": index, **event,
                     "insideDrill": drill_contains(drill, event["beat"], event["instrumentId"])})
    return rows


def check_proposal(value: object, evidence: AttemptEvidence, timing: AttemptTiming | None = None) -> ValidationResult:
    """The model's approval never substitutes for these checks."""
    try:
        validate_contract("AdviceProposal", value)
    except ValidationError as exc:
        path = "".join("/" + str(part).replace("~", "~0").replace("/", "~1") for part in exc.absolute_path)
        return {"passed": False, "errors": [issue(path, "建議格式不符合契約。")]}
    proposal = cast(AdviceProposal, value)
    errors: list[ValidationIssue] = []
    seen: set[str] = set()
    for index, citation in enumerate(proposal["evidence"]):
        metric = citation["metric"]
        if metric in seen:
            errors.append(issue(f"/evidence/{index}/metric", "引用指標不可重複。"))
        seen.add(metric)
        if evidence[metric] is None or citation["value"] != evidence[metric]:
            errors.append(issue(f"/evidence/{index}/value", "引用值與同次嘗試證據不符。"))
    bpm = evidence["bpm"]
    if proposal["action"] == "repeat":
        if proposal["targetBpm"] != bpm:
            errors.append(issue("/targetBpm", "重複練習須維持原 BPM。"))
    else:
        if bpm <= 40:
            errors.append(issue("/action", "40 BPM 的練習不可再降速。"))
        if proposal["targetBpm"] != max(40, bpm - 10):
            errors.append(issue("/targetBpm", "降速須符合原 BPM 減十及最低 40 BPM。"))
        if not any(item["metric"] in ("earlyCount", "lateCount", "missCount") and item["value"] > 0
                   for item in proposal["evidence"]):
            errors.append(issue("/evidence", "降速須引用正值的早拍、晚拍或漏打次數。"))
    drill = proposal.get("drill")
    if drill is None and timing is not None:
        errors.append(issue("/drill", "建議須選擇練習範圍，並引用 MCP 的逐拍結果。"))
    if drill is not None:
        start = drill["startBeat"]
        end = start + drill["beatCount"]
        if end > 16:
            errors.append(issue("/drill/beatCount", "練習範圍超出原譜。"))
        cited: set[int] = set()
        events = timing["events"] if timing is not None else []
        for position, event_citation in enumerate(drill["citations"]):
            index = event_citation["eventIndex"]
            path = f"/drill/citations/{position}"
            if index >= len(events) or index in cited:
                errors.append(issue(path + "/eventIndex", "逐拍引用不存在或重複。"))
                continue
            cited.add(index)
            event = events[index]
            if not drill_contains(drill, event["beat"], event["instrumentId"]):
                errors.append(issue(path + "/eventIndex",
                                    f'事件 #{index} 位於 beat {event["beat"]:g}、{event["instrumentId"]}，超出所選範圍。'))
            if event["timing"] != event_citation["timing"]:
                errors.append(issue(path + "/timing", f'事件 #{index} 的 MCP 實測狀態為 {event["timing"]}。'))
    return {"passed": False, "errors": errors} if errors else {"passed": True, "errors": []}


def render_advice(proposal: AdviceProposal, attempt: StoredAttempt) -> Advice:
    labels = {"hitCount": "命中", "missCount": "漏打", "extraCount": "多打",
              "lateCount": "晚拍", "earlyCount": "早拍", "meanAbsoluteOffsetMs": "平均絕對偏差"}
    descriptions = [f'{labels[item["metric"]]} {item["value"]:g} '
                    + ("ms" if item["metric"] == "meanAbsoluteOffsetMs" else "次")
                    for item in proposal["evidence"]]
    action = "維持" if proposal["action"] == "repeat" else "降至"
    pattern = copy.deepcopy(attempt.request["pattern"])
    pattern["bpm"] = proposal["targetBpm"]
    message = "、".join(descriptions) + f'；{action} {proposal["targetBpm"]} BPM 再練一次。'
    drill = proposal.get("drill")
    if drill is not None:
        start, length = drill["startBeat"], drill["beatCount"]
        instrument = {"kick": "大鼓", "snare": "小鼓", "hihat": "踩鈸"}.get(drill["instrumentId"] or "", "全鼓組")
        segment = [event for event in pattern["events"] if drill_contains(drill, event["beat"], event["instrumentId"])]
        pattern["events"] = [{**event, "beat": base + event["beat"] - start}
                             for base in range(0, 16, length) for event in segment]
        message = (f'{action} {pattern["bpm"]} BPM，循環原譜第 {start // 4 + 1} 小節第 {start % 4 + 1} 拍起'
                   f'的 {length} 拍（{instrument}）。跟著節拍器練習，再查看引用拍點的時間偏差。')
    advice: Advice = {"action": proposal["action"], "targetBpm": proposal["targetBpm"],
                      "evidence": proposal["evidence"], "message": message, "nextPattern": pattern}
    if drill is not None:
        advice["drill"] = drill
    validate_contract("Advice", advice)
    return advice


def model_option(choice: PracticeFeedback, timing: AttemptTiming) -> dict[str, object]:
    start, length, drum = practice_scope(choice, timing)
    return {**choice, "drill": {"startBeat": start, "beatCount": length, "instrumentId": drum, "citations": choice["citations"]}}


def coaching_exercise(attempt: StoredAttempt, feedback: PracticeFeedback) -> Advice | None:
    if not attempt.result["performedCount"]:
        return None
    start, length, drum = practice_scope(feedback, attempt.timing())
    advice = render_advice({
        "action": "repeat", "targetBpm": attempt.request["pattern"]["bpm"],
        "evidence": [{"metric": "hitCount", "value": attempt.result["hitCount"]}],
        "drill": {"startBeat": start, "beatCount": length, "instrumentId": drum, "citations": feedback["citations"]},
    }, attempt)
    advice["source"] = "score_focused"
    return advice


def score_focus(attempt: StoredAttempt) -> Advice | None:
    """Pick one repeated issue and put its representative beat first in the citations."""
    if not attempt.result["performedCount"]:
        return None
    events = attempt.timing()["events"]
    offsets = {hit["patternEventIndex"]: abs(hit["offsetMs"]) for hit in attempt.result["matches"]}
    groups: dict[tuple[int, InstrumentId, str], list[int]] = {}
    for index, event in enumerate(events):
        if event["timing"] != "on_time":
            key = (int(event["beat"] // 4) * 4, event["instrumentId"], event["timing"])
            groups.setdefault(key, []).append(index)
    if not groups:
        return None

    def rank(indices: list[int]) -> tuple[int, bool, float, int]:
        return (len(indices), events[indices[0]]["timing"] == "missed",
                max(offsets.get(index, 0) for index in indices), -indices[0])

    (start, drum, timing), indices = max(groups.items(), key=lambda item: rank(item[1]))
    indices.sort(key=lambda index: -offsets.get(index, 0))
    metric: Literal["missCount", "earlyCount", "lateCount"] = "missCount" if timing == "missed" else "earlyCount" if timing == "early" else "lateCount"
    advice = render_advice({
        "action": "repeat", "targetBpm": attempt.request["pattern"]["bpm"],
        "evidence": [{"metric": metric, "value": attempt.evidence()[metric]}],
        "drill": {"startBeat": start, "beatCount": 4, "instrumentId": drum,
                  "citations": [{"eventIndex": index, "timing": events[index]["timing"]} for index in indices[:4]]},
    }, attempt)
    advice["source"] = "score_focused"
    return advice


class AdviceService:
    def __init__(self, store: PracticeStore, records_dir: Path, *, transport: TransportFunc | None = None,
                 deadline: float = 180, mcp_timeout: float = 10, model_timeout: float = 90) -> None:
        self.tutor_version = TUTOR_VERSION
        self.store = store
        self.records_dir = records_dir
        self.transport = transport
        self.deadline = deadline
        self.mcp_timeout = mcp_timeout
        self.model_timeout = model_timeout
        self.pending: dict[str, asyncio.Task[AdviceOutcome]] = {}
        self.model_tasks: set[asyncio.Task[str]] = set()

    async def get(self, attempt: StoredAttempt, request_id: str) -> AdviceOutcome:
        if attempt.advice is not None or attempt.feedback is not None:
            return AdviceOutcome(attempt.advice, present_feedback(attempt.feedback))
        task = self.pending.get(attempt.attempt_id)
        if task is None:
            task = asyncio.create_task(self._run(attempt.attempt_id, request_id))
            self.pending[attempt.attempt_id] = task

            def finished(completed: asyncio.Task[AdviceOutcome]) -> None:
                self.pending.pop(attempt.attempt_id, None)
                if not completed.cancelled():
                    completed.exception()  # Also retrieve errors when every HTTP waiter disconnected.

            task.add_done_callback(finished)
        return await asyncio.shield(task)

    async def close(self) -> None:
        for task in self.pending.values():
            task.cancel()
        for model_task in self.model_tasks:
            model_task.cancel()
        await asyncio.gather(*self.pending.values(), *self.model_tasks, return_exceptions=True)

    async def _model(self, prompt: str, payload: dict[str, object], version: str,
                     directory: Path, name: str, expires: float) -> object:
        generation = resolve_generation_metadata(prompt_version_override=version)
        user = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        write_record(directory, name + "-input", {"generation": generation, "systemPrompt": prompt, "input": payload})

        async def fetch() -> str:
            started = time.monotonic()
            try:
                # Preserve the configured provider timeout while respecting the whole task deadline.
                raw = await call_model(prompt, user, generation, transport=self.transport,
                                       timeout=min(self.model_timeout, max(0.001, expires - time.monotonic())))
            except PlannerError as exc:
                write_record(directory, name + "-raw", {"generation": generation, "rawResponse": exc.raw_response,
                                                        "errorCode": exc.code, "elapsedMs": (time.monotonic() - started) * 1000})
                raise
            write_record(directory, name + "-raw", {"generation": generation, "modelText": raw,
                                                    "elapsedMs": (time.monotonic() - started) * 1000})
            return raw

        task = asyncio.create_task(fetch())
        self.model_tasks.add(task)

        def finished(completed: asyncio.Task[str]) -> None:
            self.model_tasks.discard(completed)
            if not completed.cancelled():
                completed.exception()

        task.add_done_callback(finished)
        try:
            raw = await asyncio.shield(task)
        except asyncio.CancelledError:
            def late(completed: asyncio.Task[str]) -> None:
                try:
                    completed.result()
                    write_record(directory, name + "-late", {"status": "late_not_delivered"})
                except BaseException:
                    try:
                        write_record(directory, name + "-late", {"status": "late_error_not_delivered"})
                    except OSError:
                        pass
            task.add_done_callback(late)
            raise
        parser = parse_tutor_proposal if version.startswith("practice-tutor-") else parse_candidate_response
        parsed = parser(raw, generation)
        write_record(directory, name + "-parsed", parsed)
        return parsed

    async def _attempt_data(
        self, client: Client, attempt: StoredAttempt, directory: Path, name: str,
    ) -> tuple[AttemptEvidence, AttemptTiming]:
        tool = "get_attempt_evidence_and_timing"
        arguments = {"attemptId": attempt.attempt_id}
        write_record(directory, name + "-input", {"tool": tool, "arguments": arguments})
        started = time.monotonic()
        result = await client.call_tool(tool, arguments)
        elapsed_ms = (time.monotonic() - started) * 1000
        write_record(directory, name + "-result", {**result.model_dump(mode="json", by_alias=True),
                                                   "elapsedMs": elapsed_ms})
        content = result.structured_content
        if result.is_error or not isinstance(content, dict) or set(content) != {"evidence", "timing"}:
            raise AdviceError("INTERNAL_ERROR")
        evidence, timing = content["evidence"], content["timing"]
        validate_contract("AttemptEvidence", evidence)
        validate_contract("AttemptTiming", timing)
        if evidence != attempt.evidence() or timing != attempt.timing():
            write_record(directory, name + "-diagnostic", {"error": "MCP data differs from saved attempt"})
            raise AdviceError("INTERNAL_ERROR")
        return cast(AttemptEvidence, evidence), cast(AttemptTiming, timing)

    async def _rounds(self, client: Client, attempt: StoredAttempt, directory: Path, expires: float,
                      outcome: AdviceOutcome) -> Advice | None:
        prompts: list[str] = []
        for name in ("practice_tutor", "practice_verifier"):
            started = time.monotonic()
            result = await client.get_prompt(name)
            elapsed_ms = (time.monotonic() - started) * 1000
            write_record(directory, name + "-prompt", {**result.model_dump(mode="json", by_alias=True),
                                                      "elapsedMs": elapsed_ms})
            if not result.messages or any(not isinstance(message.content, TextContent) for message in result.messages):
                raise AdviceError("INTERNAL_ERROR")
            prompts.append("\n".join(cast(TextContent, message.content).text for message in result.messages))
        diagnostics: list[ValidationIssue] = []
        verifier_diagnostics: list[str] = []
        previous: object = None
        fallback_evidence: AttemptEvidence | None = None
        comparison = compare_performance(attempt)
        for round_number in (1, 2):
            prefix = f"round-{round_number}"
            tutor_evidence, tutor_timing = await self._attempt_data(client, attempt, directory, prefix + "-tutor-tool")
            payload: dict[str, object] = {"attemptId": attempt.attempt_id, "evidence": tutor_evidence,
                                         "timing": model_timing(tutor_timing), "comparison": comparison}
            choices = options(attempt, tutor_timing)
            payload["coachingOptions"] = [model_option(choice, tutor_timing) for choice in choices]
            payload["measuredGroups"] = measured_groups(attempt, tutor_timing)
            focus = focused_repeat(tutor_evidence, tutor_timing)
            if self.tutor_version != TUTOR_VERSION and focus and (diagnostics or clear_missed_section(focus, tutor_timing)):
                payload["measuredFocusedOption"] = focus
            if diagnostics:
                payload.update(previousProposal=previous, repairDiagnostics=diagnostics,
                               verifierDiagnostics=verifier_diagnostics)
            proposal: object = None
            try:
                proposal = await self._model(prompts[0], payload, self.tutor_version, directory, prefix + "-tutor", expires)
            except PlannerError as exc:
                if exc.code != "LLM_OUTPUT_INVALID":
                    raise
                diagnostics = [issue("", "Tutor 回覆無法讀成一個完整的 JSON 建議。")]
                verifier_diagnostics = []
                previous = None
                write_record(directory, prefix + "-host-validation", {"passed": False, "errors": diagnostics})
                continue
            review = isinstance(proposal, dict) and set(proposal) == {"feedback", "exercise"}
            selected: PracticeFeedback | None = None
            offered = None
            if isinstance(proposal, dict) and review:
                offered = proposal.get("feedback")
                proposal = proposal.get("exercise")
            verifier_evidence, verifier_timing = await self._attempt_data(client, attempt, directory, prefix + "-verifier-tool")
            verified_choices = options(attempt, verifier_timing)
            for choice in verified_choices:
                if offered == {"method": choice["method"], "citations": choice["citations"]}:
                    selected = choice
                    break
            validation: ValidationResult = ({"passed": True, "errors": []} if review and proposal is None else
                                            check_proposal(proposal, verifier_evidence, verifier_timing))
            if self.tutor_version == TUTOR_VERSION and not review:
                validation["errors"].append(issue("/feedback", "本版 Tutor 須回傳 feedback 與 exercise。"))
            if review and selected is None:
                validation["errors"].append(issue("/feedback", "請從 coachingOptions 選擇有證據支持的方法並照錄引用。"))
            if selected and proposal is not None and validation["passed"]:
                drill = cast(AdviceProposal, proposal).get("drill")
                if (not drill or (drill["startBeat"], drill["beatCount"], drill["instrumentId"]) != practice_scope(selected, verifier_timing)
                        or drill["citations"] != selected["citations"] or not attempt.result["performedCount"]):
                    validation["errors"].append(issue("/drill", "練習範圍、鼓件與引用須符合選取的教學選項。"))
            if isinstance(proposal, dict) and proposal.get("action") == "slow_down":
                region = cast(AdviceProposal, proposal).get("drill") if validation["passed"] else None
                events = [e for e in verifier_timing["events"] if region and drill_contains(region, e["beat"], e["instrumentId"])]
                bars = [[e["timing"] for e in events if int(e["beat"] // 4) == bar] for bar in range(4)]
                directions: tuple[EventTiming, ...] = ("early", "late", "missed")
                sustained = any(sum(column.count(kind) >= max(2, len(column) / 3) for column in bars) >= 2
                                for kind in directions)
                if not sustained or not any(e["timing"] != "missed" for e in events):
                    validation["errors"].append(issue("/targetBpm", "降速需要多小節的持續偏差或漏打。"))
            if validation["errors"]:
                validation = {"passed": False, "errors": validation["errors"]}
            focus = focused_repeat(verifier_evidence, verifier_timing)
            focused_issue = None
            if not review and validation["passed"] and focus and clear_missed_section(focus, verifier_timing):
                expected = focus["drill"]
                actual = cast(AdviceProposal, proposal).get("drill")
                if (actual is None or actual["startBeat"] != expected["startBeat"] or
                        actual["beatCount"] != 4 or actual["instrumentId"] != expected["instrumentId"]):
                    focused_issue = issue("/drill", "整個鼓件小節完全漏打。請以 measuredFocusedOption 指定的鼓件與四拍範圍練習。")
            # The raw proposal is already archived. Bound what we echo into later model calls.
            proposal_for_review = None
            try:
                if len(json.dumps(proposal, allow_nan=False)) <= 2500:
                    proposal_for_review = proposal
            except ValueError:
                pass
            approved = False
            feedback_approved = False
            verifier_diagnostics = []
            try:
                verdict = await self._model(prompts[1], {"attemptId": attempt.attempt_id, "proposal": proposal_for_review,
                                                       "evidence": verifier_evidence, "timing": model_timing(verifier_timing),
                                                       "feedback": selected, "coachingOptions": [model_option(c, verifier_timing) for c in verified_choices],
                                                       "measuredGroups": measured_groups(attempt, verifier_timing),
                                                       "citationLookup": citation_lookup(proposal_for_review, verifier_timing),
                                                       **({"measuredFocusedOption": focus} if self.tutor_version != TUTOR_VERSION else {}), "hostChecks": validation},
                                            VERIFIER_VERSION,
                                            directory, prefix + "-verifier", expires)
                validate_contract("AdviceVerdict", verdict)
                approved = cast(AdviceVerdict, verdict)["approved"]
                feedback_approved = cast(AdviceVerdict, verdict).get("feedbackApproved", False)
                if review and selected and feedback_approved:
                    outcome.feedback = selected
                    write_record(directory, prefix + "-feedback", selected)
                if review and not feedback_approved:
                    approved = False
                verifier_diagnostics = list(dict.fromkeys(
                    message[:300] for message in cast(AdviceVerdict, verdict)["diagnostics"]
                ))[:5]
                if (not approved or focused_issue) and validation["passed"]:
                    fallback_evidence = verifier_evidence
            except ValidationError:
                pass
            except PlannerError as exc:
                if exc.code != "LLM_OUTPUT_INVALID":
                    raise
            diagnostics = list(validation["errors"])
            if focused_issue:
                diagnostics.append(focused_issue)
            if not approved:
                diagnostics.append(issue("", "獨立審核未通過或回應格式無效。"))
            write_record(directory, prefix + "-host-validation", {"passed": not diagnostics, "errors": diagnostics})
            write_record(directory, prefix + "-decision", {
                "hostChecks": validation, "verifierApproved": approved, "verifierDiagnostics": verifier_diagnostics,
                "scopeIssue": focused_issue, "feedbackApproved": selected is not None and feedback_approved,
            })
            if not diagnostics:
                if not review:
                    outcome.feedback = None
                return render_advice(cast(AdviceProposal, proposal), attempt) if proposal is not None else None
            previous = proposal_for_review
        if outcome.feedback is not None:
            return None
        if fallback_evidence is not None:
            scored_drill = score_focus(attempt)
            if scored_drill is not None:
                return scored_drill
            bpm = fallback_evidence["bpm"]
            fallback = render_advice({
                "action": "repeat", "targetBpm": bpm,
                "evidence": [{"metric": "hitCount", "value": fallback_evidence["hitCount"]},
                             {"metric": "missCount", "value": fallback_evidence["missCount"]}],
            }, attempt)
            fallback["source"] = "score_fallback"
            fallback["message"] = f"AI 建議未獲核准。你可以先用原譜以 {bpm} BPM 再練一次。"
            validate_contract("Advice", fallback)
            return fallback
        raise AdviceError("VALIDATION_FAILED", {"passed": False, "errors": diagnostics})

    async def _run(self, attempt_id: str, request_id: str) -> AdviceOutcome:
        directory = self.records_dir / attempt_id / "advice" / request_id
        started = time.monotonic()
        try:
            write_record(directory, "request", {"attemptId": attempt_id, "requestId": request_id,
                         "contractVersion": 2, "evidenceType": "injected-model" if self.transport else "live-model"})
            attempt = await asyncio.to_thread(self.store.get, attempt_id)
            if attempt.advice is not None or attempt.feedback is not None:
                return AdviceOutcome(attempt.advice, present_feedback(attempt.feedback))
            outcome = AdviceOutcome()
            parameters = StdioServerParameters(command=sys.executable,
                args=["-m", "server.mcp", "--database", str(self.store.path)], cwd=ROOT)
            try:
                async with asyncio.timeout(self.deadline):
                    problem: Exception | None = None
                    connecting = time.monotonic()
                    async with Client(parameters, read_timeout_seconds=self.mcp_timeout) as client:
                        try:
                            write_record(directory, "mcp-session", {"startupMs": (time.monotonic() - connecting) * 1000})
                            outcome.advice = await self._rounds(client, attempt, directory, started + self.deadline, outcome)
                        except Exception as exc:
                            # Exit the SDK's TaskGroup before propagating domain/provider errors.
                            problem = exc
                    if problem is not None:
                        raise problem
            except (TimeoutError, PlannerError, AdviceError) as exc:
                if outcome.feedback is None:
                    raise
                write_record(directory, "exercise-unavailable", {"error": type(exc).__name__})
            advice = outcome.advice
            source = advice.get("source") if advice else None
            if advice is not None:
                write_record(directory, "fallback-advice" if source else "verified-advice", advice)
            if outcome.feedback is not None:
                saved = await asyncio.to_thread(self.store.save_review, attempt_id, outcome.feedback, advice if not source else None)
                outcome = AdviceOutcome(saved.advice, present_feedback(saved.feedback))
            elif advice is not None and not source:
                outcome.advice = await asyncio.to_thread(self.store.save_advice, attempt_id, advice)
            write_record(directory, "outcome", {"status": 200, "source": source,
                                               "elapsedMs": (time.monotonic() - started) * 1000})
            return outcome
        except asyncio.CancelledError:
            write_record(directory, "cancelled", {"status": "processing_cancelled"})
            raise
        except Exception as exc:
            code = exc.code if isinstance(exc, (PlannerError, AdviceError)) else "LLM_TIMEOUT" if isinstance(exc, TimeoutError) else "INTERNAL_ERROR"
            validation = exc.validation if isinstance(exc, AdviceError) else None
            try:
                write_record(directory, "failure", {"errorCode": code, "validation": validation,
                             "exceptionType": type(exc).__name__, "diagnostic": str(exc)[:2000],
                             "elapsedMs": (time.monotonic() - started) * 1000})
            except OSError:
                code = "INTERNAL_ERROR"
            raise AdviceError(code, validation) from exc
