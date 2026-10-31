"""Unit tests and live execution entry point for C (Planner / LLM generation)."""
from __future__ import annotations

import asyncio
import json
import os
import tempfile
import unittest
from pathlib import Path
from typing import cast
from unittest.mock import patch

from contracts.models import GenerationMetadata, PracticeRequest
from contracts.validation import validate_contract
from server.planner.service import (
    BASELINE_PROMPT_VERSION,
    DEFAULT_PROMPT_VERSION,
    PlannerError,
    build_prompts,
    generate_practice_with_options,
)

ROOT = Path(__file__).resolve().parents[2]


def load_sample_request() -> PracticeRequest:
    raw = json.loads((ROOT / "contracts/examples/practice-request.json").read_text(encoding="utf-8"))
    return cast(PracticeRequest, raw)


def load_sample_candidate_text() -> str:
    return (ROOT / "contracts/examples/planner-candidate.json").read_text(encoding="utf-8")


class PlannerModuleTests(unittest.TestCase):
    def test_prompts_include_request_constraints_and_version_diff(self) -> None:
        req = load_sample_request()
        sys_strict, usr_strict = build_prompts(req, DEFAULT_PROMPT_VERSION)
        self.assertIn("snare", sys_strict)
        self.assertIn("80", sys_strict)
        self.assertIn("rock", usr_strict)

        sys_base, _ = build_prompts(req, BASELINE_PROMPT_VERSION)
        self.assertNotEqual(sys_strict, sys_base)

    def test_successful_generation_and_code_controlled_metadata(self) -> None:
        req = load_sample_request()
        candidate_text = load_sample_candidate_text()

        def fake_transport(
            _sys: str, _usr: str, _gen: GenerationMetadata, _timeout: float
        ) -> str:
            # 模擬模型試圖偽造 generation 欄位，確認回傳的 generation 仍由程式控制
            return candidate_text

        result = asyncio.run(
            generate_practice_with_options(
                req,
                transport=fake_transport,
                provider="gemini",
                model="gemini-2.5-flash",
                prompt_version=DEFAULT_PROMPT_VERSION,
            )
        )
        validate_contract("PlannerCandidate", result["candidate"])
        self.assertEqual(
            result["generation"],
            {
                "provider": "gemini",
                "model": "gemini-2.5-flash",
                "promptVersion": DEFAULT_PROMPT_VERSION,
            },
        )

    def test_markdown_fenced_json_is_parsed_cleanly(self) -> None:
        req = load_sample_request()
        fenced = f"```json\n{load_sample_candidate_text()}\n```"

        result = asyncio.run(
            generate_practice_with_options(
                req,
                transport=lambda _s, _u, _g, _t: fenced,
            )
        )
        validate_contract("PlannerCandidate", result["candidate"])

    def test_semantically_invalid_candidate_is_not_silently_repaired(self) -> None:
        """可解析但不合法的候選必須原樣交給 D 的檢查工具，不自行補音符掩蓋失敗。"""
        req = load_sample_request()
        invalid_candidate = json.loads(
            (ROOT / "contracts/examples/invalid-focus.json").read_text(encoding="utf-8")
        )

        result = asyncio.run(
            generate_practice_with_options(
                req,
                transport=lambda _s, _u, _g, _t: json.dumps(invalid_candidate),
            )
        )
        self.assertEqual(result["candidate"], invalid_candidate)

    def test_non_json_output_raises_llm_output_invalid(self) -> None:
        req = load_sample_request()
        with self.assertRaises(PlannerError) as ctx:
            asyncio.run(
                generate_practice_with_options(
                    req,
                    transport=lambda _s, _u, _g, _t: "Sorry, I cannot generate this pattern.",
                )
            )
        self.assertEqual(ctx.exception.code, "LLM_OUTPUT_INVALID")

    def test_timeout_raises_llm_timeout(self) -> None:
        req = load_sample_request()

        def timeout_transport(
            _sys: str, _usr: str, gen: GenerationMetadata, _timeout: float
        ) -> str:
            raise PlannerError("LLM_TIMEOUT", "呼叫模型逾時。", generation=gen)

        with self.assertRaises(PlannerError) as ctx:
            asyncio.run(generate_practice_with_options(req, transport=timeout_transport))
        self.assertEqual(ctx.exception.code, "LLM_TIMEOUT")

    def test_missing_api_key_raises_llm_unavailable(self) -> None:
        req = load_sample_request()
        with patch.dict(os.environ, {"GEMINI_API_KEY": "", "OPENAI_API_KEY": ""}, clear=False):
            with self.assertRaises(PlannerError) as ctx:
                asyncio.run(generate_practice_with_options(req, provider="gemini"))
            self.assertEqual(ctx.exception.code, "LLM_UNAVAILABLE")

    def test_raw_record_is_saved_before_validation(self) -> None:
        req = load_sample_request()
        with tempfile.TemporaryDirectory() as tmpdir:
            asyncio.run(
                generate_practice_with_options(
                    req,
                    transport=lambda _s, _u, _g, _t: load_sample_candidate_text(),
                    raw_save_dir=tmpdir,
                )
            )
            saved_files = list(Path(tmpdir).glob("raw_*.json"))
            self.assertEqual(len(saved_files), 1)
            record = json.loads(saved_files[0].read_text(encoding="utf-8"))
            self.assertEqual(record["clientRequestId"], req["clientRequestId"])
            self.assertIsNotNone(record["rawResponse"])
            self.assertIsNone(record["errorCode"])

class GeminiSafetyRegressionTests(unittest.TestCase):
    def test_no_candidates_message_is_short_and_raw_is_preserved(self) -> None:
        from io import BytesIO
        from server.planner.service import _call_gemini_sync
        raw = json.dumps({'candidates': [], 'providerDetail': 'PRIVATE_MARKER' * 300})
        generation: GenerationMetadata = {'provider': 'gemini', 'model': 'test', 'promptVersion': 'test'}
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-only'}), patch(
            'urllib.request.urlopen', return_value=BytesIO(raw.encode('utf-8'))
        ):
            with self.assertRaises(PlannerError) as error:
                _call_gemini_sync('system', 'user', generation, 1)
        self.assertLessEqual(len(error.exception.message), 2000)
        self.assertNotIn('PRIVATE_MARKER', error.exception.message)
        self.assertEqual(error.exception.raw_response, raw)


if __name__ == "__main__":
    unittest.main()
