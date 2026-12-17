"""C Workstream: LLM prompt construction, live generation, parsing, and raw output recording."""
from __future__ import annotations

import asyncio
import datetime
import json
import os
import re
import socket
import time
import urllib.error
import urllib.request
import uuid

from server.records import record_directory, sanitize, write_record
from pathlib import Path
from typing import Callable, Literal, NotRequired, TypedDict

from server.planner.grooves import reference
from contracts.models import GenerationMetadata, PlannerResult, PracticeRequest

PlannerErrorCode = Literal["LLM_UNAVAILABLE", "LLM_TIMEOUT", "LLM_OUTPUT_INVALID"]
ProviderName = Literal["gemini", "openai", "openrouter"]

DEFAULT_PROMPT_VERSION = "planner-v2.2-grooves"
BASELINE_PROMPT_VERSION = "planner-v2.0-baseline"
# 模型名稱可用環境變數 SYNQIT_LLM_MODEL 覆蓋，不需改程式碼
DEFAULT_GEMINI_MODEL = "gemini-3.6-flash"
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
DEFAULT_OPENROUTER_MODEL = "xingchen-agi/xing4.0-29b-a4b:free"
OPENROUTER_PRICE_LIMITS = {
    "google/gemini-2.5-flash-lite": (0.10, 0.40),
    "openai/gpt-5.4-mini": (0.75, 4.50),
}
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_OPENROUTER_TIMEOUT_SECONDS = 90.0

# 暫時性錯誤（供應商過載、限流）的重試設定
RETRYABLE_HTTP_CODES = (500, 502, 503, 504)
MAX_HTTP_ATTEMPTS = 4
RETRY_BASE_DELAY_SECONDS = 1.0  # 1s, 2s, 4s


class RawGenerationRecord(TypedDict):
    timestamp: str
    contractVersion: int
    clientRequestId: str
    request: PracticeRequest
    generation: GenerationMetadata
    rawResponse: str | None
    modelText: NotRequired[str | None]
    parsedCandidate: object | None
    errorCode: str | None
    errorMessage: str | None


class PlannerError(Exception):
    """Structured error raised when LLM call or response parsing fails."""

    def __init__(
        self,
        code: PlannerErrorCode,
        message: str,
        *,
        generation: GenerationMetadata,
        raw_response: str | None = None,
    ) -> None:
        super().__init__(message)
        self.code: PlannerErrorCode = code
        self.message: str = message
        self.generation: GenerationMetadata = generation
        self.raw_response: str | None = raw_response


TransportFunc = Callable[[str, str, GenerationMetadata, float], str]


def resolve_generation_metadata(
    provider_override: str | None = None,
    model_override: str | None = None,
    prompt_version_override: str | None = None,
) -> GenerationMetadata:
    """Resolve provider, model, and promptVersion deterministically in code."""
    provider_env = (provider_override or os.environ.get("SYNQIT_LLM_PROVIDER", "")).strip().lower()
    if not provider_env:
        if os.environ.get("OPENROUTER_API_KEY"):
            provider_env = "openrouter"
        elif os.environ.get("GEMINI_API_KEY"):
            provider_env = "gemini"
        elif os.environ.get("OPENAI_API_KEY"):
            provider_env = "openai"
        else:
            provider_env = "openrouter"

    if provider_env == "openrouter":
        default_model = DEFAULT_OPENROUTER_MODEL
    elif provider_env == "openai":
        default_model = DEFAULT_OPENAI_MODEL
    else:
        default_model = DEFAULT_GEMINI_MODEL

    model = (model_override or os.environ.get("SYNQIT_LLM_MODEL", "")).strip() or default_model
    prompt_version = (
        prompt_version_override or os.environ.get("SYNQIT_PROMPT_VERSION", "")
    ).strip() or DEFAULT_PROMPT_VERSION

    return {
        "provider": provider_env,
        "model": model,
        "promptVersion": prompt_version,
    }


ADVANCED_RHYTHM_RULE = (
    "For advanced difficulty, include at least two kick or snare events at non-integer beats, "
    "or make at least one bar differ from another in its beat positions or instruments. "
    "Variation in velocity alone does not count. Keep the requested BPM, allowed drums and focus hits."
)


def build_prompts(request: PracticeRequest, prompt_version: str = DEFAULT_PROMPT_VERSION) -> tuple[str, str]:
    """Build system and user prompts according to the requested promptVersion."""
    style = request["style"]
    difficulty = request["difficulty"]
    bpm = request["targetBpm"]
    focus = request["focus"]
    allowed = request["allowedInstruments"]

    if prompt_version == BASELINE_PROMPT_VERSION:
        # 初期基礎版 Prompt：僅提供基本格式與條件，未強制展開拍點與同拍排序細節，供驗證與比較使用
        system_prompt = (
            "You are a drum practice generator. Return ONLY a JSON object with keys "
            "'pattern' (version=1, bpm, timeSignature=[4,4], bars=4, events=[{beat, instrumentId, velocity}]) "
            "and 'explanation' (in Traditional Chinese). Do not include markdown fences."
        )
        user_prompt = (
            f"Generate a 4-bar {style} drum pattern for {difficulty} level at {bpm} BPM. "
            f"Focus: {focus}. Allowed instruments: {', '.join(allowed)}."
        )
        return system_prompt, user_prompt

    # 正式嚴格版 Prompt (planner-v2.1-strict)：完整對齊 contracts/RULES.md
    grid_step = "0.5 (only X.0 or X.5)" if difficulty == "beginner" else "0.25 (X.0, X.25, X.5, X.75)"
    max_simul = 2 if difficulty == "beginner" else 3

    focus_rules = {
        "steady_backbeat": (
            "Each bar MUST include a 'snare' event on beat 2 and beat 4 of that bar. "
            "Specifically, 'snare' MUST appear at beats: 1.0, 3.0, 5.0, 7.0, 9.0, 11.0, 13.0, and 15.0."
        ),
        "offbeat_hihat": (
            "Each bar (bar bases 0, 4, 8, 12) MUST include at least one 'hihat' event on an offbeat "
            "(base+0.5, base+1.5, base+2.5, or base+3.5). For example: 0.5, 4.5, 8.5, 12.5."
        ),
        "kick_coordination": (
            "Each bar MUST include a 'kick' event on beat 1 and beat 3 of that bar. "
            "Specifically, 'kick' MUST appear at beats: 0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, and 14.0."
        ),
    }

    style_hints = {
        "rock": "Straight 4/4 rock groove with clear driving pulse and solid backbeat.",
        "funk": "Syncopated straight-grid groove with dynamic velocity accents and tight kick/snare interplay.",
        "hiphop": "Laid-back boom-bap straight-grid groove with grounded kick and crisp snare placement.",
    }

    system_prompt = (
        "You are an expert drum educator generating deterministic 4-bar drum practice patterns.\n"
        "You MUST output ONLY a raw JSON object matching the PlannerCandidate schema. "
        "Do NOT wrap the JSON in markdown code blocks or add any commentary outside the JSON.\n\n"
        "Strict Contract v2 Rules (contracts/RULES.md):\n"
        "1. Top-level keys MUST be exactly: \"pattern\" and \"explanation\".\n"
        "2. \"pattern\" object MUST have:\n"
        "   - \"version\": 1 (integer 1, NOT 2)\n"
        f"   - \"bpm\": {bpm} (must exactly match targetBpm)\n"
        "   - \"timeSignature\": [4, 4]\n"
        "   - \"bars\": 4\n"
        "   - \"events\": non-empty array of event objects (maximum 192 events).\n"
        "3. Each event in \"events\" MUST have:\n"
        "   - \"beat\": number in range [0, 16) (0.0 <= beat < 16.0).\n"
        f"   - For difficulty '{difficulty}', every \"beat\" MUST be a multiple of {grid_step}.\n"
        f"   - \"instrumentId\": MUST be one of {json.dumps(allowed)} (no other instruments allowed).\n"
        "   - \"velocity\": integer between 1 and 127.\n"
        "4. Sorting and Uniqueness Rules (CRITICAL):\n"
        "   - \"events\" MUST be sorted by \"beat\" in ascending order.\n"
        "   - When multiple events share the exact same \"beat\", they MUST be ordered strictly as: "
        "\"kick\" first, then \"snare\", then \"hihat\".\n"
        "   - No duplicate (beat, instrumentId) pairs are allowed.\n"
        f"   - At most {max_simul} different instruments may occur on the same beat.\n"
        "5. Focus Requirement (CRITICAL):\n"
        f"   - {focus_rules[focus]}\n"
        "6. \"explanation\": A concise Traditional Chinese (繁體中文) coaching note (1-2 sentences) "
        "describing the style, BPM, and practice focus without claiming swing/microtiming."
    )

    user_prompt = (
        "Generate a PlannerCandidate JSON for the following PracticeRequest:\n"
        f"- style: {style} ({style_hints[style]})\n"
        f"- difficulty: {difficulty}\n"
        f"- targetBpm: {bpm}\n"
        f"- focus: {focus}\n"
        f"- allowedInstruments: {json.dumps(allowed)}\n"
    )
    if prompt_version == DEFAULT_PROMPT_VERSION:
        system_prompt += "\n" + reference(style, difficulty)
    if difficulty == "advanced":
        system_prompt += "\n" + ADVANCED_RHYTHM_RULE
    return system_prompt, user_prompt


def parse_candidate_response(raw_text: str, generation: GenerationMetadata) -> object:
    """Parse raw model text into a JSON object without mutating or repairing invalid musical events."""
    if not raw_text or not raw_text.strip():
        raise PlannerError(
            "LLM_OUTPUT_INVALID",
            "模型回傳空白內容，無法解析候選練習譜。",
            generation=generation,
            raw_response=raw_text,
        )

    cleaned = raw_text.strip()
    # 移除常見的 Markdown ```json ... ``` 外框，但絕不修改內部 JSON 資料或補音符
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed: object = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise PlannerError(
            "LLM_OUTPUT_INVALID",
            f"模型輸出不是合法的 JSON 格式：{exc.msg}",
            generation=generation,
            raw_response=raw_text,
        ) from exc

    if not isinstance(parsed, dict):
        raise PlannerError(
            "LLM_OUTPUT_INVALID",
            "模型輸出的 JSON 根節點必須為物件（object）。",
            generation=generation,
            raw_response=raw_text,
        )

    return parsed


def _call_gemini_sync(
    system_prompt: str,
    user_prompt: str,
    generation: GenerationMetadata,
    timeout: float,
) -> str:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            "未設定 GEMINI_API_KEY 環境變數，無法呼叫 Gemini 模型。",
            generation=generation,
        )

    model = generation["model"]
    # system_instruction / responseMimeType 需使用 v1beta 端點
    model_path = model if model.startswith("models/") else f"models/{model}"
    url = f"https://generativelanguage.googleapis.com/v1beta/{model_path}:generateContent"

    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }
    data = json.dumps(payload).encode("utf-8")
    # API key 放在 header，避免出現在 URL / 錯誤訊息 / log 裡
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    body_text: str | None = None
    for attempt in range(MAX_HTTP_ATTEMPTS):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body_text = resp.read().decode("utf-8", errors="replace")
            break
        except urllib.error.HTTPError as exc:
            error_detail = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
            # 503（需求過高）、429（限流）等暫時性錯誤：指數退避後重試
            if exc.code in RETRYABLE_HTTP_CODES and attempt < MAX_HTTP_ATTEMPTS - 1:
                time.sleep(RETRY_BASE_DELAY_SECONDS * (2 ** attempt))
                continue
            raise PlannerError(
                "LLM_UNAVAILABLE",
                f"Gemini 供應商回傳 HTTP {exc.code} 錯誤。",
                generation=generation,
                raw_response=error_detail or None,
            ) from exc
        except (TimeoutError, socket.timeout) as exc:
            raise PlannerError(
                "LLM_TIMEOUT",
                "呼叫 Gemini 模型逾時。",
                generation=generation,
            ) from exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, (TimeoutError, socket.timeout)):
                raise PlannerError(
                    "LLM_TIMEOUT",
                    "呼叫 Gemini 模型連線逾時。",
                    generation=generation,
                ) from exc
            raise PlannerError(
                "LLM_UNAVAILABLE",
                "無法連線至 Gemini 供應商服務。",
                generation=generation,
            ) from exc

    if body_text is None:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            "Gemini 供應商多次重試後仍未回應。",
            generation=generation,
        )

    try:
        envelope = json.loads(body_text)
        candidates = envelope.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                "Gemini 回應未包含任何候選內容。",
                generation=generation,
                raw_response=body_text,
            )
        first = candidates[0]
        finish_reason = first.get("finishReason", "")
        if finish_reason in ("SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST"):
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                f"Gemini 模型拒絕生成內容（finishReason={finish_reason}）。",
                generation=generation,
                raw_response=body_text,
            )
        parts = first.get("content", {}).get("parts", [])
        if not parts or "text" not in parts[0]:
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                "Gemini 回應缺少文字內容。",
                generation=generation,
                raw_response=body_text,
            )
        return str(parts[0]["text"])
    except json.JSONDecodeError as exc:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            "Gemini 供應商回傳非 JSON 協定內容。",
            generation=generation,
        ) from exc


def _call_chat_sync(
    system_prompt: str,
    user_prompt: str,
    generation: GenerationMetadata,
    timeout: float,
    *, key_env: str, base_url: str, label: str,
) -> str:
    api_key = os.environ.get(key_env, "").strip()
    if not api_key:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            f"未設定 {key_env} 環境變數，無法呼叫 {label} 模型。",
            generation=generation,
        )

    url = f"{base_url.rstrip('/')}/chat/completions"
    payload: dict[str, object] = {
        "model": generation["model"],
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }
    version = generation["promptVersion"]
    router = generation["provider"] == "openrouter"
    paid_router = router and generation["model"] in OPENROUTER_PRICE_LIMITS
    chat_practice = router and version.startswith("chat-practice-v")
    advice_schema = None
    if paid_router and version.startswith("practice-tutor-v"):
        definition = "TutorReview" if version.startswith("practice-tutor-v3.") else "AdviceProposal"
        advice_schema = ("practice_tutor", definition)
    if paid_router and version.startswith("practice-verifier-v"):
        advice_schema = ("practice_verifier", "AdviceVerdict")
    if paid_router and version.startswith("planner-") and version != BASELINE_PROMPT_VERSION:
        advice_schema = ("drum_pattern", "PlannerCandidate")
    if chat_practice or advice_schema:
        contract = json.loads((Path(__file__).resolve().parents[2] / 'contracts/schema.json').read_text(encoding='utf-8'))
        definitions = contract['$defs']
        def inline(value: object) -> object:
            if isinstance(value, dict):
                if '$ref' in value:
                    return inline(definitions[str(value['$ref']).split('/')[-1]])
                if 'const' in value:
                    constant = value['const']
                    if isinstance(constant, list):
                        return {'type': 'array', 'items': {'type': 'integer'}}
                    # Strict OpenAI schemas require an explicit type even for a fixed value.
                    scalar_types = {int: 'integer', str: 'string', bool: 'boolean'}
                    return {'type': scalar_types[type(constant)], 'enum': [constant]}
                # Provider grammar enforces structure; full numeric/length constraints remain in B/D.
                ignored = {'minimum','maximum','exclusiveMinimum','exclusiveMaximum','multipleOf','minItems','maxItems','uniqueItems','minLength','maxLength','pattern'}
                return {("anyOf" if advice_schema and key == "oneOf" else key): inline(child)
                        for key, child in value.items() if key not in ignored or isinstance(child, dict)}
            if isinstance(value,list):
                return [inline(child) for child in value]
            return value
        if advice_schema:
            name, definition = advice_schema
            model_schema = inline(definitions[definition])
            assert isinstance(model_schema, dict)
            if definition == "AdviceVerdict" and version == "practice-verifier-v2.6":
                model_schema["required"].append("feedbackApproved")
            if definition == "AdviceProposal":
                model_schema["required"].append("drill")
            elif definition == "TutorReview":
                model_schema["properties"]["exercise"]["anyOf"][0]["required"].append("drill")
        else:
            name = "chat_practice"
            model_schema = {'type':'object','additionalProperties':False,'required':['reply','request','candidate'],
                            'properties':{'reply':{'type':'string'},
                            'request':{'anyOf':[inline(definitions['PracticeRequest']),{'type':'null'}]},
                            'candidate':{'anyOf':[inline(definitions['PlannerCandidate']),{'type':'null'}]}}}
        payload["response_format"] = {"type": "json_schema", "json_schema": {"name": name, "strict": True, "schema": model_schema}}
    if paid_router and len((system_prompt + user_prompt).encode("utf-8")) > 20000:
        raise PlannerError("LLM_UNAVAILABLE", "付費模型請求超過本次設定的輸入上限。", generation=generation)
    if router:
        input_price, output_price = OPENROUTER_PRICE_LIMITS.get(generation["model"], (0, 0))
        if generation["model"] == "openai/gpt-5.4-mini":
            payload.pop("temperature", None)
        payload.update({
            "stream": False,
            "max_tokens": 8192,
            "provider": {"require_parameters": True, "allow_fallbacks": False,
                         "max_price": {"prompt": input_price, "completion": output_price, "request": 0}},
        })
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )

    body_text: str | None = None
    attempts = 1 if paid_router else MAX_HTTP_ATTEMPTS
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body_text = resp.read().decode("utf-8", errors="replace")
            break
        except urllib.error.HTTPError as exc:
            error_detail = exc.read().decode("utf-8", errors="replace") if exc.fp else None
            if exc.code in RETRYABLE_HTTP_CODES and attempt < attempts - 1:
                time.sleep(RETRY_BASE_DELAY_SECONDS * (2 ** attempt))
                continue
            raise PlannerError(
                "LLM_TIMEOUT" if generation["provider"] == "openrouter" and exc.code in (408, 504, 524) else "LLM_UNAVAILABLE",
                f"{label} 供應商回傳 HTTP {exc.code} 錯誤。",
                generation=generation, raw_response=error_detail,
            ) from exc
        except (TimeoutError, socket.timeout) as exc:
            raise PlannerError(
                "LLM_TIMEOUT",
                f"呼叫 {label} 模型逾時。",
                generation=generation,
            ) from exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, (TimeoutError, socket.timeout)):
                raise PlannerError(
                    "LLM_TIMEOUT",
                    f"呼叫 {label} 模型連線逾時。",
                    generation=generation,
                ) from exc
            raise PlannerError(
                "LLM_UNAVAILABLE",
                f"無法連線至 {label} 供應商服務。",
                generation=generation,
            ) from exc

    if body_text is None:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            f"{label} 供應商多次重試後仍未回應。",
            generation=generation,
        )

    try:
        envelope = json.loads(body_text)
        if not isinstance(envelope, dict) or envelope.get("error"):
            raise PlannerError("LLM_UNAVAILABLE", f"{label} 回傳供應商協定錯誤。", generation=generation, raw_response=body_text)
        evidence_directory = record_directory.get()
        if generation["provider"] == "openrouter" and evidence_directory is not None:
            usage = envelope.get("usage")
            if isinstance(usage, dict):
                safe_usage = {key: value for key, value in usage.items() if key in ("prompt_tokens", "completion_tokens", "total_tokens", "cost") and type(value) in (int, float)}
                write_record(evidence_directory, "provider-usage", safe_usage)
        choices = envelope.get("choices")
        if not isinstance(choices, list) or not choices:
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                f"{label} 回應未包含任何 choices。",
                generation=generation,
                raw_response=body_text,
            )
        first = choices[0]
        if not isinstance(first, dict):
            raise PlannerError("LLM_OUTPUT_INVALID", f"{label} 回傳無效的候選格式。", generation=generation, raw_response=body_text)
        if first.get("finish_reason") == "error":
            raise PlannerError("LLM_UNAVAILABLE", f"{label} 上游生成失敗。", generation=generation, raw_response=body_text)
        if first.get("finish_reason") in ("length", "content_filter"):
            raise PlannerError("LLM_OUTPUT_INVALID", f"{label} 回應遭截斷或限制。", generation=generation, raw_response=body_text)
        message = first.get("message", {})
        if not isinstance(message, dict):
            raise PlannerError("LLM_OUTPUT_INVALID", f"{label} 回傳無效訊息。", generation=generation, raw_response=body_text)
        if message.get("refusal"):
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                f"{label} 模型拒絕了此生成請求。",
                generation=generation,
                raw_response=body_text,
            )
        content = message.get("content")
        if not isinstance(content, str):
            raise PlannerError(
                "LLM_OUTPUT_INVALID",
                f"{label} 回應缺少字串 content。",
                generation=generation,
                raw_response=body_text,
            )
        return content
    except json.JSONDecodeError as exc:
        raise PlannerError(
            "LLM_UNAVAILABLE",
            f"{label} 供應商回傳非 JSON 協定內容。",
            generation=generation, raw_response=body_text,
        ) from exc


def _call_openai_sync(
    system_prompt: str, user_prompt: str, generation: GenerationMetadata, timeout: float,
) -> str:
    return _call_chat_sync(system_prompt, user_prompt, generation, timeout, key_env="OPENAI_API_KEY",
                           base_url=os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1"), label="OpenAI")


def _call_openrouter_sync(
    system_prompt: str, user_prompt: str, generation: GenerationMetadata, timeout: float,
) -> str:
    if not generation["model"].endswith(":free") and generation["model"] not in OPENROUTER_PRICE_LIMITS:
        raise PlannerError("LLM_UNAVAILABLE", "OpenRouter 僅允許免費模型或已核准的低價文字模型。", generation=generation)
    return _call_chat_sync(system_prompt, user_prompt, generation, timeout, key_env="OPENROUTER_API_KEY",
                           base_url="https://openrouter.ai/api/v1", label="OpenRouter")


def _default_transport(
    system_prompt: str,
    user_prompt: str,
    generation: GenerationMetadata,
    timeout: float,
) -> str:
    provider = generation["provider"]
    if provider == "gemini":
        return _call_gemini_sync(system_prompt, user_prompt, generation, timeout)
    if provider == "openrouter":
        return _call_openrouter_sync(system_prompt, user_prompt, generation, timeout)
    if provider == "openai":
        return _call_openai_sync(system_prompt, user_prompt, generation, timeout)
    raise PlannerError(
        "LLM_UNAVAILABLE",
        f"不支援的 LLM 供應商設定：{provider}（支援 gemini、openai 或 openrouter）。",
        generation=generation,
    )


def save_raw_generation_record(
    record: RawGenerationRecord,
    directory: str | Path,
    filename_prefix: str = "raw",
) -> Path:
    """Save sanitized pre-verification LLM raw response and metadata to disk for D/B."""
    target_dir = Path(directory)
    target_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    client_id = re.sub(r"[^a-zA-Z0-9_-]", "_", record["clientRequestId"])
    prompt_ver = re.sub(r"[^a-zA-Z0-9_.-]", "_", record["generation"]["promptVersion"])
    path = target_dir / f"{filename_prefix}_{ts}_{client_id}_{prompt_ver}_{uuid.uuid4().hex}.json"
    path.write_text(sanitize(json.dumps(record, ensure_ascii=False, indent=2)) + "\n", encoding="utf-8")
    return path


def _save_record(
    save_dir: str | Path | None,
    request: PracticeRequest,
    generation: GenerationMetadata,
    *,
    raw_response: str | None,
    parsed_candidate: object | None,
    error: PlannerError | None,
    model_text: str | None = None,
) -> None:
    """Build and save one raw generation record (no-op when save_dir is not set)."""
    if not save_dir:
        return
    save_raw_generation_record(
        {
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "contractVersion": 2,
            "clientRequestId": request["clientRequestId"],
            "request": request,
            "generation": generation,
            "rawResponse": raw_response,
            "modelText": model_text,
            "parsedCandidate": parsed_candidate,
            "errorCode": error.code if error else None,
            "errorMessage": error.message if error else None,
        },
        save_dir,
    )


def _resolve_timeout(timeout: float | None, *, provider: str | None = None) -> float:
    if timeout is not None:
        return timeout
    # 同時支援 SYNQIT_LLM_TIMEOUT（原本）與 SYNQIT_TIMEOUT_SECONDS（你之前使用的名稱）
    raw = (
        os.environ.get("SYNQIT_LLM_TIMEOUT", "").strip()
        or os.environ.get("SYNQIT_TIMEOUT_SECONDS", "").strip()
        or str(DEFAULT_OPENROUTER_TIMEOUT_SECONDS if provider == "openrouter" else DEFAULT_TIMEOUT_SECONDS)
    )
    try:
        return float(raw)
    except ValueError:
        return DEFAULT_TIMEOUT_SECONDS


async def call_model(
    system_prompt: str, user_prompt: str, generation: GenerationMetadata,
    *, transport: TransportFunc | None = None, timeout: float | None = None,
) -> str:
    """Shared provider call; each caller owns its output contract and evidence."""
    return await asyncio.to_thread(
        transport or _default_transport, system_prompt, user_prompt, generation, _resolve_timeout(timeout, provider=generation["provider"]),
    )


async def generate_practice_with_options(
    request: PracticeRequest,
    *,
    transport: TransportFunc | None = None,
    provider: str | None = None,
    model: str | None = None,
    prompt_version: str | None = None,
    timeout: float | None = None,
    raw_save_dir: str | Path | None = None,
) -> PlannerResult:
    """Testable implementation of generate_practice supporting custom transport and raw record saving."""
    generation = resolve_generation_metadata(provider, model, prompt_version)
    if prompt_version is None and generation["promptVersion"] == "planner-v2.1-strict":
        generation["promptVersion"] = DEFAULT_PROMPT_VERSION
    timeout_sec = _resolve_timeout(timeout, provider=generation["provider"])
    save_dir = record_directory.get() or raw_save_dir or os.environ.get("SYNQIT_RAW_RECORD_DIR", "").strip() or None

    system_prompt, user_prompt = build_prompts(request, generation["promptVersion"])
    active_transport = transport or _default_transport

    raw_text: str | None = None
    try:
        raw_text = await call_model(
            system_prompt, user_prompt, generation, transport=active_transport, timeout=timeout_sec,
        )
        candidate = parse_candidate_response(raw_text, generation)
    except asyncio.TimeoutError as exc:
        err = PlannerError("LLM_TIMEOUT", "呼叫 LLM 非同步執行逾時。", generation=generation)
        _save_record(
            save_dir, request, generation,
            raw_response=raw_text, parsed_candidate=None, error=err, model_text=raw_text,
        )
        raise err from exc
    except PlannerError as err:
        _save_record(
            save_dir, request, generation,
            raw_response=err.raw_response if err.raw_response is not None else raw_text,
            parsed_candidate=None, error=err, model_text=raw_text,
        )
        raise

    _save_record(
        save_dir, request, generation,
        raw_response=raw_text, parsed_candidate=candidate, error=None, model_text=raw_text,
    )

    return {
        "candidate": candidate,
        "generation": generation,
    }


async def generate_practice(request: PracticeRequest) -> PlannerResult:
    """Primary Contract v2 async entry point for B (Server) and D (Verifier)."""
    return await generate_practice_with_options(request)
