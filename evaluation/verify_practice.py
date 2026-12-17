"""Reproduce three System 2 cases with real stdio MCP and explicitly injected models."""
from __future__ import annotations

import argparse
import asyncio
import json
import subprocess
import sys
import uuid
from pathlib import Path
from typing import cast

import httpx
from mcp import Client, StdioServerParameters

from contracts.models import GenerationMetadata, PlannerResult, PracticeRequest
from contracts.validation import validate_contract
from server.api.app import create_app
from server.records import write_record

ROOT = Path(__file__).resolve().parents[1]


async def verify(destination: Path) -> dict[str, object]:
    destination.mkdir(parents=True, exist_ok=False)
    revision = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    modified = bool(subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    forged = {"action": "slow_down", "targetBpm": 70, "evidence": [{"metric": "lateCount", "value": 4}]}
    rejected = {"approved": False, "diagnostics": ["MCP 實測 lateCount=0，引用值 4 不符。"]}
    corrected = {"action": "repeat", "targetBpm": 80, "evidence": [{"metric": "hitCount", "value": 48}],
                 "drill": {"startBeat": 0, "beatCount": 16, "instrumentId": None,
                           "citations": [{"eventIndex": 0, "timing": "on_time"}]}}
    outputs: list[object] = [forged, rejected, corrected, {"approved": True, "diagnostics": []},
                             forged, rejected, forged, rejected]

    def transport(_system: str, _user: str, _generation: GenerationMetadata, _timeout: float) -> str:
        return json.dumps(outputs.pop(0), ensure_ascii=False)

    focus_request = json.loads((ROOT / "contracts/examples/practice-request.json").read_text())
    focus_candidate = json.loads((ROOT / "contracts/examples/planner-candidate.json").read_text())
    focus_candidate["pattern"]["events"] = [
        event for event in focus_candidate["pattern"]["events"]
        if event["instrumentId"] != "snare" or event["beat"] not in (3, 7, 11, 15)
    ]

    async def focus_planner(request: PracticeRequest) -> PlannerResult:
        if request != focus_request:
            raise ValueError("Unexpected request in the backbeat replay")
        return {"candidate": focus_candidate,
                "generation": {"provider": "controlled", "model": "public-fixture", "promptVersion": "focus-replay"}}

    app = create_app(records_dir=destination, advice_transport=transport, planner=focus_planner)
    # This replay feeds archived exercise-only proposals.
    app.state.advice_service.tutor_version = "practice-tutor-v2.3"
    historical: list[dict[str, object]] = []
    advice_cases: list[dict[str, object]] = []
    async with app.router.lifespan_context(app):
        parameters = StdioServerParameters(command=sys.executable,
            args=["-m", "server.mcp", "--database", str((destination / "practice.sqlite3").resolve())], cwd=ROOT)
        sources = [
            ("V1-01", "raw_20261029T071354Z_batch-baseline-beginner-offbeat_hihat_planner-v2.0-baseline.json", "SCHEMA_INVALID"),
            ("V1-02-original", "raw_20261029T071414Z_batch-baseline-beginner-kick_coordination_planner-v2.0-baseline.json", "SCHEMA_INVALID"),
            ("V1-02-strict", "raw_20261029T071611Z_batch-1-strict-beginner-kick_coordination_planner-v2.1-strict.json", None),
            ("V1-02-controlled-focus", None, "FOCUS_REQUIREMENT_MISSING"),
        ]
        async with Client(parameters, read_timeout_seconds=10) as client:
            for case_id, filename, expected_code in sources:
                if filename is not None:
                    source = json.loads((ROOT / "evaluation/records" / filename).read_text(encoding="utf-8"))
                    arguments = {"request": source["request"], "candidate": source["parsedCandidate"]}
                else:
                    arguments = {"request": json.loads((ROOT / "contracts/examples/practice-request.json").read_text()),
                                 "candidate": json.loads((ROOT / "contracts/examples/invalid-focus.json").read_text())}
                write_record(destination, case_id + "-input", {"source": filename or "controlled fixture", "arguments": arguments,
                             "sourceGeneration": source.get("generation") if filename else None,
                             "gitRevision": revision, "workingTreeModified": modified})
                result = await client.call_tool("validate_practice", arguments)
                write_record(destination, case_id + "-result", result.model_dump(mode="json", by_alias=True))
                if result.is_error:
                    raise RuntimeError("Historical MCP verification failed")
                validate_contract("ValidationResult", result.structured_content)
                validation = cast(dict[str, object], result.structured_content)
                errors = cast(list[dict[str, object]], validation["errors"])
                codes = [item["code"] for item in errors]
                if (expected_code is None and not validation["passed"]) or (expected_code is not None and expected_code not in codes):
                    raise RuntimeError("Unexpected historical verification result")
                historical.append({"caseId": case_id, "source": filename or "controlled fixture", "validation": validation})
            before = await client.call_tool("validate_practice", {"request": focus_request, "candidate": focus_candidate})
            if before.is_error or not before.structured_content or before.structured_content["passed"]:
                raise RuntimeError("Backbeat regression must fail before repair")
            write_record(destination, "V1-02-backbeat-before", before.structured_content)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http_client:
                response = await http_client.post("/api/generate-practice", json=focus_request)
            accepted = response.json()
            if response.status_code != 200 or accepted.get("repair") != {"addedEventCount": 4}:
                raise RuntimeError("Backbeat regression must yield a verified repair")
            after = await client.call_tool("validate_practice", {
                "request": focus_request,
                "candidate": {"pattern": accepted["pattern"], "explanation": accepted["explanation"]},
            })
            if after.is_error or not after.structured_content or not after.structured_content["passed"]:
                raise RuntimeError("Repaired backbeat failed MCP recheck")
            write_record(destination, "V1-02-backbeat-after", after.structured_content)
            write_record(destination, "V1-02-backbeat-response", accepted)
        score_request = json.loads((ROOT / "contracts/examples/score-request.json").read_text())
        score_request["performance"] = [{"instrumentId": event["instrumentId"],
                                         "timeMs": event["beat"] * 60000 / score_request["pattern"]["bpm"]}
                                        for event in score_request["pattern"]["events"]]
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http_client:
            for name, expected_status in (("corrected", 200), ("persistent-fabrication", 422)):
                score = await http_client.post("/api/score", json=score_request, headers={"X-SYNQit-Attempt-Id": uuid.uuid4().hex})
                if score.status_code != 200:
                    raise RuntimeError("Controlled score failed")
                attempt_id = score.json()["requestId"]
                response = await http_client.post("/api/practice-advice", json={"version": 2, "attemptId": attempt_id})
                validate_contract("PracticeAdviceResponse", response.json())
                if response.status_code != expected_status:
                    raise RuntimeError("Unexpected controlled advice result")
                advice_cases.append({"caseId": "V1-03-" + name, "evidenceType": "controlled model injection",
                                     "attemptId": attempt_id, "measuredLateCount": 0, "fabricatedLateCount": 4,
                                     "status": response.status_code, "response": response.json()})
    summary: dict[str, object] = {"evidenceType": "real MCP subprocess; historical candidates and controlled model injection",
                                  "gitRevision": revision, "workingTreeModified": modified,
                                  "historical": historical, "adviceCases": advice_cases,
                                  "liveModelFailureObserved": False, "directory": str(destination.resolve())}
    write_record(destination, "summary", summary)
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "evaluation/records" / ("system2-" + uuid.uuid4().hex))
    args = parser.parse_args()
    summary = asyncio.run(verify(args.output))
    print(json.dumps({"directory": summary["directory"], "historicalChecks": len(cast(list[object], summary["historical"])),
                      "adviceCases": [{"caseId": case["caseId"], "status": case["status"]}
                                      for case in cast(list[dict[str, object]], summary["adviceCases"])],
                      "liveModelFailureObserved": False}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
