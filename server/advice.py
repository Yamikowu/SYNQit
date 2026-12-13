"""Bounded Tutor -> independent Verifier -> deterministic Host approval."""
from __future__ import annotations

import asyncio
import copy
import json
import sys
import time
from pathlib import Path
from typing import cast

from jsonschema.exceptions import ValidationError
from mcp import Client, StdioServerParameters
from mcp.types import TextContent

from contracts.models import Advice, AdviceProposal, AdviceVerdict, AttemptEvidence, ValidationIssue, ValidationResult
from contracts.validation import validate_contract
from server.mcp.prompts import TUTOR_VERSION, VERIFIER_VERSION
from server.planner.service import PlannerError, TransportFunc, call_model, parse_candidate_response, resolve_generation_metadata
from server.practice_store import PracticeStore, StoredAttempt
from server.records import write_record

ROOT = Path(__file__).resolve().parents[1]


class AdviceError(Exception):
    def __init__(self, code: str, validation: ValidationResult | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.validation = validation


def issue(path: str, message: str) -> ValidationIssue:
    return {"code": "SCHEMA_INVALID", "path": path, "message": message}


def check_proposal(value: object, evidence: AttemptEvidence) -> ValidationResult:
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
        if not any(item["metric"] in ("lateCount", "missCount") and item["value"] > 0
                   for item in proposal["evidence"]):
            errors.append(issue("/evidence", "降速須引用正值的晚拍或漏打次數。"))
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
    advice: Advice = {**proposal, "message": "、".join(descriptions) + f'；{action} {proposal["targetBpm"]} BPM 再練一次。',
                      "nextPattern": pattern}
    validate_contract("Advice", advice)
    return advice


class AdviceService:
    def __init__(self, store: PracticeStore, records_dir: Path, *, transport: TransportFunc | None = None,
                 deadline: float = 180, mcp_timeout: float = 10, model_timeout: float = 90) -> None:
        self.store = store
        self.records_dir = records_dir
        self.transport = transport
        self.deadline = deadline
        self.mcp_timeout = mcp_timeout
        self.model_timeout = model_timeout
        self.pending: dict[str, asyncio.Task[Advice]] = {}
        self.model_tasks: set[asyncio.Task[str]] = set()

    async def get(self, attempt: StoredAttempt, request_id: str) -> Advice:
        if attempt.advice is not None:
            return attempt.advice
        task = self.pending.get(attempt.attempt_id)
        if task is None:
            task = asyncio.create_task(self._run(attempt.attempt_id, request_id))
            self.pending[attempt.attempt_id] = task

            def finished(completed: asyncio.Task[Advice]) -> None:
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
        user = json.dumps(payload, ensure_ascii=False, allow_nan=False)
        write_record(directory, name + "-input", {"generation": generation, "systemPrompt": prompt, "input": payload})

        async def fetch() -> str:
            try:
                # Preserve the configured provider timeout while respecting the whole task deadline.
                raw = await call_model(prompt, user, generation, transport=self.transport,
                                       timeout=min(self.model_timeout, max(0.001, expires - time.monotonic())))
            except PlannerError as exc:
                write_record(directory, name + "-raw", {"generation": generation, "rawResponse": exc.raw_response,
                                                        "errorCode": exc.code})
                raise
            write_record(directory, name + "-raw", {"generation": generation, "modelText": raw})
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
        parsed = parse_candidate_response(raw, generation)
        write_record(directory, name + "-parsed", parsed)
        return parsed

    async def _evidence(self, client: Client, attempt: StoredAttempt, directory: Path, name: str) -> AttemptEvidence:
        arguments = {"attemptId": attempt.attempt_id}
        write_record(directory, name + "-input", {"tool": "get_attempt_evidence", "arguments": arguments})
        result = await client.call_tool("get_attempt_evidence", arguments)
        write_record(directory, name + "-result", result.model_dump(mode="json", by_alias=True))
        if result.is_error:
            raise AdviceError("INTERNAL_ERROR")
        validate_contract("AttemptEvidence", result.structured_content)
        if result.structured_content != attempt.evidence():
            write_record(directory, name + "-diagnostic", {"error": "Evidence differs from saved score"})
            raise AdviceError("INTERNAL_ERROR")
        return cast(AttemptEvidence, result.structured_content)

    async def _rounds(self, client: Client, attempt: StoredAttempt, directory: Path, expires: float) -> Advice:
        prompts: list[str] = []
        for name in ("practice_tutor", "practice_verifier"):
            result = await client.get_prompt(name)
            write_record(directory, name + "-prompt", result.model_dump(mode="json", by_alias=True))
            if not result.messages or any(not isinstance(message.content, TextContent) for message in result.messages):
                raise AdviceError("INTERNAL_ERROR")
            prompts.append("\n".join(cast(TextContent, message.content).text for message in result.messages))
        diagnostics: list[ValidationIssue] = []
        verifier_diagnostics: list[str] = []
        previous: object = None
        for round_number in (1, 2):
            prefix = f"round-{round_number}"
            tutor_evidence = await self._evidence(client, attempt, directory, prefix + "-tutor-tool")
            payload: dict[str, object] = {"attemptId": attempt.attempt_id, "evidence": tutor_evidence}
            if diagnostics:
                payload.update(previousProposal=previous, repairDiagnostics=diagnostics,
                               verifierDiagnostics=verifier_diagnostics)
            proposal: object = None
            try:
                proposal = await self._model(prompts[0], payload, TUTOR_VERSION, directory, prefix + "-tutor", expires)
            except PlannerError as exc:
                if exc.code != "LLM_OUTPUT_INVALID":
                    raise
            validation = check_proposal(proposal, tutor_evidence)
            # Requery independently even when the proposal cites fabricated values.
            verifier_evidence = await self._evidence(client, attempt, directory, prefix + "-verifier-tool")
            approved = False
            verifier_diagnostics = []
            try:
                verdict = await self._model(prompts[1], {"attemptId": attempt.attempt_id, "proposal": proposal,
                                                       "evidence": verifier_evidence}, VERIFIER_VERSION,
                                            directory, prefix + "-verifier", expires)
                validate_contract("AdviceVerdict", verdict)
                approved = cast(AdviceVerdict, verdict)["approved"]
                verifier_diagnostics = cast(AdviceVerdict, verdict)["diagnostics"]
            except ValidationError:
                pass
            except PlannerError as exc:
                if exc.code != "LLM_OUTPUT_INVALID":
                    raise
            diagnostics = list(validation["errors"])
            if not approved:
                diagnostics.append(issue("", "獨立審核未通過或回應格式無效。"))
            write_record(directory, prefix + "-host-validation", {"passed": not diagnostics, "errors": diagnostics})
            if not diagnostics:
                return render_advice(cast(AdviceProposal, proposal), attempt)
            previous = proposal
        raise AdviceError("VALIDATION_FAILED", {"passed": False, "errors": diagnostics})

    async def _run(self, attempt_id: str, request_id: str) -> Advice:
        directory = self.records_dir / attempt_id / "advice" / request_id
        started = time.monotonic()
        try:
            write_record(directory, "request", {"attemptId": attempt_id, "requestId": request_id,
                         "contractVersion": 2, "evidenceType": "injected-model" if self.transport else "live-model"})
            attempt = await asyncio.to_thread(self.store.get, attempt_id)
            if attempt.advice is not None:
                return attempt.advice
            parameters = StdioServerParameters(command=sys.executable,
                args=["-m", "server.mcp", "--database", str(self.store.path)], cwd=ROOT)
            async with asyncio.timeout(self.deadline):
                # Each processing task owns and closes its real stdio subprocess.
                problem: Exception | None = None
                async with Client(parameters, read_timeout_seconds=self.mcp_timeout) as client:
                    try:
                        advice = await self._rounds(client, attempt, directory, started + self.deadline)
                    except Exception as exc:
                        # Exit the SDK's TaskGroup before propagating domain/provider errors.
                        problem = exc
                if problem is not None:
                    raise problem
                write_record(directory, "verified-advice", advice)
                saved = await asyncio.to_thread(self.store.save_advice, attempt_id, advice)
                write_record(directory, "outcome", {"status": 200, "elapsedMs": (time.monotonic() - started) * 1000})
                return saved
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
