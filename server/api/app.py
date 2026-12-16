"""Single HTTP entry: validated request -> real C module -> deterministic D tool."""
from __future__ import annotations

import asyncio
import json
import math
import os
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncIterator, cast

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from jsonschema.exceptions import ValidationError

from contracts.models import GeneratePractice, PlannerCandidate, PlannerResult, PracticeRequest, ValidatePractice
from contracts.validation import validate_contract
from server.api.responses import inspect_response
from server.api.generation_validation import verify_generation
from server.api.practice import register_practice
from server.advice import AdviceService
from server.api.chat import register_chat
from server.planner.service import TransportFunc
from server.api.interpretation import load_source, register_interpretation
from server.planner.interpretation import InterpretPractice, interpret_practice
from server.data.options import ROOT, get_practice_options
from server.planner import PlannerError, generate_practice
from server.records import record_directory, saved_model_text, write_record
from server.practice_store import PracticeStore
from server.verifier.service import validate_practice

STATUS = {'INVALID_REQUEST': 400, 'LLM_OUTPUT_INVALID': 422, 'VALIDATION_FAILED': 422,
          'LLM_UNAVAILABLE': 503, 'LLM_TIMEOUT': 504, 'INTERNAL_ERROR': 500}
MESSAGES = {'INVALID_REQUEST': '請求格式或練習條件無效。', 'LLM_OUTPUT_INVALID': '模型回應格式無效，請重試。',
            'VALIDATION_FAILED': '生成內容未通過確定性檢查，請重試。', 'LLM_UNAVAILABLE': '模型服務目前不可用，請稍後重試。',
            'LLM_TIMEOUT': '模型處理逾時，請手動重試。', 'INTERNAL_ERROR': '服務無法完成請求。'}


def positive_seconds(name: str, default: str) -> float:
    value = float(os.environ.get(name, default))
    if not math.isfinite(value) or value <= 0:
        raise ValueError(f'{name} must be positive and finite')
    return value


def create_app(*, planner: GeneratePractice = generate_practice,
               verifier: ValidatePractice = validate_practice,
               records_dir: Path | None = None, timeout: float | None = None,
               interpreter: InterpretPractice = interpret_practice, chat_transport: TransportFunc | None = None,
               advice_transport: TransportFunc | None = None, advice_timeout: float | None = None,
               mcp_timeout: float = 10) -> FastAPI:
    load_dotenv(ROOT / '.env', override=False)
    # Explicit provider selection avoids C's credential-dependent auto selection.
    os.environ.setdefault('SYNQIT_LLM_PROVIDER', 'openrouter')
    model_timeout = positive_seconds('SYNQIT_LLM_TIMEOUT', os.environ.get('SYNQIT_TIMEOUT_SECONDS', '30'))
    deadline = timeout if timeout is not None else positive_seconds('SYNQIT_GENERATION_TIMEOUT', '130')
    if not math.isfinite(deadline) or deadline <= 0:
        raise ValueError('Generation deadline must be positive and finite')
    destination = records_dir if records_dir is not None else Path(os.environ.get('SYNQIT_RAW_RECORD_DIR') or ROOT / 'evaluation/records')
    advice_deadline = advice_timeout if advice_timeout is not None else positive_seconds('SYNQIT_ADVICE_TIMEOUT', '180')
    if any(not math.isfinite(value) or value <= 0 for value in (advice_deadline, mcp_timeout)):
        raise ValueError('Advice and MCP deadlines must be positive and finite')
    store = PracticeStore(destination / 'practice.sqlite3')
    advice_service = AdviceService(store, destination, transport=advice_transport, deadline=advice_deadline,
                                   mcp_timeout=mcp_timeout, model_timeout=model_timeout)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        await asyncio.to_thread(store.initialize)
        try:
            yield
        finally:
            await advice_service.close()

    app = FastAPI(title='SYNQit Practice API', lifespan=lifespan)
    app.state.practice_store = store
    app.state.advice_service = advice_service
    pending: set[asyncio.Task[PlannerResult]] = set()

    def failure(code: str, request_id: str, client_id: str | None = None, validation: object = None) -> JSONResponse:
        body: dict[str, object] = {'version': 2, 'ok': False, 'requestId': request_id,
                                  'error': {'code': code, 'message': MESSAGES[code]}}
        if client_id is not None:
            body['clientRequestId'] = client_id
        if code == 'VALIDATION_FAILED':
            cast(dict[str, object], body['error'])['validation'] = validation
        validate_contract('ApiFailure', body)
        return JSONResponse(body, status_code=STATUS[code])

    register_interpretation(app, interpreter, destination, deadline, failure)
    register_chat(app, destination, deadline, verifier, failure, chat_transport)
    register_practice(app, store, advice_service, failure)

    @app.get('/api/practice-responses/{request_id}')
    async def response_inspection(request_id: str) -> JSONResponse:
        try:
            return JSONResponse(inspect_response(destination, request_id))
        except (FileNotFoundError, ValueError, ValidationError):
            return failure('INVALID_REQUEST', request_id if len(request_id) <= 128 else uuid.uuid4().hex)
        except Exception:
            return failure('INTERNAL_ERROR', uuid.uuid4().hex)

    @app.get('/api/practice-options')
    async def options() -> JSONResponse:
        try:
            return JSONResponse(get_practice_options())
        except Exception:
            return failure('INTERNAL_ERROR', uuid.uuid4().hex)

    async def run_generation(http_request: Request, *, verify: bool) -> JSONResponse:
        request_id = uuid.uuid4().hex
        client_id: str | None = None
        try:
            value: object = json.loads(await http_request.body())
            if isinstance(value, dict):
                possible_id = value.get('clientRequestId')
                if isinstance(possible_id, str) and 1 <= len(possible_id) <= 128:
                    client_id = possible_id
            validate_contract('PracticeRequest', value)
            request = cast(PracticeRequest, value)
        except (ValueError, UnicodeError, ValidationError):
            return failure('INVALID_REQUEST', request_id, client_id)
        try:
            opts = get_practice_options()
        except Exception:
            return failure('INTERNAL_ERROR', request_id, client_id)
        try:
            required = next(item['requiredInstrument'] for item in opts['focuses'] if item['id'] == request['focus'])
            if required not in request['allowedInstruments']:
                return failure('INVALID_REQUEST', request_id, client_id)
        except (ValueError, UnicodeError, ValidationError):
            return failure('INVALID_REQUEST', request_id, client_id)
        except Exception:
            return failure('INTERNAL_ERROR', request_id, client_id)

        source: dict[str, object] = {}
        source_id = http_request.headers.get('X-SYNQit-Interpretation-Id')
        if source_id is not None:
            try:
                source = load_source(destination, source_id, request)
            except (ValueError, ValidationError):
                return failure('INVALID_REQUEST', request_id, client_id)
            except Exception:
                return failure('INTERNAL_ERROR', request_id, client_id)

        directory = destination / request_id
        started = time.monotonic()
        token = record_directory.set(directory)
        try:
            write_record(directory, 'request', {'requestId': request_id, 'request': request,
                         'timestamp': datetime.now(timezone.utc).isoformat(), 'contractVersion': 2, 'verificationMode': 'enforced' if verify else 'skipped', **source})
            task = asyncio.create_task(planner(request))
            pending.add(task)
            task.add_done_callback(pending.discard)
            try:
                result = await asyncio.wait_for(asyncio.shield(task), deadline)
            except (TimeoutError, asyncio.CancelledError) as interrupted:
                # to_thread cannot terminate the provider call. Keep evidence, never deliver a late success.
                def late(completed: asyncio.Task[PlannerResult]) -> None:
                    try:
                        outcome: object = completed.result()
                        write_record(directory, 'late-result', {'status': 'late_not_delivered', 'result': outcome})
                    except BaseException:
                        try:
                            write_record(directory, 'late-error', {'status': 'late_error_not_delivered'})
                        except OSError:
                            pass
                task.add_done_callback(late)
                if isinstance(interrupted, asyncio.CancelledError):
                    write_record(directory, 'outcome', {'requestId': request_id, 'status': 'request_cancelled',
                                 'elapsedMs': (time.monotonic() - started) * 1000})
                raise
            # A separate B snapshot guarantees parsed evidence exists before invoking D.
            write_record(directory, 'candidate', result)
            if not verify:
                body_experiment = {'version': 2, 'ok': True, 'requestId': request_id,
                                   'clientRequestId': request['clientRequestId'], 'request': request,
                                   'generation': result['generation'],
                                   'candidateJson': json.dumps(result['candidate'], ensure_ascii=False),
                                   'verification': {'status': 'skipped'}}
                raw_model_text = saved_model_text(directory)
                if raw_model_text is not None:
                    body_experiment['rawModelText'] = raw_model_text
                validate_contract('ExperimentalGenerationSuccess', body_experiment)
                write_record(directory, 'outcome', {'requestId': request_id, 'status': 200,
                             'verification': {'status': 'skipped'}, 'elapsedMs': (time.monotonic() - started) * 1000})
                return JSONResponse(body_experiment)
            checked, validation, added = verify_generation(request, result['candidate'], verifier, directory)
            if not validation['passed']:
                response = failure('VALIDATION_FAILED', request_id, client_id, validation)
            else:
                candidate = cast(PlannerCandidate, checked)
                body = {'version': 2, 'ok': True, 'requestId': request_id, 'clientRequestId': request['clientRequestId'],
                        'request': request, 'pattern': candidate['pattern'], 'explanation': candidate['explanation'],
                        'generation': result['generation'], 'validation': validation}
                if added:
                    body['repair'] = {'addedEventCount': added}
                validate_contract('GenerationSuccess', body)
                response = JSONResponse(body)
            write_record(directory, 'outcome', {'requestId': request_id, 'status': response.status_code,
                         'validation': validation, 'elapsedMs': (time.monotonic() - started) * 1000})
            return response
        except (PlannerError, TimeoutError) as exc:
            code: str = exc.code if isinstance(exc, PlannerError) else 'LLM_TIMEOUT'
            try:
                write_record(directory, 'outcome', {'requestId': request_id, 'errorCode': code,
                             'generation': exc.generation if isinstance(exc, PlannerError) else None,
                             'elapsedMs': (time.monotonic() - started) * 1000})
            except Exception:
                code = 'INTERNAL_ERROR'
            return failure(code, request_id, client_id)
        except Exception:
            try:
                write_record(directory, 'internal-error', {'requestId': request_id, 'errorCode': 'INTERNAL_ERROR',
                             'elapsedMs': (time.monotonic() - started) * 1000})
            except OSError:
                pass
            return failure('INTERNAL_ERROR', request_id, client_id)
        finally:
            record_directory.reset(token)

    @app.post('/api/generate-practice')
    async def generate(http_request: Request) -> JSONResponse:
        return await run_generation(http_request, verify=True)

    @app.post('/api/generate-practice-experiment')
    async def generate_experiment(http_request: Request) -> JSONResponse:
        return await run_generation(http_request, verify=False)

    return app
