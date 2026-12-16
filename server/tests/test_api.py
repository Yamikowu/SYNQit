"""B route tests: explicit substitutes; never live-model evidence."""
from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

from contracts.models import GenerationMetadata, GeneratePractice, PlannerResult, PracticeRequest, ValidationResult
from contracts.validation import validate_contract
from server.api.app import create_app
from server.data.options import ROOT
from server.planner import PlannerError

GENERATION: GenerationMetadata = {'provider': 'test', 'model': 'explicit-substitute', 'promptVersion': 'test-only'}


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.request = json.loads((ROOT / 'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
        self.candidate = json.loads((ROOT / 'contracts/examples/planner-candidate.json').read_text(encoding='utf-8'))
        self.calls = 0

    async def planner(self, request: PracticeRequest) -> PlannerResult:
        self.calls += 1
        return {'candidate': self.candidate, 'generation': GENERATION}

    async def send(self, *, planner: GeneratePractice | None = None, timeout: float = 1, value: object = None, content: str | None = None, records_dir: Path | None = None) -> httpx.Response:
        app = create_app(planner=planner or self.planner, records_dir=records_dir or self.directory, timeout=timeout)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            if content is not None:
                response = await client.post('/api/generate-practice', content=content)
            else:
                response = await client.post('/api/generate-practice', json=value if value is not None else self.request)
        body = response.json()
        validate_contract('GenerationSuccess' if body['ok'] else 'ApiFailure', body)
        return response

    async def test_success_echo_and_pre_verification_evidence(self) -> None:
        result = await self.send()
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()['request'], self.request)
        evidence = self.directory / result.json()['requestId']
        self.assertTrue((evidence / 'candidate.json').exists())
        self.assertTrue((evidence / 'outcome.json').exists())

    async def test_options(self) -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(records_dir=self.directory)), base_url='http://test') as client:
            response = await client.get('/api/practice-options')
        self.assertEqual(response.status_code, 200)
        validate_contract('OptionsResponse', response.json())

    async def test_bad_json_and_requests_do_not_call_model(self) -> None:
        for content in ('{', 'null', '[]', '{"targetBpm":NaN}'):
            with self.subTest(content=content):
                self.assertEqual((await self.send(content=content)).status_code, 400)
        for mutation in ({'targetBpm': 201}, {'unexpected': 1}, {'allowedInstruments': ['kick']}):
            value = {**self.request, **mutation}
            self.assertEqual((await self.send(value=value)).status_code, 400)
        self.assertEqual(self.calls, 0)

    async def test_legal_long_client_id_is_preserved_on_invalid_request(self) -> None:
        value = {**self.request, 'clientRequestId': 'x' * 128, 'targetBpm': 0}
        self.assertEqual((await self.send(value=value)).json()['clientRequestId'], 'x' * 128)

    async def test_candidate_failures(self) -> None:
        for candidate in (None, {'bad': 1}, {**self.candidate, 'pattern': {**self.candidate['pattern'], 'bpm': 81}}):
            self.candidate = candidate
            response = await self.send()
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.json()['error']['code'], 'VALIDATION_FAILED')

    async def test_structured_advanced_generation_requires_variation(self) -> None:
        request = {**self.request, 'difficulty': 'advanced'}
        repaired = await self.send(value=request)
        self.assertEqual(repaired.status_code, 200)
        self.assertEqual(repaired.json()['repair'], {'addedEventCount': 2})
        self.candidate['pattern']['events'].append({'beat': 15.75, 'instrumentId': 'kick', 'velocity': 80})
        accepted = await self.send(value=request)
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.json()['request']['difficulty'], 'advanced')

    async def test_structured_generation_repairs_focus_only(self) -> None:
        events = self.candidate['pattern']['events']
        self.candidate['pattern']['events'] = [event for event in events if event['instrumentId'] != 'snare']
        response = await self.send()
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['repair'], {'addedEventCount': 8})
        self.assertEqual(data['pattern']['bpm'], self.request['targetBpm'])
        self.candidate['pattern']['bpm'] += 1
        self.assertEqual((await self.send()).status_code, 422)

    async def test_planner_error_matrix_hides_original(self) -> None:
        for code, status in [('LLM_TIMEOUT', 504), ('LLM_UNAVAILABLE', 503), ('LLM_OUTPUT_INVALID', 422)]:
            async def broken(request: PracticeRequest) -> PlannerResult:
                raise PlannerError(code, 'SECRET' * 1000, generation=GENERATION, raw_response='SECRET')  # type: ignore[arg-type]
            response = await self.send(planner=broken)
            self.assertEqual(response.status_code, status)
            self.assertNotIn('SECRET', response.text)
            self.assertNotIn('validation', response.json()['error'])

    async def test_unexpected_error_is_safe(self) -> None:
        async def broken(request: PracticeRequest) -> PlannerResult:
            raise RuntimeError('SECRET')
        response = await self.send(planner=broken)
        self.assertEqual(response.status_code, 500)
        self.assertNotIn('SECRET', response.text)

    async def test_record_failure_blocks_generation(self) -> None:
        with patch('server.api.app.write_record', side_effect=OSError('SECRET')):
            response = await self.send()
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.calls, 0)

    async def test_deadline_keeps_late_evidence_without_delivering_success(self) -> None:
        async def slow(request: PracticeRequest) -> PlannerResult:
            await asyncio.sleep(0.03)
            return await self.planner(request)
        response = await self.send(planner=slow, timeout=0.001)
        self.assertEqual(response.status_code, 504)
        await asyncio.sleep(0.06)
        path = self.directory / response.json()['requestId'] / 'late-result.json'
        self.assertEqual(json.loads(path.read_text(encoding='utf-8'))['status'], 'late_not_delivered')

    async def test_invalid_configuration_is_rejected(self) -> None:
        for value in ('nan', 'inf', '-1', '0', 'invalid'):
            with patch.dict('os.environ', {'SYNQIT_LLM_TIMEOUT': value}):
                with self.assertRaises(ValueError):
                    create_app(records_dir=self.directory)

    async def test_options_failure_is_contract_500(self) -> None:
        with patch('server.api.app.get_practice_options', side_effect=ValueError('SECRET')):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(records_dir=self.directory)), base_url='http://test') as client:
                response = await client.get('/api/practice-options')
        self.assertEqual(response.status_code, 500)
        validate_contract('ApiFailure', response.json())

    async def test_invalid_options_during_generate_is_server_error(self) -> None:
        with patch('server.api.app.get_practice_options', side_effect=ValueError('SECRET')):
            response = await self.send()
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.calls, 0)

    async def test_validation_must_follow_candidate_snapshot(self) -> None:
        from server.verifier.service import validate_practice
        def verifier(request: PracticeRequest, candidate: object) -> ValidationResult:
            self.assertEqual(len(list(self.directory.glob('*/candidate.json'))), 1)
            return validate_practice(request, candidate)
        app = create_app(planner=self.planner, verifier=verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            self.assertEqual((await client.post('/api/generate-practice', json=self.request)).status_code, 200)

    async def test_concurrent_c_records_are_isolated_and_secrets_redacted(self) -> None:
        from server.planner.service import generate_practice_with_options
        secret = 'dummy-credential-for-regression'
        candidate = {**self.candidate, 'explanation': secret}
        async def recorded(request: PracticeRequest) -> PlannerResult:
            return await generate_practice_with_options(
                request, provider='gemini', model='test-only',
                transport=lambda _s, _u, _g, _t: json.dumps(candidate),
            )
        with patch.dict('os.environ', {'GEMINI_API_KEY': secret}):
            app = create_app(planner=recorded, records_dir=self.directory)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
                results = await asyncio.gather(*(client.post('/api/generate-practice', json=self.request) for _ in range(2)))
        ids = [result.json()['requestId'] for result in results]
        self.assertEqual(len(set(ids)), 2)
        for request_id in ids:
            directory = self.directory / request_id
            self.assertEqual(len(list(directory.glob('raw_*.json'))), 1)
            for path in directory.glob('*.json'):
                self.assertNotIn(secret, path.read_text(encoding='utf-8'))
