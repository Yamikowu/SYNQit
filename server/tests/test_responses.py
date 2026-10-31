"""Read-only projections, using explicit substitutes rather than live models."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import httpx
from fastapi import FastAPI

from contracts.models import GenerationMetadata, InterpretationRequest, PlannerResult, PracticeRequest
from contracts.validation import validate_contract
from server.api.app import create_app
from server.api.responses import inspect_response
from server.data.options import ROOT
from server.planner import PlannerError
from server.planner.interpretation import InterpretationModelResult, interpret_practice
from server.planner.service import generate_practice_with_options
from server.verifier.service import validate_practice


class ResponseInspectionTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.request = json.loads((ROOT/'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
        self.raw = (ROOT/'contracts/examples/planner-candidate.json').read_text(encoding='utf-8')
        self.calls = 0
        self.verifier = Mock(wraps=validate_practice)

    async def planner(self, request: PracticeRequest) -> PlannerResult:
        self.calls += 1
        return await generate_practice_with_options(request,transport=lambda _s,_u,_g,_t:self.raw)

    def app(self) -> FastAPI:
        return create_app(planner=self.planner,verifier=self.verifier,records_dir=self.directory)

    async def test_verified_success_is_readable_without_new_generation_validation_or_writes(self) -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()),base_url='http://test') as client:
            generated=(await client.post('/api/generate-practice',json=self.request)).json()
            folder=self.directory/generated['requestId']
            originals={p.name:p.read_bytes() for p in folder.glob('*.json')}
            first=await client.get('/api/practice-responses/'+generated['requestId'])
            second=await client.get('/api/practice-responses/'+generated['requestId'])
        self.assertEqual(first.status_code,200)
        validate_contract('ResponseInspectionSuccess',first.json())
        self.assertEqual(first.json(),second.json())
        self.assertEqual(first.json()['rawModelText'],self.raw)
        self.assertEqual(first.json()['validation'],{'passed':True,'errors':[]})
        self.assertEqual(first.json()['verificationMode'],'enforced')
        self.assertEqual(self.calls,1)
        self.verifier.assert_called_once()
        self.assertEqual(originals,{p.name:p.read_bytes() for p in folder.glob('*.json')})

    async def test_d_rejection_still_exposes_model_text_and_unmodified_candidate(self) -> None:
        self.raw='{"bad":"<script>literal text only</script>"}'
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()),base_url='http://test') as client:
            generated=await client.post('/api/generate-practice',json=self.request)
            self.assertEqual(generated.status_code,422)
            viewed=(await client.get('/api/practice-responses/'+generated.json()['requestId'])).json()
        self.assertEqual(viewed['rawModelText'],self.raw)
        self.assertEqual(json.loads(viewed['candidateJson']),json.loads(self.raw))
        self.assertFalse(viewed['validation']['passed'])

    async def test_invalid_model_json_is_not_mistaken_for_a_provider_error(self) -> None:
        self.raw='not valid JSON from model'
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()),base_url='http://test') as client:
            generated=await client.post('/api/generate-practice',json=self.request)
            self.assertEqual(generated.status_code,422)
            viewed=(await client.get('/api/practice-responses/'+generated.json()['requestId'])).json()
        self.assertEqual(viewed['rawModelText'],self.raw)
        self.assertEqual(viewed['errorCode'],'LLM_OUTPUT_INVALID')
        self.assertNotIn('candidateJson',viewed)

    async def test_provider_envelopes_remain_hidden_even_for_output_invalid(self) -> None:
        for code in ('LLM_UNAVAILABLE','LLM_OUTPUT_INVALID'):
            async def broken(request: PracticeRequest) -> PlannerResult:
                def fail(_s: str,_u: str,generation: GenerationMetadata,_t: float) -> str:
                    raise PlannerError(code,'safe message',generation=generation,raw_response='{"error":{"code":429,"message":"PRIVATE_PROVIDER_ENVELOPE"}}')
                return await generate_practice_with_options(request,transport=fail)
            app=create_app(planner=broken,records_dir=self.directory)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
                generated=await client.post('/api/generate-practice',json=self.request)
                viewed=await client.get('/api/practice-responses/'+generated.json()['requestId'])
            self.assertEqual(viewed.status_code,200)
            self.assertNotIn('PRIVATE_PROVIDER_ENVELOPE',viewed.text)
            self.assertNotIn('rawModelText',viewed.json())
            self.assertEqual(viewed.json()['errorCode'],code)
            self.assertEqual(viewed.json()['providerErrorCode'],429)

    async def test_interpretation_extract_is_separate_from_default_merged_response(self) -> None:
        raw='{"conditions":{"style":"funk"},"issues":[]}'
        async def interpreter(request: InterpretationRequest) -> InterpretationModelResult:
            return await interpret_practice(request,transport=lambda _s,_u,_g,_t:raw)
        request=json.loads((ROOT/'contracts/examples/interpretation-request.json').read_text(encoding='utf-8'))
        app=create_app(interpreter=interpreter,records_dir=self.directory)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
            result=(await client.post('/api/interpret-practice',json=request)).json()
            viewed=(await client.get('/api/practice-responses/'+result['requestId'])).json()
        self.assertEqual(viewed['stage'],'interpretation')
        self.assertEqual(viewed['rawModelText'],raw)
        self.assertEqual(json.loads(viewed['candidateJson'])['conditions'],{'style':'funk'})
        self.assertIn('targetBpm',result['interpretation']['resolvedRequest'])
        self.assertNotIn('targetBpm',json.loads(viewed['candidateJson'])['conditions'])

    def test_legacy_success_is_readable_but_legacy_error_raw_is_not_exposed(self) -> None:
        for error in (None,'LLM_OUTPUT_INVALID'):
            folder=self.directory/('a'*32 if error is None else 'b'*32)
            folder.mkdir()
            (folder/'request.json').write_text('{}',encoding='utf-8')
            (folder/'raw_old.json').write_text(json.dumps({'errorCode':error,'rawResponse':'LEGACY_RAW'}),encoding='utf-8')
            viewed=inspect_response(self.directory,folder.name)
            if error is None:self.assertEqual(viewed['rawModelText'],'LEGACY_RAW')
            else:self.assertNotIn('rawModelText',viewed)

    async def test_missing_identifier_and_path_input_do_not_read_arbitrary_files(self) -> None:
        with self.assertRaises(ValueError):inspect_response(self.directory,'../anything')
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()),base_url='http://test') as client:
            response=await client.get('/api/practice-responses/'+'f'*32)
        self.assertEqual(response.status_code,400)
        validate_contract('ApiFailure',response.json())
        self.assertEqual(self.calls,0)

    def test_projection_redacts_known_credentials_without_modifying_old_files(self) -> None:
        folder=self.directory/('c'*32);folder.mkdir()
        (folder/'request.json').write_text('{}',encoding='utf-8')
        path=folder/'raw_saved.json';original=json.dumps({'errorCode':None,'rawResponse':'dummy-router-secret','modelText':'dummy-router-secret'})
        path.write_text(original,encoding='utf-8')
        with patch.dict('os.environ',{'OPENROUTER_API_KEY':'dummy-router-secret'}):
            viewed=inspect_response(self.directory,folder.name)
        self.assertNotIn('dummy-router-secret',json.dumps(viewed))
        self.assertEqual(path.read_text(encoding='utf-8'),original)

    async def test_an_error_field_in_model_json_is_not_a_provider_status(self) -> None:
        self.raw='{"error":{"code":429}}'
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app()),base_url='http://test') as client:
            generated=await client.post('/api/generate-practice',json=self.request)
            viewed=(await client.get('/api/practice-responses/'+generated.json()['requestId'])).json()
        self.assertEqual(viewed['rawModelText'],self.raw)
        self.assertNotIn('providerErrorCode',viewed)
