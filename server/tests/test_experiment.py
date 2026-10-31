"""Experimental endpoint uses explicit test candidates, never live model evidence."""
from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

import httpx

from contracts.models import PlannerResult, PracticeRequest
from contracts.validation import validate_contract
from evaluation.verify_record import verify_saved_generation
from server.api.app import create_app
from server.data.options import ROOT
from server.planner import PlannerError
from server.verifier.service import validate_practice


class ExperimentTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.request = json.loads((ROOT / 'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
        self.candidate: object = json.loads((ROOT / 'contracts/examples/planner-candidate.json').read_text(encoding='utf-8'))
        self.calls = 0
        self.verifier = Mock(wraps=validate_practice)

    async def planner(self, request: PracticeRequest) -> PlannerResult:
        self.calls += 1
        return {'candidate': self.candidate, 'generation': {'provider': 'test', 'model': 'explicit-substitute', 'promptVersion': 'test'}}

    async def test_experiment_skips_d_and_exposes_semantic_error_without_claiming_pass(self) -> None:
        candidate = json.loads((ROOT / 'contracts/examples/planner-candidate.json').read_text(encoding='utf-8'))
        candidate['pattern']['bpm'] = 81
        self.candidate = candidate
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json=self.request)
            self.assertEqual(response.status_code, 200)
            body = response.json()
            validate_contract('ExperimentalGenerationSuccess', body)
            self.verifier.assert_not_called()
            self.assertEqual(body['verification'], {'status': 'skipped'})
            self.assertNotIn('validation', body)
            self.assertEqual(json.loads(body['candidateJson'])['pattern']['bpm'], 81)
            strict = await client.post('/api/generate-practice', json=self.request)
            self.assertEqual(strict.status_code, 422)
            self.assertEqual(strict.json()['error']['validation']['errors'][0]['code'], 'BPM_MISMATCH')
            self.verifier.assert_called_once()

    async def test_bad_shapes_remain_observable_without_becoming_patterns(self) -> None:
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            for value in (None, {'pattern': {'bpm': 999}}, ['not a candidate']):
                self.candidate = value
                response = await client.post('/api/generate-practice-experiment', json=self.request)
                self.assertEqual(response.status_code, 200)
                validate_contract('ExperimentalGenerationResponse', response.json())
                self.assertEqual(json.loads(response.json()['candidateJson']), value)
                self.assertNotIn('pattern', response.json())
        self.verifier.assert_not_called()

    async def test_offline_recheck_uses_same_original_without_another_generation(self) -> None:
        self.candidate = {'invalid': 'untouched'}
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            body = (await client.post('/api/generate-practice-experiment', json=self.request)).json()
        directory = self.directory / body['requestId']
        original = {p.name: p.read_bytes() for p in directory.glob('*.json')}
        self.assertEqual(json.loads(original['request.json'])['verificationMode'], 'skipped')
        self.assertEqual(json.loads(original['outcome.json'])['verification'], {'status': 'skipped'})
        validation = verify_saved_generation(body['requestId'], self.directory)
        self.assertFalse(validation['passed'])
        self.assertEqual(validation['errors'][0]['code'], 'SCHEMA_INVALID')
        self.assertEqual(self.calls, 1)
        self.verifier.assert_not_called()
        self.assertEqual(len(list(directory.glob('d-recheck-*.json'))), 1)
        self.assertTrue(all((directory / name).read_bytes() == value for name, value in original.items()))

    async def test_old_default_still_calls_d_and_returns_original_contract(self) -> None:
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice', json=self.request)
        self.assertEqual(response.status_code, 200)
        validate_contract('GenerationSuccess', response.json())
        self.assertEqual(response.json()['validation'], {'passed': True, 'errors': []})
        self.verifier.assert_called_once()

    async def test_request_validation_is_kept_before_model_call(self) -> None:
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json={**self.request, 'targetBpm': 999})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.calls, 0)
        self.verifier.assert_not_called()

    async def test_experiment_timeout_is_still_a_failure(self) -> None:
        async def slow(request: PracticeRequest) -> PlannerResult:
            await asyncio.sleep(0.02)
            return await self.planner(request)
        app = create_app(planner=slow, records_dir=self.directory, timeout=0.001)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json=self.request)
            self.assertEqual(response.status_code, 504)
            validate_contract('ApiFailure', response.json())
            await asyncio.sleep(0.04)

    async def test_experiment_provider_error_is_safe(self) -> None:
        async def broken(request: PracticeRequest) -> PlannerResult:
            raise PlannerError('LLM_UNAVAILABLE', 'SECRET', generation={'provider': 'test', 'model': 'test', 'promptVersion': 'test'}, raw_response='SECRET')
        app = create_app(planner=broken, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json=self.request)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('SECRET', response.text)
        self.verifier.assert_not_called()

    async def test_interpretation_provenance_is_kept_in_experiment(self) -> None:
        source = json.loads((ROOT / 'contracts/examples/interpretation-ready.json').read_text(encoding='utf-8'))
        source_id = source['requestId']
        directory = self.directory / source_id
        directory.mkdir()
        (directory / 'interpretation-response.json').write_text(json.dumps(source), encoding='utf-8')
        app = create_app(planner=self.planner, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json=self.request, headers={'X-SYNQit-Interpretation-Id': source_id})
        self.assertEqual(response.status_code, 200)
        record = json.loads((self.directory / response.json()['requestId'] / 'request.json').read_text(encoding='utf-8'))
        self.assertEqual(record['interpretationId'], source_id)
        self.assertEqual(record['verificationMode'], 'skipped')

    def test_recheck_rejects_arbitrary_paths(self) -> None:
        with self.assertRaises(ValueError):
            verify_saved_generation('../anything', self.directory)

    async def test_real_c_transport_preserves_exact_model_text_for_experiment(self) -> None:
        from server.planner.service import generate_practice_with_options
        raw = '```json\n{"invalid":"unchanged"}\n```'
        async def recorded(request: PracticeRequest) -> PlannerResult:
            return await generate_practice_with_options(request, transport=lambda _s, _u, _g, _t: raw)
        app = create_app(planner=recorded, verifier=self.verifier, records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/generate-practice-experiment', json=self.request)
        self.assertEqual(response.status_code, 200)
        validate_contract('ExperimentalGenerationSuccess', response.json())
        self.assertEqual(response.json()['rawModelText'], raw)
        self.assertEqual(json.loads(response.json()['candidateJson']), {'invalid': 'unchanged'})
        self.verifier.assert_not_called()
