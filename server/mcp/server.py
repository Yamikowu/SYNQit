"""MCP wrappers around the shared scoring, evidence and generation-rule functions."""
from __future__ import annotations

import json
from pathlib import Path
from typing import cast

from jsonschema.exceptions import ValidationError
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ResourceError, ToolError
from mcp.types import ToolAnnotations

from contracts.models import AttemptEvidence, AttemptTiming, PracticeRequest, ScoreResult
from contracts.validation import validate_contract
from server.mcp.prompts import TUTOR, VERIFIER
from server.practice_store import AttemptNotFound, PracticeStore
from server.scoring.service import score_performance, validate_score_request
from server.verifier.service import validate_practice

ROOT = Path(__file__).resolve().parents[2]


def create_mcp_server(database: Path) -> MCPServer:
    server = MCPServer("SYNQit practice evidence", version="1.0", log_level="WARNING")
    store = PracticeStore(database)
    readonly = ToolAnnotations(read_only_hint=True, destructive_hint=False, idempotent_hint=True, open_world_hint=False)

    @server.tool(name="score_performance", annotations=readonly)
    def score(request: dict[str, object]) -> ScoreResult:
        """Score a performance without saving anything. Original event indices are preserved."""
        try:
            checked = validate_score_request(request)
        except (ValueError, ValidationError) as exc:
            raise ToolError("Invalid score request") from exc
        return score_performance(checked["pattern"], checked["performance"], checked["options"])

    def evidence(attempt_id: str) -> AttemptEvidence:
        return store.get(attempt_id).evidence()

    @server.tool(name="get_attempt_evidence", annotations=readonly)
    def get_evidence(attemptId: str) -> AttemptEvidence:
        """Read measured evidence for a saved attempt; attemptId is a controlled hex UUID."""
        try:
            return evidence(attemptId)
        except AttemptNotFound as exc:
            raise ToolError("Attempt not found or invalid ID") from exc

    @server.tool(name="get_attempt_timing", annotations=readonly)
    def get_timing(attemptId: str) -> AttemptTiming:
        """Read each expected hit in original index order, with signed offset and timing class."""
        try:
            return store.get(attemptId).timing()
        except AttemptNotFound as exc:
            raise ToolError("Attempt not found or invalid ID") from exc

    @server.tool(name="get_attempt_evidence_and_timing", annotations=readonly)
    def get_evidence_and_timing(attemptId: str) -> dict[str, object]:
        """Return the summary evidence and per-hit timing from one saved attempt."""
        try:
            attempt = store.get(attemptId)
        except AttemptNotFound as exc:
            raise ToolError("Attempt not found or invalid ID") from exc
        return {"evidence": attempt.evidence(), "timing": attempt.timing()}

    @server.tool(name="validate_practice", annotations=readonly)
    def validate(request: dict[str, object], candidate: object) -> dict[str, object]:
        """Recheck a candidate using existing generation rules, without modifying it."""
        try:
            validate_contract("PracticeRequest", request)
        except ValidationError as exc:
            raise ToolError("Invalid practice request") from exc
        result = validate_practice(cast(PracticeRequest, request), candidate)
        validate_contract("ValidationResult", result)
        # A union return annotation makes the SDK wrap the object in {result: ...}.
        # Publish a JSON object so the wire remains the shared ValidationResult itself.
        return dict(result)

    @server.resource("synqit://practice/rules", mime_type="text/markdown")
    def rules() -> str:
        return (ROOT / "contracts/RULES.md").read_text(encoding="utf-8")

    @server.resource("synqit://practice/attempts/{attemptId}", mime_type="application/json")
    def attempt_resource(attemptId: str) -> str:
        try:
            return json.dumps(evidence(attemptId), ensure_ascii=False, allow_nan=False)
        except AttemptNotFound as exc:
            raise ResourceError("Attempt not found or invalid ID") from exc

    @server.prompt(name="practice_tutor")
    def tutor() -> str:
        return TUTOR

    @server.prompt(name="practice_verifier")
    def verifier() -> str:
        return VERIFIER

    return server
