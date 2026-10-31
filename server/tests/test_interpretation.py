"""Interpretation contract/pipeline tests; injected outputs are not model evidence."""
from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from typing import cast

from fastapi import FastAPI
import httpx

from contracts.models import GenerationMetadata, InterpretationExtraction, InterpretationRequest, PlannerResult, PracticeRequest
from contracts.validation import validate_contract
from server.api.app import create_app
from server.data.options import ROOT
from server.planner import PlannerError
from server.planner.interpretation import InterpretationModelResult, interpret_practice
from server.records import record_directory

GENERATION: GenerationMetadata = {'provider': 'test', 'model': 'explicit-substitute', 'promptVersion': 'interpretation-test'}


class InterpretationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.request: InterpretationRequest = json.loads((ROOT / 'contracts/examples/interpretation-request.json').read_text(encoding='utf-8'))
        self.extraction: InterpretationExtraction = {'conditions': {'style': 'funk', 'difficulty': 'beginner', 'targetBpm': 80, 'focus': 'offbeat_hihat'}, 'issues': []}
        self.calls = 0
        self.generated = 0

    async def interpreter(self, request: InterpretationRequest) -> InterpretationModelResult:
        self.calls += 1
        return {'extraction': self.extraction, 'generation': GENERATION}

    async def planner(self, request: PracticeRequest) -> PlannerResult:
        self.generated += 1
        candidate = json.loads((ROOT / 'contracts/examples/planner-candidate.json').read_text(encoding='utf-8'))
        return {'candidate': candidate, 'generation': GENERATION}

    def app(self, *, timeout: float = 1) -> FastAPI:
        return create_app(interpreter=self.interpreter, planner=self.planner, records_dir=self.directory, timeout=timeout)

    async def test_ready_preserves_defaults_and_requires_separate_generation(self) -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            response = await client.post('/api/interpret-practice', json=self.request)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        validate_contract('InterpretationSuccess', body)
        ready = body['interpretation']
        self.assertEqual(ready['resolvedRequest']['style'], 'funk')
        self.assertEqual(ready['defaultedFields'], ['allowedInstruments'])
        self.assertEqual(body['defaults']['style'], 'rock')
        self.assertEqual(self.generated, 0)
        directory = self.directory / body['requestId']
        self.assertTrue((directory / 'interpretation-extraction.json').exists())
        self.assertTrue((directory / 'interpretation-request.json').exists())

    async def test_missing_fields_fill_only_from_default_snapshot(self) -> None:
        self.extraction = {'conditions': {}, 'issues': []}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            body = (await client.post('/api/interpret-practice', json=self.request)).json()
        self.assertEqual(body['interpretation']['resolvedRequest'], self.request['defaults'])
        self.assertEqual(len(body['interpretation']['defaultedFields']), 5)

    async def test_focus_instrument_conflict_is_not_repaired(self) -> None:
        self.request['defaults']['allowedInstruments'] = ['snare']
        self.extraction = {'conditions': {'focus': 'offbeat_hihat'}, 'issues': []}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            body = (await client.post('/api/interpret-practice', json=self.request)).json()
        self.assertEqual(body['interpretation']['status'], 'needs_revision')
        self.assertEqual(body['interpretation']['issues'][0]['kind'], 'conflict')
        self.assertNotIn('resolvedRequest', body['interpretation'])

    async def test_reported_issues_block_generation_source(self) -> None:
        for kind in ('ambiguous', 'conflict', 'unsupported'):
            self.extraction = {'conditions': {}, 'issues': [{'kind': kind, 'message': '請修正需求。'}]}
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
                body = (await client.post('/api/interpret-practice', json=self.request)).json()
                self.assertEqual(body['interpretation']['status'], 'needs_revision')
                blocked = await client.post('/api/generate-practice', json=self.request['defaults'], headers={'X-SYNQit-Interpretation-Id': body['requestId']})
            self.assertEqual(blocked.status_code, 400)
        self.assertEqual(self.generated, 0)

    async def test_whitespace_oversize_invalid_defaults_and_mismatched_ids(self) -> None:
        cases = [{**self.request, 'inputText': '  '}, {**self.request, 'inputText': '字' * 2001},
                 {**self.request, 'clientRequestId': 'other'},
                 {**self.request, 'defaults': {**self.request['defaults'], 'targetBpm': 300}}]
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            for value in cases:
                response = await client.post('/api/interpret-practice', json=value)
                self.assertEqual(response.status_code, 400)
                validate_contract('ApiFailure', response.json())
        self.assertEqual(self.calls, 0)

    async def test_original_text_and_trimmed_text_are_separate(self) -> None:
        self.request['inputText'] = '  做個節奏\n'
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            body = (await client.post('/api/interpret-practice', json=self.request)).json()
        record = json.loads((self.directory / body['requestId'] / 'interpretation-request.json').read_text(encoding='utf-8'))
        self.assertEqual(record['originalInputText'], '  做個節奏\n')
        self.assertEqual(body['inputText'], '做個節奏')

    async def test_manual_revision_has_auditable_source_without_changing_generation_contract(self) -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            interpreted = (await client.post('/api/interpret-practice', json=self.request)).json()
            confirmed = {**self.request['defaults'], 'clientRequestId': 'new-generation-id'}
            response = await client.post('/api/generate-practice', json=confirmed,
                         headers={'X-SYNQit-Interpretation-Id': interpreted['requestId']})
        self.assertEqual(response.status_code, 200)
        validate_contract('GenerationSuccess', response.json())
        record = json.loads((self.directory / response.json()['requestId'] / 'request.json').read_text(encoding='utf-8'))
        self.assertEqual(record['interpretationId'], interpreted['requestId'])
        self.assertEqual(set(record['changedFields']), {'style', 'focus'})

    async def test_unknown_or_path_traversal_source_never_calls_generation(self) -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            for source in ('../anything', 'f' * 32, '', 'not-a-uuid'):
                response = await client.post('/api/generate-practice', json=self.request['defaults'], headers={'X-SYNQit-Interpretation-Id': source})
                self.assertEqual(response.status_code, 400)
        self.assertEqual(self.generated, 0)

    async def test_bad_extraction_is_422_not_silently_defaulted(self) -> None:
        self.extraction = cast(InterpretationExtraction, {'conditions': {'targetBpm': 300}, 'issues': []})
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
            response = await client.post('/api/interpret-practice', json=self.request)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()['error']['code'], 'LLM_OUTPUT_INVALID')

    async def test_evidence_failure_does_not_call_model(self) -> None:
        with patch('server.api.interpretation.write_record', side_effect=OSError('secret')):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
                response = await client.post('/api/interpret-practice', json=self.request)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.calls, 0)
        self.assertNotIn('secret', response.text)

    async def test_deadline_does_not_create_ready_source_for_late_result(self) -> None:
        async def slow(request: InterpretationRequest) -> InterpretationModelResult:
            await asyncio.sleep(0.03)
            return await self.interpreter(request)
        app = create_app(interpreter=slow, records_dir=self.directory, timeout=0.001)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/interpret-practice', json=self.request)
            self.assertEqual(response.status_code, 504)
            await asyncio.sleep(0.06)
        directory = self.directory / response.json()['requestId']
        self.assertTrue((directory / 'interpretation-late.json').exists())
        self.assertFalse((directory / 'interpretation-response.json').exists())

    async def test_planner_errors_are_safe_and_distinct_from_needs_revision(self) -> None:
        for code, status in [('LLM_OUTPUT_INVALID', 422), ('LLM_UNAVAILABLE', 503), ('LLM_TIMEOUT', 504)]:
            async def broken(request: InterpretationRequest) -> InterpretationModelResult:
                raise PlannerError(code, 'SECRET', generation=GENERATION)  # type: ignore[arg-type]
            app = create_app(interpreter=broken, records_dir=self.directory)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
                response = await client.post('/api/interpret-practice', json=self.request)
            self.assertEqual(response.status_code, status)
            validate_contract('ApiFailure', response.json())
            self.assertNotIn('SECRET', response.text)

    async def test_real_interpretation_parser_saves_raw_and_rejects_bad_shape(self) -> None:
        for raw in ('not JSON', '{"conditions":{"style":"jazz"},"issues":[]}'):
            directory = self.directory / str(self.calls)
            self.calls += 1
            token = record_directory.set(directory)
            try:
                with self.assertRaises(PlannerError) as error:
                    await interpret_practice(self.request, transport=lambda _s, _u, _g, _t: raw)
                self.assertEqual(error.exception.code, 'LLM_OUTPUT_INVALID')
                saved = json.loads((directory / 'interpretation-raw.json').read_text(encoding='utf-8'))
                self.assertEqual(saved['rawResponse'], raw)
            finally:
                record_directory.reset(token)

    async def test_controlled_options_failure_is_not_a_user_request_error(self) -> None:
        with patch('server.api.interpretation.get_practice_options', side_effect=ValueError('configuration secret')):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()), base_url='http://test') as client:
                response = await client.post('/api/interpret-practice', json=self.request)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.calls, 0)
        self.assertNotIn('secret', response.text)
