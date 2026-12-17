"""SQLite practice records. MCP gets read-only connections; only the Host writes."""
from __future__ import annotations

import json
import re
import sqlite3
import uuid
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, cast

from contracts.models import Advice, AttemptEvidence, AttemptTiming, AttemptTimingEvent, EventTiming, PracticeAttempt, PracticeFeedback, ScoreRequest, ScoreResult, ScoreSuccess
from contracts.validation import validate_contract
from server.scoring.service import validate_score_request


def valid_id(value: str) -> bool:
    return re.fullmatch(r"[0-9a-f]{32}", value) is not None


class AttemptNotFound(ValueError):
    pass


class IdempotencyConflict(ValueError):
    pass


@dataclass(frozen=True)
class StoredAttempt:
    attempt_id: str
    created_at: str
    request: ScoreRequest
    result: ScoreResult
    advice: Advice | None
    feedback: PracticeFeedback | None = None

    def success(self) -> ScoreSuccess:
        return {"version": 2, "ok": True, "requestId": self.attempt_id, "result": self.result}

    def evidence(self) -> AttemptEvidence:
        result = self.result
        evidence: AttemptEvidence = {
            "attemptId": self.attempt_id, "bpm": self.request["pattern"]["bpm"],
            "hitCount": result["hitCount"], "missCount": result["missCount"], "extraCount": result["extraCount"],
            "lateCount": sum(match["offsetMs"] > 0 for match in result["matches"]),
            "earlyCount": sum(match["offsetMs"] < 0 for match in result["matches"]),
            "meanAbsoluteOffsetMs": result["meanAbsoluteOffsetMs"],
        }
        validate_contract("AttemptEvidence", evidence)
        return evidence

    def projection(self) -> PracticeAttempt:
        result: PracticeAttempt = {
            "attemptId": self.attempt_id, "createdAt": self.created_at,
            "bpm": self.request["pattern"]["bpm"],
            "durationMs": 16 * 60000 / self.request["pattern"]["bpm"],
            "result": self.result, "advice": self.advice,
        }
        if self.feedback and self.feedback.get("rulesVersion"):
            result["feedback"] = self.feedback
        if self.feedback or self.advice:
            result["coachingStatus"] = {
                "feedback": "verified" if self.feedback and self.feedback.get("rulesVersion") else "legacy" if self.feedback else "unavailable",
                "exercise": "verified" if self.advice else "unavailable",
            }
        return result

    def timing(self) -> AttemptTiming:
        offsets = {match["patternEventIndex"]: match["offsetMs"] for match in self.result["matches"]}
        events: list[AttemptTimingEvent] = []
        for index, event in enumerate(self.request["pattern"]["events"]):
            offset = offsets.get(index)
            timing: EventTiming = "on_time"
            if offset is None:
                timing = "missed"
            elif offset < -30:
                timing = "early"
            elif offset > 30:
                timing = "late"
            events.append({"beat": event["beat"], "instrumentId": event["instrumentId"],
                           "offsetMs": round(offset, 1) if offset is not None else None, "timing": timing})
        evidence: AttemptTiming = {"attemptId": self.attempt_id, "onTimeWindowMs": 30, "events": events}
        validate_contract("AttemptTiming", evidence)
        return evidence


def _decode(row: sqlite3.Row) -> StoredAttempt:
    request = validate_score_request(json.loads(row["request_json"]))
    result = json.loads(row["result_json"])
    validate_contract("ScoreResult", result)
    advice = json.loads(row["advice_json"]) if row["advice_json"] is not None else None
    if advice is not None:
        validate_contract("Advice", advice)
    feedback = json.loads(row["feedback_json"]) if "feedback_json" in row.keys() and row["feedback_json"] is not None else None
    if feedback is not None:
        validate_contract("PracticeFeedback", feedback)
    attempt = StoredAttempt(row["attempt_id"], row["created_at"], request, result, advice, feedback)
    validate_contract("PracticeAttempt", attempt.projection())
    return attempt


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


class PracticeStore:
    def __init__(self, path: Path) -> None:
        self.path = path.resolve()

    @contextmanager
    def _connect(self, *, readonly: bool = False) -> Iterator[sqlite3.Connection]:
        target = self.path.as_uri() + "?mode=ro" if readonly else str(self.path)
        connection = sqlite3.connect(target, uri=readonly, timeout=10, isolation_level=None)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
        finally:
            connection.close()

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("BEGIN IMMEDIATE")
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            if version not in (0, 1, 2):
                raise RuntimeError("Unsupported practice database version")
            connection.execute("""CREATE TABLE IF NOT EXISTS attempts (
                attempt_id TEXT PRIMARY KEY,
                client_attempt_id TEXT UNIQUE,
                created_at TEXT NOT NULL,
                request_json TEXT NOT NULL,
                result_json TEXT NOT NULL,
                advice_json TEXT
            )""")
            if version < 2 and "feedback_json" not in {row["name"] for row in connection.execute("PRAGMA table_info(attempts)")}:
                connection.execute("ALTER TABLE attempts ADD COLUMN feedback_json TEXT")
            connection.execute("CREATE INDEX IF NOT EXISTS attempts_recent ON attempts(created_at DESC, attempt_id DESC)")
            connection.execute("PRAGMA user_version=2")
            connection.commit()

    def get(self, attempt_id: str) -> StoredAttempt:
        if not valid_id(attempt_id):
            raise AttemptNotFound("Invalid attempt ID")
        with self._connect(readonly=True) as connection:
            row = connection.execute("SELECT * FROM attempts WHERE attempt_id=?", (attempt_id,)).fetchone()
        if row is None:
            raise AttemptNotFound("Attempt not found")
        return _decode(row)

    def save_score(self, request: ScoreRequest, result: ScoreResult, client_id: str | None) -> StoredAttempt:
        validate_score_request(request)
        validate_contract("ScoreResult", result)
        if client_id is not None and not valid_id(client_id):
            raise IdempotencyConflict("Invalid idempotency key")
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if client_id is not None:
                row = connection.execute("SELECT * FROM attempts WHERE client_attempt_id=?", (client_id,)).fetchone()
                if row is not None:
                    saved = _decode(row)
                    # Parsed JSON values: numeric 1 and 1.0 compare equal; array order matters.
                    if saved.request != request:
                        raise IdempotencyConflict("Idempotency key reused with different content")
                    connection.commit()
                    return saved
            attempt_id = uuid.uuid4().hex
            created_at = datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
            connection.execute("""INSERT INTO attempts
                (attempt_id, client_attempt_id, created_at, request_json, result_json)
                VALUES (?, ?, ?, ?, ?)""", (attempt_id, client_id, created_at, _json(request), _json(result)))
            connection.commit()
        return StoredAttempt(attempt_id, created_at, request, result, None)

    def save_advice(self, attempt_id: str, advice: Advice) -> Advice:
        validate_contract("Advice", advice)
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute("SELECT advice_json FROM attempts WHERE attempt_id=?", (attempt_id,)).fetchone()
            if row is None:
                raise AttemptNotFound("Attempt not found")
            if row["advice_json"] is not None:
                saved = json.loads(row["advice_json"])
                validate_contract("Advice", saved)
                connection.commit()
                return cast(Advice, saved)
            connection.execute("UPDATE attempts SET advice_json=? WHERE attempt_id=?", (_json(advice), attempt_id))
            connection.commit()
        return advice

    def save_review(self, attempt_id: str, feedback: PracticeFeedback, advice: Advice | None) -> StoredAttempt:
        validate_contract("PracticeFeedback", feedback)
        if advice is not None:
            validate_contract("Advice", advice)
        with self._connect() as connection:
            row = connection.execute("""UPDATE attempts SET feedback_json=COALESCE(feedback_json, ?),
                advice_json=COALESCE(advice_json, ?) WHERE attempt_id=? RETURNING *""",
                (_json(feedback), _json(advice) if advice is not None else None, attempt_id)).fetchone()
        if row is None:
            raise AttemptNotFound("Attempt not found")
        return _decode(row)

    def recent(self) -> list[PracticeAttempt]:
        with self._connect(readonly=True) as connection:
            rows = connection.execute("SELECT * FROM attempts ORDER BY created_at DESC, attempt_id DESC LIMIT 20").fetchall()
        return [_decode(row).projection() for row in rows]
