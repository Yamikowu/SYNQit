"""Host integration tests: injected models, actual stdio MCP subprocesses and SQLite."""
from __future__ import annotations

import asyncio
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from typing import cast
from unittest.mock import AsyncMock, patch

import httpx
from mcp import StdioServerParameters
from mcp.types import CallToolResult

from contracts.models import GenerationMetadata, PatternEvent, ScoreRequest
from contracts.validation import validate_contract
from server.mcp.prompts import TUTOR_VERSION
from server.advice import AdviceService, check_proposal
from server.api.app import create_app
from server.planner.service import PlannerError
from server.practice_store import PracticeStore

ROOT = Path(__file__).resolve().parents[2]


def drill(timing: str = "on_time") -> dict[str, object]:
    return {"startBeat": 0, "beatCount": 16, "instrumentId": None,
            "citations": [{"eventIndex": 0, "timing": timing}]}


def repeat(bpm: int = 80, metric: str = "hitCount", value: float = 47,
           timing: str = "on_time") -> dict[str, object]:
    return {"action": "repeat", "targetBpm": bpm, "evidence": [{"metric": metric, "value": value}],
            "drill": drill(timing)}


APPROVED = {"approved": True, "diagnostics": []}


class PracticeApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.request = cast(ScoreRequest, json.loads((ROOT / "contracts/examples/score-request.json").read_text()))
        self.outputs: list[object] = []
        self.calls: list[tuple[str, dict[str, object]]] = []
        self.provider_failure: str | None = None
        self.started: threading.Event | None = None
        self.release: threading.Event | None = None
        self.app = create_app(records_dir=self.directory, advice_transport=self.transport)
        self.store = cast(PracticeStore, self.app.state.practice_store)
        self.service = cast(AdviceService, self.app.state.advice_service)
        # Most scenarios replay the archived exercise-only wire format.
        self.service.tutor_version = "practice-tutor-v2.3"
        self.lifespan = self.app.router.lifespan_context(self.app)
        await self.lifespan.__aenter__()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url="http://test")

    async def asyncTearDown(self) -> None:
        if self.release is not None:
            self.release.set()
        await self.client.aclose()
        await self.lifespan.__aexit__(None, None, None)

    def transport(self, _system: str, user: str, generation: GenerationMetadata, _timeout: float) -> str:
        payload = json.loads(user)
        self.calls.append((generation["promptVersion"], payload))
        if self.started is not None and generation["promptVersion"].startswith("practice-tutor"):
            self.started.set()
            if self.release is not None:
                self.release.wait(5)
        if self.provider_failure == "timeout":
            raise PlannerError("LLM_TIMEOUT", "PRIVATE", generation=generation, raw_response="PRIVATE")
        if self.provider_failure == "unavailable":
            raise PlannerError("LLM_UNAVAILABLE", "PRIVATE", generation=generation, raw_response="PRIVATE")
        if self.provider_failure == "unexpected":
            raise RuntimeError("PRIVATE")
        if self.outputs:
            output = self.outputs.pop(0)
            return output if isinstance(output, str) else json.dumps(output)
        evidence = payload["evidence"]
        return json.dumps(repeat(evidence["bpm"], "hitCount", evidence["hitCount"],
                                 payload["timing"]["events"][0][-1]) if
                          generation["promptVersion"].startswith("practice-tutor") else APPROVED)

    async def score(self, value: object = None, key: str | None = None) -> httpx.Response:
        response = await self.client.post("/api/score", json=self.request if value is None else value,
                    headers={"X-SYNQit-Attempt-Id": key} if key is not None else {})
        validate_contract("ScoreResponse", response.json())
        return response

    async def advice(self, attempt_id: str) -> httpx.Response:
        response = await self.client.post("/api/practice-advice", json={"version": 2, "attemptId": attempt_id})
        validate_contract("PracticeAdviceResponse", response.json())
        return response

    async def test_score_fixture_saved_and_empty_history(self) -> None:
        self.assertEqual((await self.client.get("/api/practice-attempts")).json()["attempts"], [])
        response = await self.score()
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("clientRequestId", response.json())
        self.assertRegex(response.json()["requestId"], r"^[0-9a-f]{32}$")
        self.assertEqual(response.json()["result"], json.loads((ROOT / "contracts/examples/score-result.json").read_text()))
        saved = self.store.get(response.json()["requestId"])
        self.assertEqual(saved.request, self.request)
        self.assertIsNone(saved.advice)
        self.assertEqual(saved.projection()["durationMs"], 12000)

    async def test_scored_focus_uses_the_same_beat_for_feedback_and_the_playable_loop(self) -> None:
        events: list[PatternEvent] = [
            {"beat": 0, "instrumentId": "kick", "velocity": 80}, {"beat": 1, "instrumentId": "snare", "velocity": 81},
            {"beat": 1.5, "instrumentId": "hihat", "velocity": 82}, {"beat": 2, "instrumentId": "kick", "velocity": 83},
        ]
        pattern = {**self.request["pattern"], "events": events}
        performance = [{"instrumentId": event["instrumentId"], "timeMs": event["beat"] * 750 + offset}
                       for event, offset in zip(events, [52, 76.4, 68.3, 87.8])]
        body = (await self.score({**self.request, "pattern": pattern, "performance": performance})).json()
        focus = body["focusedAdvice"]
        self.assertEqual(focus["drill"], {"startBeat": 0, "beatCount": 4, "instrumentId": "kick",
                                          "citations": [{"eventIndex": 3, "timing": "late"}, {"eventIndex": 0, "timing": "late"}]})
        self.assertEqual(focus["nextPattern"], {**pattern, "events": [
            {**event, "beat": event["beat"] + base} for base in (0, 4, 8, 12) for event in [events[0], events[3]]]})
        self.store.save_review(body["requestId"], {"tip": "再練一次。", "citations": [{"eventIndex": 1, "timing": "late"}]}, None)
        self.assertEqual((await self.advice(body["requestId"])).json()["advice"], focus)
        self.assertEqual(self.calls, [])

    async def test_invalid_score_inputs_and_raw_json(self) -> None:
        changes: list[dict[str, object]] = [{"performance": [{"instrumentId": "kick", "timeMs": value}]} for value in (-1, True, float("inf"), float("nan"))]
        changes += [{"options": {"hitWindowMs": value}} for value in (0, 251, True)]
        changes += [{"pattern": {**self.request["pattern"], "events": events}} for events in
                    (list(reversed(self.request["pattern"]["events"])), [self.request["pattern"]["events"][0]] * 2)]
        for change in changes:
            with self.subTest(change=change):
                # Raw JSON intentionally exercises the non-standard NaN/Infinity decoder boundary.
                response = await self.client.post("/api/score", content=json.dumps({**self.request, **change}))
                self.assertEqual(response.status_code, 400)
                validate_contract("ApiFailure", response.json())
        self.assertEqual((await self.client.post("/api/score", content="{")).status_code, 400)
        self.assertEqual(self.store.recent(), [])

    async def test_empty_and_unsorted_performance_are_valid(self) -> None:
        empty = (await self.score({**self.request, "performance": []})).json()["result"]
        self.assertEqual(empty["missCount"], 48)
        self.assertIsNone(empty["meanAbsoluteOffsetMs"])
        shuffled = (await self.score({**self.request, "performance": list(reversed(self.request["performance"]))})).json()["result"]
        self.assertEqual(shuffled["hitCount"], 47)
        self.assertEqual(shuffled["extraPerformanceEventIndices"], [0])

    async def test_idempotency_compares_values_and_preserves_array_order(self) -> None:
        key = "a" * 32
        first = (await self.score(key=key)).json()
        reordered = dict(reversed(list(self.request.items())))
        reordered["options"] = {"hitWindowMs": 100.0}
        self.assertEqual((await self.score(reordered, key)).json(), first)
        conflict = await self.score({**self.request, "performance": list(reversed(self.request["performance"]))}, key)
        self.assertEqual(conflict.status_code, 400)
        self.assertEqual(len(self.store.recent()), 1)

    async def test_invalid_headers_and_headerless_requests(self) -> None:
        for key in ("A" * 32, "a" * 31, " a" * 16, ""):
            self.assertEqual((await self.score(key=key)).status_code, 400)
        response = await self.client.post("/api/score", json=self.request,
                   headers=[("X-SYNQit-Attempt-Id", "a" * 32)] * 2)
        self.assertEqual(response.status_code, 400)
        first, second = await self.score(), await self.score()
        self.assertNotEqual(first.json()["requestId"], second.json()["requestId"])

    async def test_concurrent_score_retry_and_conflict_are_transactional(self) -> None:
        responses = await asyncio.gather(*(self.score(key="a" * 32) for _ in range(8)))
        self.assertEqual({response.status_code for response in responses}, {200})
        self.assertEqual(len({response.json()["requestId"] for response in responses}), 1)
        conflicting = await asyncio.gather(self.score(key="b" * 32), self.score({**self.request, "performance": []}, "b" * 32))
        self.assertEqual(sorted(response.status_code for response in conflicting), [200, 400])
        self.assertEqual(len(self.store.recent()), 2)

    async def test_storage_and_scoring_failures_are_safe(self) -> None:
        with patch.object(self.store, "save_score", side_effect=OSError("PRIVATE")):
            response = await self.score()
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("PRIVATE", response.text)
        with patch("server.api.practice.score_performance", side_effect=RuntimeError("PRIVATE")):
            self.assertEqual((await self.score()).status_code, 500)
        self.assertEqual(self.store.recent(), [])

    async def test_history_limit_ties_and_restart(self) -> None:
        ids = [(await self.score()).json()["requestId"] for _ in range(22)]
        with sqlite3.connect(self.store.path) as connection:
            connection.execute("UPDATE attempts SET created_at=?", ("2026-12-13T00:00:00.000000Z",))
        history = (await self.client.get("/api/practice-attempts")).json()
        validate_contract("PracticeAttemptsSuccess", history)
        self.assertEqual([item["attemptId"] for item in history["attempts"]], sorted(ids, reverse=True)[:20])
        other = create_app(records_dir=self.directory, advice_transport=self.transport)
        async with other.router.lifespan_context(other):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=other), base_url="http://test") as client:
                self.assertEqual((await client.get("/api/practice-attempts")).json()["attempts"], history["attempts"])

    async def test_invalid_or_missing_attempt_never_calls_model(self) -> None:
        for value in ({}, {"version": 2, "attemptId": "bad"}, {"version": 2, "attemptId": "f" * 32},
                      {"version": 2, "attemptId": "a" * 32, "extra": 1}):
            response = await self.client.post("/api/practice-advice", json=value)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.calls, [])

    async def test_verified_repeat_is_cached_persisted_and_traced(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertNotEqual(body["requestId"], attempt_id)
        self.assertEqual(body["advice"]["nextPattern"], self.request["pattern"])
        self.assertEqual(len(self.calls), 2)
        cached = (await self.advice(attempt_id)).json()
        self.assertEqual(cached["advice"], body["advice"])
        self.assertNotEqual(cached["requestId"], body["requestId"])
        self.assertEqual(len(self.calls), 2)
        folder = self.directory / attempt_id / "advice" / body["requestId"]
        self.assertEqual(sorted(path.name for path in folder.glob("round-*-tool-input.json")),
                         ["round-1-tutor-tool-input.json", "round-1-verifier-tool-input.json"])
        for role in ("tutor", "verifier"):
            tool = json.loads((folder / f"round-1-{role}-tool-input.json").read_text())
            self.assertEqual(tool, {"tool": "get_attempt_evidence_and_timing", "arguments": {"attemptId": attempt_id}})
            result = json.loads((folder / f"round-1-{role}-tool-result.json").read_text())
            self.assertGreaterEqual(result["elapsedMs"], 0)
            model = json.loads((folder / f"round-1-{role}-raw.json").read_text())
            self.assertGreaterEqual(model["elapsedMs"], 0)
        self.assertGreaterEqual(json.loads((folder / "mcp-session.json").read_text())["startupMs"], 0)
        self.assertEqual(json.loads((folder / "request.json").read_text())["evidenceType"], "injected-model")
        history = (await self.client.get("/api/practice-attempts")).json()["attempts"]
        self.assertEqual(history[0]["advice"], body["advice"])
        reopened = PracticeStore(self.store.path)
        reopened.initialize()
        self.assertEqual(reopened.get(attempt_id).advice, body["advice"])

    async def test_slow_down_copies_only_bpm(self) -> None:
        for hit in self.request["performance"]:
            hit["timeMs"] += 35
        self.outputs = [{**repeat(70, "lateCount", 47, timing="late"), "action": "slow_down"}, APPROVED]
        attempt_id = (await self.score()).json()["requestId"]
        body = (await self.advice(attempt_id)).json()
        self.assertEqual(body["advice"]["nextPattern"], {**self.request["pattern"], "bpm": 70})
        self.assertEqual(body["advice"]["evidence"], [{"metric": "lateCount", "value": 47}])
        self.assertEqual(self.store.get(attempt_id).request, self.request)

    async def test_forged_evidence_rejected_despite_model_approval_and_can_retry(self) -> None:
        on_time = [{"instrumentId": event["instrumentId"], "timeMs": event["beat"] * 60000 / 80}
                   for event in self.request["pattern"]["events"]]
        attempt_id = (await self.score({**self.request, "performance": on_time})).json()["requestId"]
        forged = json.loads((ROOT / "contracts/examples/advice-forged-evidence.json").read_text())
        self.outputs = [forged, APPROVED, forged, APPROVED]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["error"]["code"], "VALIDATION_FAILED")
        self.assertIn("/evidence/0/value", [item["path"] for item in response.json()["error"]["validation"]["errors"]])
        self.assertIsNone(self.store.get(attempt_id).advice)
        self.assertEqual(self.store.get(attempt_id).evidence()["lateCount"], 0)
        self.assertEqual(len(self.calls), 4)
        self.assertIn("repairDiagnostics", self.calls[2][1])
        self.assertEqual((await self.advice(attempt_id)).status_code, 200)

    async def test_verifier_rejection_and_diagnostics_reach_one_repair(self) -> None:
        self.outputs = [repeat(), {"approved": False, "diagnostics": ["請重新核對引用。"]}, repeat(), APPROVED]
        attempt_id = (await self.score()).json()["requestId"]
        self.assertEqual((await self.advice(attempt_id)).status_code, 200)
        self.assertEqual(len(self.calls), 4)
        self.assertEqual(self.calls[2][1]["verifierDiagnostics"], ["請重新核對引用。"])

    async def test_tutor_feedback_survives_missing_or_rejected_exercise(self) -> None:
        self.service.tutor_version = TUTOR_VERSION
        for exercise in (None, repeat()):
            with self.subTest(exercise=bool(exercise)):
                score = (await self.score()).json()
                attempt_id = score["requestId"]
                expected = score["coaching"]
                feedback = {k: expected[k] for k in ("method", "citations")}
                tutor = {"feedback": feedback, "exercise": exercise}
                verdict = {"feedbackApproved": True, "approved": exercise is None, "diagnostics": []}
                self.outputs = [tutor, verdict] * (2 if exercise else 1)
                response = (await self.advice(attempt_id)).json()
                self.assertEqual(response["feedback"], expected)
                self.assertNotIn("advice", response)
                self.assertEqual((await self.advice(attempt_id)).json()["feedback"], expected)
                self.assertEqual(self.store.get(attempt_id).feedback, expected)

    async def test_rejects_wrong_method_even_with_true_citations_and_both_approvals(self) -> None:
        self.service.tutor_version = TUTOR_VERSION
        score = (await self.score()).json()
        expected = score["coaching"]
        wrong = {"method": "count_subdivisions", "citations": expected["citations"]}
        correct = {"method": expected["method"], "citations": expected["citations"]}
        yes = {"feedbackApproved": True, "approved": True, "diagnostics": []}
        self.outputs = [{"feedback": wrong, "exercise": None}, yes, {"feedback": correct, "exercise": None}, yes]
        review = (await self.advice(score["requestId"])).json()
        self.assertEqual(len(self.calls), 4)
        self.assertIn("repairDiagnostics", self.calls[2][1])
        self.assertEqual(review["feedback"], expected)
        self.assertEqual(review["coachingStatus"], {"feedback": "verified", "exercise": "unavailable"})
        self.assertNotIn("advice", review)
        history = (await self.client.get("/api/practice-attempts")).json()["attempts"][0]
        self.assertEqual(history["coachingStatus"], review["coachingStatus"])

    async def test_small_positive_offsets_do_not_allow_whole_chart_slowdown(self) -> None:
        score = (await self.score()).json()
        self.outputs = [{**repeat(70, "lateCount", 47), "action": "slow_down"}, APPROVED, repeat(), APPROVED]
        review = (await self.advice(score["requestId"])).json()
        self.assertEqual(len(self.calls), 4)
        self.assertEqual(review["advice"]["targetBpm"], 80)

    async def test_saved_legacy_feedback_does_not_display_its_unverified_measurements(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        self.store.save_review(attempt_id, {
            "tip": "第五小節漏打。", "citations": [{"eventIndex": 0, "timing": "on_time"}],
        }, None)
        result = await self.advice(attempt_id)
        self.assertEqual(result.status_code, 200)
        feedback = result.json()["feedback"]
        self.assertNotIn("第五小節", feedback["tip"])
        self.assertEqual(feedback["citations"], [{"eventIndex": 0, "timing": "on_time"}])
        self.assertEqual(self.calls, [])

    async def test_valid_proposals_rejected_by_verifier_offer_retryable_scored_focus(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        focused = {**repeat(), "drill": {"startBeat": 0, "beatCount": 2, "instrumentId": "kick",
                                         "citations": [{"eventIndex": 0, "timing": "on_time"}]}}
        rejected = {"approved": False, "diagnostics": ["要求超過允許數量的引用。"]}
        self.outputs = [focused, rejected, repeat(), rejected]

        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["advice"]["source"], "score_focused")
        self.assertEqual(body["advice"]["drill"]["citations"], [{"eventIndex": self.store.get(attempt_id).result["missedPatternEventIndices"][0], "timing": "missed"}])
        folder = self.directory / attempt_id / "advice" / body["requestId"]
        self.assertTrue((folder / "fallback-advice.json").exists())
        self.assertFalse((folder / "verified-advice.json").exists())
        self.assertIsNone(self.store.get(attempt_id).advice)
        retry = (await self.advice(attempt_id)).json()
        self.assertNotIn("source", retry["advice"])
        self.assertIsNotNone(self.store.get(attempt_id).advice)

    async def test_repair_and_backup_target_concentrated_misses(self) -> None:
        events = self.request["pattern"]["events"]
        bpm = self.request["pattern"]["bpm"]
        misses = [index for index, event in enumerate(events) if event["beat"] < 4 and event["instrumentId"] == "hihat"]
        performance = [{"instrumentId": event["instrumentId"], "timeMs": event["beat"] * 60000 / bpm}
                       for index, event in enumerate(events) if index not in misses]
        attempt_id = (await self.score({**self.request, "performance": performance})).json()["requestId"]
        rejected = {"approved": False, "diagnostics": ["請練集中的漏拍。"]}
        broad = repeat(bpm, "missCount", len(misses))
        self.outputs = [broad, rejected, broad, rejected]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        result = response.json()["advice"]
        self.assertEqual(result["source"], "score_focused")
        self.assertEqual(result["drill"]["instrumentId"], "hihat")
        self.assertEqual(result["drill"]["startBeat"], 0)
        self.assertEqual([item["eventIndex"] for item in result["drill"]["citations"]], misses[:4])
        proposed = cast(dict[str, object], self.calls[2][1]["measuredFocusedOption"])
        self.assertEqual(proposed["drill"], {**result["drill"], "citations": [{"eventIndex": index, "timing": "missed"} for index in misses[:8]]})
        self.assertIsNone(self.store.get(attempt_id).advice)

    async def test_bad_model_formats_get_one_repair_then_contract_422(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        self.outputs = ['{}\n{"action":"repeat"}', 'not JSON']
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["error"]["code"], "VALIDATION_FAILED")
        self.assertEqual(len(self.calls), 2)
        self.assertTrue(all(version.startswith("practice-tutor") for version, _ in self.calls))
        self.assertIn("repairDiagnostics", self.calls[1][1])
        self.assertIsNone(self.store.get(attempt_id).advice)

    async def test_tutor_closing_echo_recovers_complete_proposal_and_still_verifies(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        raw = json.dumps(repeat()) + '\n"}]}}\nearly"}]}}\n}}'
        self.outputs = [raw, APPROVED]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.calls[1][1]["proposal"], repeat())
        folder = self.directory / attempt_id / "advice" / response.json()["requestId"]
        self.assertEqual(json.loads((folder / "round-1-tutor-raw.json").read_text())["modelText"], raw)

    async def test_null_mean_cannot_be_cited_but_misses_can(self) -> None:
        attempt_id = (await self.score({**self.request, "performance": []})).json()["requestId"]
        self.outputs = [repeat(metric="meanAbsoluteOffsetMs", value=0), APPROVED,
                        repeat(80, "missCount", 48, "missed"), APPROVED]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["advice"]["targetBpm"], 80)
        self.assertEqual(len(self.calls), 4)

    async def test_focused_drill_rejects_wrong_beat_then_loops_original_notes(self) -> None:
        plan = {"startBeat": 0, "beatCount": 2, "instrumentId": "kick",
                "citations": [{"eventIndex": 0, "timing": "on_time"}]}
        proposal = {**repeat(), "drill": plan}
        self.outputs = [
            {**proposal, "drill": {**plan, "citations": [
                {"eventIndex": 0, "timing": "late"}, {"eventIndex": 1, "timing": "on_time"}]}},
            APPROVED, proposal, APPROVED,
        ]
        attempt_id = (await self.score()).json()["requestId"]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["advice"]["drill"], proposal["drill"])
        self.assertEqual(response.json()["advice"]["nextPattern"]["events"],
                         [{"beat": beat, "instrumentId": "kick", "velocity": 90} for beat in range(0, 16, 2)])
        folder = self.directory / attempt_id / "advice" / response.json()["requestId"]
        rejected = json.loads((folder / "round-1-host-validation.json").read_text())
        self.assertEqual([error["path"] for error in rejected["errors"]],
                         ["/drill/citations/0/timing", "/drill/citations/1/eventIndex"])
        lookup = self.calls[1][1]["citationLookup"]
        self.assertEqual(lookup, [
            {"eventIndex": 0, "beat": 0, "instrumentId": "kick", "offsetMs": 20,
             "timing": "on_time", "insideDrill": True},
            {"eventIndex": 1, "beat": 0, "instrumentId": "hihat", "offsetMs": 20,
             "timing": "on_time", "insideDrill": False},
        ])
        for role in ("tutor", "verifier"):
            tool_result = json.loads((folder / f"round-1-{role}-tool-result.json").read_text())
            self.assertEqual(tool_result["structuredContent"]["timing"], self.store.get(attempt_id).timing())
        self.assertEqual(self.store.get(attempt_id).request, self.request)

    async def test_provider_failures_do_not_repair_and_keep_score(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        for failure, status in (("unavailable", 503), ("timeout", 504), ("unexpected", 500)):
            self.provider_failure = failure
            count = len(self.calls)
            response = await self.advice(attempt_id)
            self.assertEqual(response.status_code, status)
            self.assertNotIn("PRIVATE", response.text)
            self.assertEqual(len(self.calls) - count, 1)
            self.assertIsNone(self.store.get(attempt_id).advice)

    async def test_mcp_errors_and_malformed_or_wrong_evidence_are_internal_errors(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        attempt = self.store.get(attempt_id)
        evidence, timing = attempt.evidence(), attempt.timing()
        for output in (CallToolResult(content=[], is_error=True), CallToolResult(content=[], structured_content={}),
                       CallToolResult(content=[], structured_content={"evidence": {**evidence, "lateCount": 4}, "timing": timing}),
                       CallToolResult(content=[], structured_content={"evidence": evidence, "timing": {**timing, "attemptId": "f" * 32}})):
            with patch("server.advice.Client.call_tool", new=AsyncMock(return_value=output)):
                self.assertEqual((await self.advice(attempt_id)).status_code, 500)
        self.assertEqual(self.calls, [])
        self.assertIsNone(self.store.get(attempt_id).advice)

    async def test_failed_mcp_subprocess_does_not_break_history_or_score(self) -> None:
        import sys
        attempt_id = (await self.score()).json()["requestId"]
        parameters = StdioServerParameters(command=sys.executable, args=["-c", "raise SystemExit(1)"])
        with patch("server.advice.StdioServerParameters", return_value=parameters):
            self.assertEqual((await self.advice(attempt_id)).status_code, 500)
        self.assertEqual((await self.client.get("/api/practice-attempts")).status_code, 200)
        self.assertEqual((await self.score()).status_code, 200)

    async def test_record_and_advice_storage_failures_are_safe(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        with patch("server.advice.write_record", side_effect=OSError("PRIVATE")):
            response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.calls, [])
        with patch.object(self.store, "save_advice", side_effect=OSError("PRIVATE")):
            response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("PRIVATE", response.text)
        self.assertIsNone(self.store.get(attempt_id).advice)

    async def test_saved_provider_evidence_redacts_configured_secrets(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        secret = "practice-test-secret-for-redaction"

        def failed(_s: str, _u: str, generation: GenerationMetadata, _t: float) -> str:
            raise PlannerError("LLM_UNAVAILABLE", secret, generation=generation, raw_response=secret)

        self.service.transport = failed
        with patch.dict("os.environ", {"OPENAI_API_KEY": secret}):
            response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(secret, response.text)
        files = list((self.directory / attempt_id / "advice").glob("*/*.json"))
        self.assertTrue(files)
        for path in files:
            self.assertNotIn(secret, path.read_text())
        self.assertIn("[REDACTED]", "".join(path.read_text() for path in files))

    async def test_concurrent_advice_shares_one_processing_task(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        responses = await asyncio.gather(*(self.advice(attempt_id) for _ in range(6)))
        self.assertEqual({response.status_code for response in responses}, {200})
        self.assertEqual(len({response.json()["requestId"] for response in responses}), 6)
        self.assertTrue(all(response.json()["advice"] == responses[0].json()["advice"] for response in responses))
        self.assertEqual(len(self.calls), 2)
        self.assertEqual(len(list((self.directory / attempt_id / "advice").iterdir())), 1)

    async def test_disconnected_waiter_does_not_cancel_shared_work(self) -> None:
        self.started, self.release = threading.Event(), threading.Event()
        attempt_id = (await self.score()).json()["requestId"]
        first = asyncio.create_task(self.advice(attempt_id))
        self.assertTrue(await asyncio.to_thread(self.started.wait, 5))
        second = asyncio.create_task(self.advice(attempt_id))
        first.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await first
        self.release.set()
        self.assertEqual((await second).status_code, 200)
        self.assertEqual(len(self.calls), 2)

    async def test_timeout_retains_late_raw_without_saving_advice(self) -> None:
        self.started, self.release = threading.Event(), threading.Event()
        self.service.deadline = 1
        attempt_id = (await self.score()).json()["requestId"]
        response = await self.advice(attempt_id)
        self.assertEqual(response.status_code, 504)
        self.assertTrue(self.started.is_set())
        self.release.set()
        folder = self.directory / attempt_id / "advice" / response.json()["requestId"]
        for _ in range(100):
            if (folder / "round-1-tutor-late.json").exists():
                break
            await asyncio.sleep(0.01)
        self.assertTrue((folder / "round-1-tutor-raw.json").exists())
        self.assertTrue((folder / "round-1-tutor-late.json").exists())
        self.assertIsNone(self.store.get(attempt_id).advice)
        self.assertEqual(len(self.calls), 1)

    async def test_deterministic_action_and_citation_boundaries(self) -> None:
        attempt_id = (await self.score()).json()["requestId"]
        evidence = self.store.get(attempt_id).evidence()
        for proposal in (repeat(81), {**repeat(), "evidence": [{"metric": "hitCount", "value": 47}] * 2},
                         {"action": "slow_down", "targetBpm": 70, "evidence": [{"metric": "earlyCount", "value": 0}]}):
            self.assertFalse(check_proposal(proposal, evidence)["passed"])
        proposal = {"action": "slow_down", "targetBpm": 40, "evidence": [{"metric": "missCount", "value": 1}]}
        self.assertTrue(check_proposal(proposal, {**evidence, "bpm": 45})["passed"])
        self.assertFalse(check_proposal(proposal, {**evidence, "bpm": 40})["passed"])
        self.assertTrue(check_proposal(repeat(40), {**evidence, "bpm": 40}, self.store.get(attempt_id).timing())["passed"])
