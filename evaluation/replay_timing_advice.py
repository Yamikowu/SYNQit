"""Replay two saved takes through Tutor / Verifier and an isolated MCP store."""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from pathlib import Path
from typing import cast

import httpx
from mcp import Client, StdioServerParameters

from contracts.models import AdviceProposal, AdviceVerdict, AttemptEvidence, GenerationMetadata
from contracts.validation import validate_contract
from server.advice import check_proposal, render_advice
from server.api.app import create_app
from server.planner.service import PlannerError, call_model, parse_candidate_response, resolve_generation_metadata
from server.practice_store import PracticeStore, StoredAttempt
from server.records import write_record

ROOT = Path(__file__).resolve().parents[1]
CASE_A = "6f6cc1d5cf2d4159a5def72422bfb98c"
CASE_B = "15c1278ebf7c4b68b2495395287e05cc"
ARCHIVE = Path(CASE_A) / "advice" / "a508dceb0a1f4565a7bf2d9922be9197"
MODEL = "qwen3.5:9b"
SCHEMA = json.loads((ROOT / "contracts/schema.json").read_text(encoding="utf-8"))["$defs"]


def model_format(version: str) -> dict[str, object]:
    if "verifier" in version:
        verdict = SCHEMA["AdviceVerdict"]
        return {**verdict, "required": [*verdict["required"], "feedbackApproved"] if version == "practice-verifier-v2.6" else verdict["required"], "properties": {**verdict["properties"],
                "diagnostics": {"type": "array", "maxItems": 2,
                                "items": {"type": "string", "minLength": 1, "maxLength": 220}}}}
    if version.startswith("practice-tutor-v3."):
        return {**SCHEMA["TutorReview"], "$defs": {name: SCHEMA[name] for name in (
            "TutorFeedback", "CoachingMethod", "AdviceProposal", "EvidenceMetric", "AdviceEvidence",
            "PracticeDrill", "InstrumentId", "DrillCitation", "EventTiming")}}
    proposal = dict(SCHEMA["AdviceProposal"])
    properties = dict(proposal["properties"])
    proposal["properties"] = properties
    if version.endswith("v1.0"):
        del properties["drill"]
    else:
        proposal["required"] = [*proposal["required"], "drill"]
    proposal["$defs"] = {key: SCHEMA[key] for key in
                         ("EvidenceMetric", "AdviceEvidence", "PracticeDrill", "InstrumentId", "DrillCitation", "EventTiming")}
    return proposal


def local_model(system: str, user: str, generation: GenerationMetadata, timeout: float) -> str:
    try:
        with httpx.Client(base_url="http://127.0.0.1:11434", timeout=timeout, trust_env=False) as client:
            response = client.post("/api/chat", json={
                "model": MODEL, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                "format": model_format(generation["promptVersion"]), "stream": False, "think": False,
                "options": {"temperature": 0.1, "seed": 42, "num_ctx": 8192, "num_predict": 500,
                            "presence_penalty": 0},
            })
            response.raise_for_status()
    except httpx.TimeoutException as exc:
        raise PlannerError("LLM_TIMEOUT", "Local Ollama request timed out", generation=generation) from exc
    except httpx.HTTPError as exc:
        raise PlannerError("LLM_UNAVAILABLE", "Local Ollama request failed", generation=generation) from exc
    return cast(str, response.json()["message"]["content"])


def controlled_model(_system: str, user: str, generation: GenerationMetadata, _timeout: float) -> str:
    """Known proposals for an offline check of scoring, rejection, repair and compilation."""
    if generation["promptVersion"].startswith("practice-verifier"):
        return json.dumps({"approved": True, "diagnostics": []})
    payload = json.loads(user)
    bpm = payload["evidence"]["bpm"]
    if bpm == 60:
        # Deliberately mislabel the missed opening kick on the first round.
        drill = {"startBeat": 0, "beatCount": 4, "instrumentId": "kick",
                 "citations": [{"eventIndex": 0, "timing": "missed" if "repairDiagnostics" in payload else "late"}]}
    else:
        drill = {"startBeat": 0, "beatCount": 16, "instrumentId": None,
                 "citations": [{"eventIndex": index, "timing": "late"} for index in (0, 10, 12, 22)]}
    return json.dumps({"action": "repeat", "targetBpm": bpm, "drill": drill,
                       "evidence": [{"metric": "hitCount", "value": payload["evidence"]["hitCount"]}]})


def read(folder: Path, name: str) -> object:
    return json.loads((folder / f"{name}.json").read_text(encoding="utf-8"))


async def baseline(folder: Path, archive: Path, attempt: StoredAttempt, database: Path) -> dict[str, object]:
    """The legacy comparison uses the archived v1 prompts and only the summary MCP tool."""
    parameters = StdioServerParameters(command=sys.executable, cwd=ROOT,
        args=["-m", "server.mcp", "--database", str(database)])
    payload: dict[str, object] = {"attemptId": attempt.attempt_id}
    async with Client(parameters, read_timeout_seconds=10) as mcp:
        for role in ("tutor", "verifier"):
            evidence = await mcp.call_tool("get_attempt_evidence", {"attemptId": attempt.attempt_id})
            write_record(folder, f"v1-{role}-tool", evidence.model_dump(mode="json", by_alias=True))
            if evidence.is_error or evidence.structured_content != attempt.evidence():
                raise RuntimeError("Legacy MCP evidence could not be verified")
            payload["evidence"] = evidence.structured_content
            archived = json.loads((archive / f"practice_{role}-prompt.json").read_text(encoding="utf-8"))
            system = archived["messages"][0]["content"]["text"]
            generation = resolve_generation_metadata(prompt_version_override=f"practice-{role}-v1.0")
            write_record(folder, f"v1-{role}-input", {"systemPrompt": system, "input": payload, "generation": generation})
            try:
                raw = await call_model(system, json.dumps(payload, ensure_ascii=False), generation,
                                       transport=local_model, timeout=120)
            except PlannerError as exc:
                write_record(folder, f"v1-{role}-raw", {"errorCode": exc.code, "rawResponse": exc.raw_response})
                return {"errorCode": exc.code, "role": role}
            write_record(folder, f"v1-{role}-raw", {"modelText": raw, "generation": generation})
            parsed = parse_candidate_response(raw, generation)
            write_record(folder, f"v1-{role}-parsed", parsed)
            if role == "tutor":
                payload["proposal"] = parsed
    validate_contract("AdviceVerdict", parsed)
    validation = check_proposal(payload["proposal"], cast(AttemptEvidence, payload["evidence"]))
    result: dict[str, object] = {"proposal": payload["proposal"], "verdict": parsed, "hostValidation": validation}
    if validation["passed"] and cast(AdviceVerdict, parsed)["approved"]:
        advice = render_advice(cast(AdviceProposal, payload["proposal"]), attempt)
        result["advice"] = {key: value for key, value in advice.items() if key != "nextPattern"}
    return result


async def replay(source_directory: Path, output: Path, *, controlled: bool = False,
                 baseline_b: Path | None = None, prior_proposals: Path | None = None) -> dict[str, object]:
    output.mkdir(parents=True, exist_ok=False)
    source = PracticeStore(source_directory / "practice.sqlite3")
    archive = source_directory / ARCHIVE
    recorded: dict[int, object] = {}
    if prior_proposals is not None:
        previous = json.loads(prior_proposals.read_text(encoding="utf-8"))
        for case in previous["cases"]:
            original = source.get(case["sourceAttemptId"])
            for step in reversed(case["rounds"]):
                proposal = step.get("proposal")
                if check_proposal(proposal, original.evidence(), original.timing())["passed"]:
                    recorded[original.request["pattern"]["bpm"]] = proposal
                    break

    def transport(system: str, user: str, generation: GenerationMetadata, timeout: float) -> str:
        if controlled:
            return controlled_model(system, user, generation, timeout)
        if recorded and generation["promptVersion"].startswith("practice-tutor"):
            payload = json.loads(user)
            bpm = payload["evidence"]["bpm"]
            if bpm in recorded and "repairDiagnostics" not in payload:
                return json.dumps(recorded[bpm])
        return local_model(system, user, generation, timeout)

    app = create_app(records_dir=output, advice_transport=transport, advice_timeout=300)
    # This replay feeds archived exercise-only proposals.
    if controlled:
        app.state.advice_service.tutor_version = "practice-tutor-v2.3"
    store = cast(PracticeStore, app.state.practice_store)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            async def run_case(name: str, original_id: str) -> dict[str, object]:
                original = source.get(original_id)
                scored = await client.post("/api/score", json=original.request)
                scored.raise_for_status()
                attempt = store.get(scored.json()["requestId"])
                if attempt.result != original.result:
                    raise RuntimeError("Replay scored differently from the saved performance")
                folder = output / name
                if name == "A":
                    before = {key: read(archive, filename) for key, filename in (
                        ("proposal", "round-1-tutor-parsed"), ("verdict", "round-1-verifier-parsed"),
                        ("hostValidation", "round-1-host-validation"))}
                elif baseline_b is not None:
                    previous = json.loads(baseline_b.read_text(encoding="utf-8"))
                    if previous["sourceAttemptId"] != original_id:
                        raise ValueError("Case B baseline must refer to the same original performance")
                    before = previous["before"]
                elif not controlled:
                    before = await baseline(folder, archive, attempt, store.path)
                else:
                    before = {"status": "skipped in controlled replay"}
                after = await client.post("/api/practice-advice", json={"version": 2, "attemptId": attempt.attempt_id})
                body = after.json()
                validate_contract("PracticeAdviceResponse", body)
                if body.get("advice"):
                    del body["advice"]["nextPattern"]
                trace_dir = output / attempt.attempt_id / "advice" / body["requestId"]
                rounds = [{
                    "round": round_number,
                    **{key: read(trace_dir, f"round-{round_number}-{name}") for key, name in (
                        ("proposal", "tutor-parsed"), ("verdict", "verifier-parsed"),
                        ("hostValidation", "host-validation")) if (trace_dir / f"round-{round_number}-{name}.json").exists()},
                } for round_number in (1, 2) if (trace_dir / f"round-{round_number}-tutor-input.json").exists()]
                bars = [{label: 0 for label in ("early", "on_time", "late", "missed")} for _ in range(4)]
                for hit in attempt.timing()["events"]:
                    bars[int(hit["beat"] // 4)][hit["timing"]] += 1
                result = {"sourceAttemptId": original_id, "replayAttemptId": attempt.attempt_id,
                          "bpm": attempt.request["pattern"]["bpm"], "accuracy": attempt.result["accuracy"],
                          "evidence": attempt.evidence(), "bars": bars, "before": before,
                          "afterStatus": after.status_code, "after": body, "rounds": rounds}
                write_record(folder, "comparison", result)
                return result

            # Local Ollama can run on one worker. Keep both cases from queuing each other's Verifier calls.
            cases = [await run_case("A", CASE_A), await run_case("B", CASE_B)]
    summary: dict[str, object] = {"cases": cases, "priorProposals": str(prior_proposals) if prior_proposals else None,
                                  "replayProvider": "controlled injection" if controlled else "local Ollama",
                                  "replayModel": None if controlled else MODEL,
                                  "source": "two saved performances; real stdio MCP"}
    write_record(output, "summary", summary)
    if controlled:
        if any(case["afterStatus"] != 200 for case in cases):
            raise RuntimeError("A controlled drill did not pass")
        rounds = cast(list[dict[str, object]], cases[0]["rounds"])
        if [cast(dict[str, object], step["hostValidation"])["passed"] for step in rounds] != [False, True]:
            raise RuntimeError("The wrong citation should be rejected before repair")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "evaluation/records")
    parser.add_argument("--output", type=Path, default=ROOT / "evaluation/records" / f"timing-advice-{uuid.uuid4().hex}")
    parser.add_argument("--controlled", action="store_true", help="Use explicit offline proposals, including one wrong citation")
    parser.add_argument("--baseline-b", type=Path, help="Reuse B/comparison.json from an earlier baseline run")
    parser.add_argument("--prior-proposals", type=Path, help="Recheck saved Tutor proposals with the current Verifier")
    args = parser.parse_args()
    if args.controlled and args.prior_proposals:
        parser.error("--controlled and --prior-proposals are separate test modes")
    os.environ["SYNQIT_LLM_PROVIDER"] = "controlled" if args.controlled else "ollama-local"
    os.environ["SYNQIT_LLM_MODEL"] = "test-proposals" if args.controlled else MODEL
    os.environ["SYNQIT_LLM_TIMEOUT"] = "120"
    summary = asyncio.run(replay(args.source, args.output, controlled=args.controlled, baseline_b=args.baseline_b,
                                 prior_proposals=args.prior_proposals))
    print(json.dumps({"output": str(args.output), **summary}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
