"""Practice HTTP routes: validate first, persist before returning success."""
from __future__ import annotations

import asyncio
import json
import uuid
from typing import Callable, cast

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from jsonschema.exceptions import ValidationError

from contracts.models import PracticeAdviceRequest, PracticeAdviceSuccess, PracticeAttemptsSuccess
from contracts.validation import validate_contract
from server.coaching import options
from server.advice import AdviceError, AdviceService, coaching_exercise, score_focus
from server.practice_store import AttemptNotFound, IdempotencyConflict, PracticeStore, valid_id
from server.scoring.service import score_performance, validate_score_request

Failure = Callable[[str, str, str | None, object], JSONResponse]


def register_practice(app: FastAPI, store: PracticeStore, advice_service: AdviceService, failure: Failure) -> None:
    @app.post("/api/score")
    async def score(http_request: Request) -> JSONResponse:
        request_id = uuid.uuid4().hex
        client_id = http_request.headers.get("X-SYNQit-Attempt-Id")
        try:
            if client_id is not None and (not valid_id(client_id) or len(http_request.headers.getlist("X-SYNQit-Attempt-Id")) != 1):
                raise ValueError("Invalid idempotency header")
            request = validate_score_request(json.loads(await http_request.body()))
        except (ValueError, UnicodeError, ValidationError):
            return failure("INVALID_REQUEST", request_id, None, None)
        try:
            result = await asyncio.to_thread(score_performance, request["pattern"], request["performance"], request["options"])
            saved = await asyncio.to_thread(store.save_score, request, result, client_id)
            body = saved.success()
            body["coaching"] = options(saved, saved.timing())[0]
            exercise = coaching_exercise(saved, body["coaching"])
            if exercise is not None:
                body["coachingExercise"] = exercise
            body["coachingStatus"] = {"feedback": "score", "exercise": "score" if exercise else "unavailable"}
            focus = score_focus(saved)
            if focus is not None:
                body["focusedAdvice"] = focus
            validate_contract("ScoreSuccess", body)
            return JSONResponse(body)
        except IdempotencyConflict:
            return failure("INVALID_REQUEST", request_id, None, None)
        except Exception:
            return failure("INTERNAL_ERROR", request_id, None, None)

    @app.post("/api/practice-advice")
    async def advice(http_request: Request) -> JSONResponse:
        request_id = uuid.uuid4().hex
        try:
            value = json.loads(await http_request.body())
            validate_contract("PracticeAdviceRequest", value)
            request = cast(PracticeAdviceRequest, value)
        except (ValueError, UnicodeError, ValidationError):
            return failure("INVALID_REQUEST", request_id, None, None)
        try:
            attempt = await asyncio.to_thread(store.get, request["attemptId"])
            checked = await advice_service.get(attempt, request_id)
            body: PracticeAdviceSuccess = {"version": 2, "ok": True, "requestId": request_id,
                                          "attemptId": attempt.attempt_id}
            exercise = checked.advice if checked.feedback and checked.feedback.get("rulesVersion") else checked.advice or score_focus(attempt)
            if exercise is not None:
                body["advice"] = exercise
            if checked.feedback is not None:
                body["feedback"] = checked.feedback
            body["coachingStatus"] = {
                "feedback": "verified" if checked.feedback and checked.feedback.get("rulesVersion") else "legacy" if checked.feedback else "unavailable",
                "exercise": "score" if exercise and exercise.get("source") else "verified" if exercise else "unavailable",
            }
            validate_contract("PracticeAdviceSuccess", body)
            return JSONResponse(body)
        except AttemptNotFound:
            return failure("INVALID_REQUEST", request_id, None, None)
        except AdviceError as exc:
            return failure(exc.code, request_id, None, exc.validation)
        except Exception:
            return failure("INTERNAL_ERROR", request_id, None, None)

    @app.get("/api/practice-attempts")
    async def attempts() -> JSONResponse:
        request_id = uuid.uuid4().hex
        try:
            body: PracticeAttemptsSuccess = {"version": 2, "ok": True, "requestId": request_id,
                                            "attempts": await asyncio.to_thread(store.recent)}
            validate_contract("PracticeAttemptsSuccess", body)
            return JSONResponse(body)
        except Exception:
            return failure("INTERNAL_ERROR", request_id, None, None)
