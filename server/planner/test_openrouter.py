"""OpenRouter protocol tests: all credentials and responses are explicit substitutes."""
from __future__ import annotations

import asyncio
import json
import os
import tempfile
import unittest
import urllib.error
from io import BytesIO
from email.message import Message
from pathlib import Path
from unittest.mock import patch

from contracts.models import GenerationMetadata
from server.planner.service import (
    DEFAULT_OPENROUTER_MODEL, PlannerError, _default_transport, generate_practice_with_options,
    resolve_generation_metadata,
)
from server.records import sanitize

GENERATION: GenerationMetadata = {'provider':'openrouter','model':DEFAULT_OPENROUTER_MODEL,'promptVersion':'test'}


class OpenRouterTests(unittest.TestCase):
    def test_provider_metadata_selects_free_default_and_keeps_alternatives(self) -> None:
        with patch.dict(os.environ, {'SYNQIT_LLM_MODEL':'','SYNQIT_LLM_PROVIDER':'openrouter'}):
            self.assertEqual(resolve_generation_metadata()['model'], DEFAULT_OPENROUTER_MODEL)
            self.assertEqual(resolve_generation_metadata()['provider'], 'openrouter')
            self.assertEqual(resolve_generation_metadata('gemini')['model'], 'gemini-3.6-flash')
            self.assertEqual(resolve_generation_metadata('openai')['model'], 'gpt-4o-mini')

    def test_routes_only_to_openrouter_with_its_own_key_and_zero_price_filter(self) -> None:
        envelope = {'choices':[{'finish_reason':'stop','message':{'content':'{"ok":"test"}'}}]}
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy-router-key','OPENAI_API_KEY':'do-not-use-openai',
                                    'OPENAI_BASE_URL':'http://do-not-use.example'}), patch(
            'urllib.request.urlopen', return_value=BytesIO(json.dumps(envelope).encode())
        ) as urlopen:
            self.assertEqual(_default_transport('system','user',GENERATION,30),'{"ok":"test"}')
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url,'https://openrouter.ai/api/v1/chat/completions')
        self.assertEqual(request.get_header('Authorization'),'Bearer dummy-router-key')
        self.assertNotIn('dummy-router-key',request.full_url)
        payload = json.loads(request.data)
        self.assertEqual(payload['response_format'],{'type':'json_object'})
        self.assertEqual(payload['model'],DEFAULT_OPENROUTER_MODEL)
        self.assertFalse(payload['stream'])
        self.assertEqual(payload['provider']['max_price'],{'prompt':0,'completion':0,'request':0})
        self.assertFalse(payload['provider']['allow_fallbacks'])
        self.assertTrue(payload['provider']['require_parameters'])

    def test_missing_router_key_never_reuses_gemini_or_openai_key(self) -> None:
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'','GEMINI_API_KEY':'other','OPENAI_API_KEY':'other'}), patch('urllib.request.urlopen') as urlopen:
            with self.assertRaises(PlannerError) as error:
                _default_transport('system','user',GENERATION,1)
        self.assertEqual(error.exception.code,'LLM_UNAVAILABLE')
        self.assertIn('OPENROUTER_API_KEY',error.exception.message)
        urlopen.assert_not_called()

    def test_gpt_mini_uses_its_price_limits_and_structured_tutor_contract(self) -> None:
        generation: GenerationMetadata = {**GENERATION, "model": "openai/gpt-5.4-mini", "promptVersion": "practice-tutor-v3.2"}
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test"}), patch(
            "urllib.request.urlopen", return_value=BytesIO(b'{"choices":[{"message":{"content":"{}"}}]}')
        ) as urlopen:
            _default_transport("system", "user", generation, 30)
        payload = json.loads(urlopen.call_args.args[0].data)
        self.assertEqual(payload["provider"]["max_price"], {"prompt": 0.75, "completion": 4.5, "request": 0})
        self.assertEqual(payload["response_format"]["json_schema"]["name"], "practice_tutor")
        self.assertFalse(payload["provider"]["allow_fallbacks"])

    def test_paid_model_override_is_rejected_before_network(self) -> None:
        with patch('urllib.request.urlopen') as urlopen:
            with self.assertRaises(PlannerError):
                _default_transport('system','user',{**GENERATION,'model':'paid/model'},1)
        urlopen.assert_not_called()

    def test_auth_credits_rate_limit_and_http_timeouts_keep_raw_error_out_of_message(self) -> None:
        for status in (401,402,429,408,524):
            raw = '{"error":{"message":"PRIVATE_PROVIDER_DETAIL"}}'
            error = urllib.error.HTTPError('https://openrouter.ai/api/v1/chat/completions',status,'failure',Message(),BytesIO(raw.encode()))
            with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen',side_effect=error) as urlopen:
                with self.assertRaises(PlannerError) as result:
                    _default_transport('system','user',GENERATION,1)
            self.assertEqual(result.exception.code,'LLM_TIMEOUT' if status in (408,524) else 'LLM_UNAVAILABLE')
            self.assertNotIn('PRIVATE_PROVIDER_DETAIL',result.exception.message)
            self.assertEqual(result.exception.raw_response,raw)
            self.assertEqual(urlopen.call_count,1)

    def test_error_envelope_at_http_200_is_not_a_success(self) -> None:
        raw = '{"error":{"code":429,"message":"PRIVATE_PROVIDER_DETAIL"}}'
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen',return_value=BytesIO(raw.encode())):
            with self.assertRaises(PlannerError) as result:
                _default_transport('system','user',GENERATION,1)
        self.assertEqual(result.exception.code,'LLM_UNAVAILABLE')
        self.assertEqual(result.exception.raw_response,raw)
        self.assertNotIn('PRIVATE_PROVIDER_DETAIL',result.exception.message)

    def test_empty_refused_truncated_and_protocol_invalid_responses_are_classified(self) -> None:
        envelopes = [({},'LLM_OUTPUT_INVALID'),({'choices':[None]},'LLM_OUTPUT_INVALID'),
            ({'choices':[{'message':None}]},'LLM_OUTPUT_INVALID'),
            ({'choices':[{'message':{'refusal':'no'}}]},'LLM_OUTPUT_INVALID'),
            ({'choices':[{'finish_reason':'length','message':{'content':'{}'}}]},'LLM_OUTPUT_INVALID'),
            ({'choices':[{'finish_reason':'error','message':{'content':'{}'}}]},'LLM_UNAVAILABLE'),
            ([], 'LLM_UNAVAILABLE')]
        for envelope,code in envelopes:
            with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen',return_value=BytesIO(json.dumps(envelope).encode())):
                with self.assertRaises(PlannerError) as result:
                    _default_transport('system','user',GENERATION,1)
            self.assertEqual(result.exception.code,code)

    def test_network_and_non_json_provider_failures_are_safe(self) -> None:
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}):
            for response,code in ((TimeoutError(),'LLM_TIMEOUT'),(urllib.error.URLError('private detail'),'LLM_UNAVAILABLE')):
                with patch('urllib.request.urlopen',side_effect=response):
                    with self.assertRaises(PlannerError) as result:
                        _default_transport('system','user',GENERATION,1)
                self.assertEqual(result.exception.code,code)
            with patch('urllib.request.urlopen',return_value=BytesIO(b'not JSON')):
                with self.assertRaises(PlannerError) as result:
                    _default_transport('system','user',GENERATION,1)
            self.assertEqual(result.exception.raw_response,'not JSON')

    def test_router_key_is_redacted_from_evidence(self) -> None:
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy-secret-router-value'}):
            self.assertEqual(sanitize('contains dummy-secret-router-value'),'contains [REDACTED]')

    def test_generation_stores_provider_identity_without_changing_candidate(self) -> None:
        root = Path(__file__).resolve().parents[2]
        request = json.loads((root/'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
        candidate = (root/'contracts/examples/planner-candidate.json').read_text(encoding='utf-8')
        with tempfile.TemporaryDirectory() as directory:
            result = asyncio.run(generate_practice_with_options(request,provider='openrouter',model=DEFAULT_OPENROUTER_MODEL,
                transport=lambda _s,_u,_g,_t:candidate,raw_save_dir=directory))
            record = json.loads(next(Path(directory).glob('raw_*.json')).read_text(encoding='utf-8'))
        self.assertEqual(result['generation']['provider'],'openrouter')
        self.assertEqual(record['generation']['model'],DEFAULT_OPENROUTER_MODEL)
        self.assertEqual(result['candidate'],json.loads(candidate))

    def test_openrouter_has_a_longer_default_timeout_without_affecting_other_providers(self) -> None:
        from server.planner.service import _resolve_timeout
        with patch.dict(os.environ, {'SYNQIT_LLM_TIMEOUT':'','SYNQIT_TIMEOUT_SECONDS':''}):
            self.assertEqual(_resolve_timeout(None,provider='openrouter'),90)
            self.assertEqual(_resolve_timeout(None,provider='gemini'),30)
            self.assertEqual(_resolve_timeout(2,provider='openrouter'),2)

    def test_transient_failure_retries_the_same_free_model_without_paid_fallback(self) -> None:
        error = urllib.error.HTTPError('https://openrouter.ai/api/v1/chat/completions',503,'busy',Message(),BytesIO(b'{}'))
        success = BytesIO(b'{"choices":[{"message":{"content":"{}"}}]}')
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('time.sleep') as sleep, patch(
            'urllib.request.urlopen',side_effect=[error,success]
        ) as urlopen:
            self.assertEqual(_default_transport('system','user',GENERATION,1),'{}')
        self.assertEqual(urlopen.call_count,2)
        sleep.assert_called_once_with(1.0)
        for call in urlopen.call_args_list:
            self.assertEqual(json.loads(call.args[0].data)['model'],DEFAULT_OPENROUTER_MODEL)

    def test_approved_paid_model_has_price_caps_and_no_automatic_retry(self) -> None:
        paid: GenerationMetadata = {**GENERATION, 'model': 'google/gemini-2.5-flash-lite'}
        error = urllib.error.HTTPError('https://openrouter.ai/api/v1/chat/completions',503,'busy',Message(),BytesIO(b'{}'))
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen',side_effect=error) as urlopen:
            with self.assertRaises(PlannerError):
                _default_transport('system','user',paid,1)
        urlopen.assert_called_once()
        payload = json.loads(urlopen.call_args.args[0].data)
        self.assertEqual(payload['provider']['max_price'], {'prompt':0.10,'completion':0.40,'request':0})
        self.assertEqual(payload['max_tokens'],8192)
        self.assertFalse(payload['provider']['allow_fallbacks'])

    def test_paid_input_limit_prevents_unbounded_spend_before_network(self) -> None:
        paid: GenerationMetadata = {**GENERATION, 'model': 'google/gemini-2.5-flash-lite'}
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen') as urlopen:
            with self.assertRaises(PlannerError):
                _default_transport('system','中文字'*10000,paid,1)
        urlopen.assert_not_called()

    def test_paid_practice_advice_requests_structured_outputs_for_both_roles(self) -> None:
        response = b'{"choices":[{"message":{"content":"{}"}}]}'
        for version, role in (("practice-tutor-v2.2", "practice_tutor"), ("practice-verifier-v2.3", "practice_verifier")):
            generation: GenerationMetadata = {**GENERATION, "model": "google/gemini-2.5-flash-lite", "promptVersion": version}
            with self.subTest(role=role), patch.dict(os.environ, {"OPENROUTER_API_KEY": "dummy"}), patch(
                "urllib.request.urlopen", return_value=BytesIO(response)
            ) as urlopen:
                _default_transport("system", "user", generation, 1)
            output = json.loads(urlopen.call_args.args[0].data)["response_format"]
            self.assertEqual(output["type"], "json_schema")
            self.assertEqual(output["json_schema"]["name"], role)
            self.assertTrue(output["json_schema"]["strict"])
            schema = output["json_schema"]["schema"]
            self.assertNotIn("$ref", json.dumps(schema))
            expected = {"action", "targetBpm", "drill", "evidence"} if role == "practice_tutor" else {"approved", "diagnostics"}
            self.assertEqual(set(schema["required"]), expected)

    def test_fixed_fields_have_types_in_both_gpt_generation_schemas(self) -> None:
        for version in ("chat-practice-v1.6", "planner-v2.2-grooves"):
            generation: GenerationMetadata = {**GENERATION, "model": "openai/gpt-5.4-mini", "promptVersion": version}
            with self.subTest(version=version), patch.dict(os.environ, {"OPENROUTER_API_KEY": "test"}), patch(
                "urllib.request.urlopen", return_value=BytesIO(b'{"choices":[{"message":{"content":"{}"}}]}')
            ) as urlopen:
                _default_transport("system", "user", generation, 30)
                schema = json.loads(urlopen.call_args.args[0].data)["response_format"]["json_schema"]["schema"]
                if version.startswith("chat-"):
                    request = schema["properties"]["request"]["anyOf"][0]
                    self.assertEqual(request["properties"]["version"], {"type": "integer", "enum": [2]})
                    schema = schema["properties"]["candidate"]["anyOf"][0]
                pattern = schema["properties"]["pattern"]["properties"]
                self.assertEqual(pattern["version"], {"type": "integer", "enum": [1]})
                self.assertEqual(pattern["bars"], {"type": "integer", "enum": [4]})

    def test_chat_uses_structured_reply_and_nullable_score_without_changing_old_generation(self) -> None:
        envelope={'choices':[{'message':{'content':'{"reply":"需要更多資訊","request":null,"candidate":null}'}}]}
        with patch.dict(os.environ, {'OPENROUTER_API_KEY':'dummy'}), patch('urllib.request.urlopen',return_value=BytesIO(json.dumps(envelope).encode())) as urlopen:
            _default_transport('system','user',{**GENERATION,'promptVersion':'chat-practice-v1.0'},1)
        payload=json.loads(urlopen.call_args.args[0].data)
        self.assertEqual(payload['response_format']['type'],'json_schema')
        shape=payload['response_format']['json_schema']['schema']
        self.assertEqual(shape['required'],['reply','request','candidate'])
        self.assertEqual(shape['properties']['candidate']['anyOf'][1],{'type':'null'})
        self.assertIn('pattern',shape['properties']['candidate']['anyOf'][0]['properties'])
