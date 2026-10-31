"""Interpretation route and provenance: no changes to existing generation envelopes."""
from __future__ import annotations

import asyncio
import json
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, cast

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from jsonschema.exceptions import ValidationError

from contracts.models import InterpretationRequest, InterpretationResult, InterpretationSuccess, PracticeRequest
from contracts.validation import validate_contract
from server.data.options import get_practice_options
from server.planner import PlannerError
from server.planner.interpretation import FIELDS, InterpretPractice, InterpretationModelResult
from server.records import record_directory, write_record


def compatible(request: PracticeRequest) -> bool:
    required = next(item['requiredInstrument'] for item in get_practice_options()['focuses'] if item['id'] == request['focus'])
    return required in request['allowedInstruments']


def resolve_interpretation(request: InterpretationRequest, result: InterpretationModelResult) -> InterpretationResult:
    extraction = result['extraction']
    validate_contract('InterpretationExtraction', extraction)
    if extraction['issues']:
        return {'status': 'needs_revision', 'issues': extraction['issues']}
    fields = dict(extraction['conditions'])
    resolved = cast(PracticeRequest, {**request['defaults'], **fields})
    validate_contract('PracticeRequest', resolved)
    if not compatible(resolved):
        return {'status': 'needs_revision', 'issues': [{'kind': 'conflict', 'message': '可用鼓聲未包含練習重點所需的樂器；請修改文字或預設條件後重送。'}]}
    return {'status': 'ready', 'resolvedRequest': resolved,
            'defaultedFields': [field for field in FIELDS if field not in fields]}


def load_source(destination: Path, source_id: str, confirmed: PracticeRequest) -> dict[str, object]:
    if re.fullmatch(r'[0-9a-f]{32}', source_id) is None:
        raise ValueError('Invalid interpretation identifier')
    try:
        source = json.loads((destination / source_id / 'interpretation-response.json').read_text(encoding='utf-8'))
    except FileNotFoundError as exc:
        raise ValueError('Unknown interpretation identifier') from exc
    validate_contract('InterpretationSuccess', source)
    if source['requestId'] != source_id or source['interpretation']['status'] != 'ready':
        raise ValueError('Interpretation is not ready')
    interpreted = source['interpretation']['resolvedRequest']
    changed_fields = [
        field for field in FIELDS if (
            sorted(confirmed['allowedInstruments']) != sorted(interpreted['allowedInstruments'])
            if field == 'allowedInstruments' else dict(confirmed)[field] != interpreted[field]
        )
    ]
    return {'interpretationId': source_id, 'interpretedRequest': interpreted,
            'confirmedRequest': confirmed, 'changedFields': changed_fields}


def register_interpretation(
    app: FastAPI, interpreter: InterpretPractice, destination: Path, deadline: float,
    failure: Callable[[str, str, str | None], JSONResponse],
) -> None:
    pending: set[asyncio.Task[InterpretationModelResult]] = set()

    @app.post('/api/interpret-practice')
    async def interpret(http_request: Request) -> JSONResponse:
        request_id = uuid.uuid4().hex
        client_id: str | None = None
        original_text: object = None
        try:
            value = json.loads(await http_request.body())
            if isinstance(value, dict):
                original_text = value.get('inputText')
                potential = value.get('clientRequestId')
                if isinstance(potential, str) and 1 <= len(potential) <= 128:
                    client_id = potential
                if isinstance(value.get('inputText'), str):
                    value['inputText'] = value['inputText'].strip()
            validate_contract('InterpretationRequest', value)
            request = cast(InterpretationRequest, value)
            if client_id != request['defaults']['clientRequestId']:
                return failure('INVALID_REQUEST', request_id, client_id)
        except (ValueError, UnicodeError, ValidationError):
            return failure('INVALID_REQUEST', request_id, client_id)
        except Exception:
            return failure('INTERNAL_ERROR', request_id, client_id)
        try:
            if not compatible(request['defaults']):
                return failure('INVALID_REQUEST', request_id, client_id)
        except Exception:
            return failure('INTERNAL_ERROR', request_id, client_id)
        directory = destination / request_id
        started = time.monotonic()
        token = record_directory.set(directory)
        try:
            write_record(directory, 'interpretation-request', {'stage': 'interpretation', 'requestId': request_id,
                         'contractVersion': 2, 'timestamp': datetime.now(timezone.utc).isoformat(), 'originalInputText': original_text, 'request': request})
            task = asyncio.create_task(interpreter(request))
            pending.add(task)
            task.add_done_callback(pending.discard)
            try:
                result = await asyncio.wait_for(asyncio.shield(task), deadline)
            except (TimeoutError, asyncio.CancelledError):
                def late(completed: asyncio.Task[InterpretationModelResult]) -> None:
                    try:
                        write_record(directory, 'interpretation-late', {'status': 'late_not_delivered', 'result': completed.result()})
                    except BaseException:
                        try:
                            write_record(directory, 'interpretation-late-error', {'status': 'late_error_not_delivered'})
                        except OSError:
                            pass
                task.add_done_callback(late)
                raise
            write_record(directory, 'interpretation-extraction', result)
            try:
                validate_contract('InterpretationExtraction', result['extraction'])
            except ValidationError as exc:
                raise PlannerError('LLM_OUTPUT_INVALID', '解讀結構無效。', generation=result['generation']) from exc
            interpretation = resolve_interpretation(request, result)
            body: InterpretationSuccess = {'version': 2, 'ok': True, 'requestId': request_id,
                    'clientRequestId': request['clientRequestId'], 'inputText': request['inputText'],
                    'defaults': request['defaults'], 'generation': result['generation'], 'interpretation': interpretation}
            validate_contract('InterpretationSuccess', body)
            write_record(directory, 'interpretation-outcome', {'elapsedMs': (time.monotonic() - started) * 1000,
                         'status': interpretation['status'], 'requestId': request_id})
            write_record(directory, 'interpretation-response', body)
            return JSONResponse(body)
        except (PlannerError, TimeoutError) as exc:
            code: str = exc.code if isinstance(exc, PlannerError) else 'LLM_TIMEOUT'
            try:
                write_record(directory, 'interpretation-error', {'errorCode': code, 'requestId': request_id,
                             'elapsedMs': (time.monotonic() - started) * 1000})
            except Exception:
                code = 'INTERNAL_ERROR'
            return failure(code, request_id, client_id)
        except Exception:
            try:
                write_record(directory, 'interpretation-internal-error', {'errorCode': 'INTERNAL_ERROR', 'requestId': request_id,
                             'elapsedMs': (time.monotonic() - started) * 1000})
            except OSError:
                pass
            return failure('INTERNAL_ERROR', request_id, client_id)
        finally:
            record_directory.reset(token)
