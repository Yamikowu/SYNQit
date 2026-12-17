"""Real official SDK Client/Server subprocess tests; no models or external network."""
from __future__ import annotations

import copy
import json
import sys
import tempfile
import unittest
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator, cast

from mcp import Client, MCPError, StdioServerParameters
from mcp.types import TextContent, TextResourceContents

from contracts.models import ScoreRequest
from contracts.validation import validate_contract
from server.practice_store import PracticeStore
from server.scoring.service import score_performance

ROOT = Path(__file__).resolve().parents[2]


class McpTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.store = PracticeStore(Path(self.temp.name) / "practice.sqlite3")
        self.store.initialize()
        self.request = cast(ScoreRequest, json.loads((ROOT / "contracts/examples/score-request.json").read_text()))
        result = score_performance(self.request["pattern"], self.request["performance"], self.request["options"])
        self.attempt = self.store.save_score(self.request, result, None)

    @asynccontextmanager
    async def session(self) -> AsyncIterator[Client]:
        parameters = StdioServerParameters(command=sys.executable,
            args=["-m", "server.mcp", "--database", str(self.store.path)], cwd=ROOT)
        async with Client(parameters, read_timeout_seconds=10) as client:
            yield client

    async def test_inventory_and_prompts(self) -> None:
        async with self.session() as client:
            tools = (await client.list_tools()).tools
            self.assertEqual({tool.name for tool in tools}, {
                "score_performance", "get_attempt_evidence", "get_attempt_timing",
                "get_attempt_evidence_and_timing", "validate_practice",
            })
            for tool in tools:
                self.assertIsNotNone(tool.annotations)
                if tool.annotations is not None:
                    self.assertTrue(tool.annotations.read_only_hint)
                    self.assertFalse(tool.annotations.destructive_hint)
            self.assertIn("synqit://practice/rules", {str(resource.uri) for resource in (await client.list_resources()).resources})
            templates = (await client.list_resource_templates()).resource_templates
            self.assertIn("synqit://practice/attempts/{attemptId}", {template.uri_template for template in templates})
            self.assertEqual({prompt.name for prompt in (await client.list_prompts()).prompts}, {"practice_tutor", "practice_verifier"})
            for name in ("practice_tutor", "practice_verifier"):
                prompt = await client.get_prompt(name)
                self.assertTrue(prompt.messages)
                self.assertIsInstance(prompt.messages[0].content, TextContent)
                self.assertIn("JSON", cast(TextContent, prompt.messages[0].content).text)

    async def test_score_and_resources_match_saved_evidence_without_writes(self) -> None:
        before = self.store.recent()
        async with self.session() as client:
            scored = await client.call_tool("score_performance", {"request": self.request})
            self.assertFalse(scored.is_error)
            self.assertEqual(scored.structured_content, self.attempt.result)
            validate_contract("ScoreResult", scored.structured_content)
            evidence = await client.call_tool("get_attempt_evidence", {"attemptId": self.attempt.attempt_id})
            self.assertFalse(evidence.is_error)
            self.assertEqual(evidence.structured_content, self.attempt.evidence())
            timing = await client.call_tool("get_attempt_timing", {"attemptId": self.attempt.attempt_id})
            self.assertFalse(timing.is_error)
            self.assertEqual(timing.structured_content, self.attempt.timing())
            validate_contract("AttemptTiming", timing.structured_content)
            combined = await client.call_tool("get_attempt_evidence_and_timing", {"attemptId": self.attempt.attempt_id})
            self.assertFalse(combined.is_error)
            self.assertEqual(combined.structured_content, {"evidence": evidence.structured_content, "timing": timing.structured_content})
            self.assertEqual(self.attempt.timing()["events"][0], {
                "beat": 0, "instrumentId": "kick", "offsetMs": 20, "timing": "on_time"})
            self.assertEqual(self.attempt.timing()["events"][47]["timing"], "missed")
            resource = await client.read_resource("synqit://practice/attempts/" + self.attempt.attempt_id)
            self.assertEqual(json.loads(cast(TextResourceContents, resource.contents[0]).text), evidence.structured_content)
            rules = await client.read_resource("synqit://practice/rules")
            self.assertEqual(cast(TextResourceContents, rules.contents[0]).text, (ROOT / "contracts/RULES.md").read_text())
            empty = await client.call_tool("score_performance", {"request": {**self.request, "performance": []}})
            self.assertIsNone(cast(dict[str, object], empty.structured_content)["meanAbsoluteOffsetMs"])
        self.assertEqual(self.store.recent(), before)

    async def test_missing_ids_and_invalid_requests_are_errors(self) -> None:
        async with self.session() as client:
            for tool in ("get_attempt_evidence", "get_attempt_evidence_and_timing"):
                for arguments in ({}, {"attemptId": "../secret"}, {"attemptId": "f" * 32}):
                    result = await client.call_tool(tool, arguments)
                    self.assertTrue(result.is_error)
                    self.assertIsNone(result.structured_content)
            result = await client.call_tool("score_performance", {"request": {**self.request, "options": {"hitWindowMs": 0}}})
            self.assertTrue(result.is_error)
            with self.assertRaises(MCPError):
                await client.read_resource("synqit://practice/attempts/" + "f" * 32)

    async def test_historical_v1_01_v1_02_and_controlled_focus(self) -> None:
        names = [
            "raw_20261029T071354Z_batch-baseline-beginner-offbeat_hihat_planner-v2.0-baseline.json",
            "raw_20261029T071414Z_batch-baseline-beginner-kick_coordination_planner-v2.0-baseline.json",
            "raw_20261029T071611Z_batch-1-strict-beginner-kick_coordination_planner-v2.1-strict.json",
        ]
        async with self.session() as client:
            for index, name in enumerate(names):
                path = ROOT / "evaluation/records" / name
                original = path.read_bytes()
                record = json.loads(original)
                result = await client.call_tool("validate_practice", {"request": record["request"], "candidate": record["parsedCandidate"]})
                self.assertFalse(result.is_error)
                validation = cast(dict[str, object], result.structured_content)
                validate_contract("ValidationResult", validation)
                self.assertEqual(validation["passed"], index == 2)
                if index < 2:
                    self.assertEqual(cast(list[dict[str, object]], validation["errors"])[0]["code"], "SCHEMA_INVALID")
                self.assertEqual(path.read_bytes(), original)
            request = json.loads((ROOT / "contracts/examples/practice-request.json").read_text())
            candidate = json.loads((ROOT / "contracts/examples/invalid-focus.json").read_text())
            result = await client.call_tool("validate_practice", {"request": request, "candidate": candidate})
            validation = cast(dict[str, object], result.structured_content)
            self.assertIn("FOCUS_REQUIREMENT_MISSING", {item["code"] for item in cast(list[dict[str, object]], validation["errors"])})

    async def test_evidence_counts_strict_signs_and_null_mean(self) -> None:
        request = copy.deepcopy(self.request)
        request["pattern"]["events"] = [{"beat": beat, "instrumentId": "kick", "velocity": 100} for beat in (1, 2, 3)]
        request["pattern"]["bpm"] = 60
        request["performance"] = [{"instrumentId": "kick", "timeMs": time} for time in (980, 2000, 3020)]
        result = score_performance(request["pattern"], request["performance"], request["options"])
        signed = self.store.save_score(request, result, None)
        request["performance"] = []
        empty = self.store.save_score(request, score_performance(request["pattern"], [], request["options"]), None)
        async with self.session() as client:
            result_signed = await client.call_tool("get_attempt_evidence", {"attemptId": signed.attempt_id})
            evidence = cast(dict[str, object], result_signed.structured_content)
            self.assertEqual((evidence["lateCount"], evidence["earlyCount"], evidence["hitCount"]), (1, 1, 3))
            result_empty = await client.call_tool("get_attempt_evidence", {"attemptId": empty.attempt_id})
            self.assertIsNone(cast(dict[str, object], result_empty.structured_content)["meanAbsoluteOffsetMs"])
