import Ajv2020 from 'ajv/dist/2020.js';
import type { ChatPracticeRequest, ChatPracticeResponse, ChatPracticeSuccess, ResponseInspectionSuccess, ExperimentalGenerationResponse, PlannerCandidate, ApiFailure, InterpretationRequest, InterpretationResponse, GenerationResponse, InstrumentId, OptionsResponse, PracticeRequest } from '../../contracts';
import schema from '../../contracts/schema.json';
import referenceOptions from '../../contracts/examples/options-response.json';
import { PracticeClientError } from './errors';

const ajv = new Ajv2020({ allErrors: true, coerceTypes: false, useDefaults: false, removeAdditional: false });
const requestShape = ajv.compile<PracticeRequest>({ ...schema, $ref: '#/$defs/PracticeRequest' });
const optionsShape = ajv.compile<OptionsResponse>({ ...schema, $ref: '#/$defs/OptionsResponse' });
const responseShape = ajv.compile<GenerationResponse>({ ...schema, $ref: '#/$defs/GenerationResponse' });
const failureShape = ajv.compile<ApiFailure>({ ...schema, $ref: '#/$defs/ApiFailure' });

/** Shape validator for any Contract `$defs` entry. Semantic rules still need their own checks. */
export function compileDef<T>(name: keyof typeof schema.$defs) {
  return ajv.compile<T>({ ...schema, $ref: `#/$defs/${name}` });
}

export const INSTRUMENTS = schema.$defs.InstrumentId.enum as InstrumentId[];
export const INSTRUMENT_LABELS: Record<InstrumentId, string> = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-Hat' };
const requiredInstrument = Object.fromEntries(referenceOptions.focuses.map((option) => [option.id, option.requiredInstrument]));

function invalid(message: string): never {
  throw new PracticeClientError('contract', message);
}

export function validateRequest(value: unknown): PracticeRequest {
  if (!requestShape(value)) invalid('練習條件無效，請檢查 BPM、選項與可用鼓聲。');
  if (!value.allowedInstruments.includes(requiredInstrument[value.focus] as InstrumentId)) {
    invalid('可用鼓聲必須包含練習重點所需的樂器。');
  }
  return value;
}

export function sameConditions(a: PracticeRequest, b: PracticeRequest): boolean {
  return a.version === b.version && a.style === b.style && a.difficulty === b.difficulty &&
    a.targetBpm === b.targetBpm && a.focus === b.focus &&
    [...a.allowedInstruments].sort().join(',') === [...b.allowedInstruments].sort().join(',');
}

export function validateOptions(value: unknown): OptionsResponse {
  if (!optionsShape(value)) invalid('選項回應不符合 Contract，請聯絡服務提供者。');
  for (const [items, ids] of [
    [value.styles, schema.$defs.Style.enum],
    [value.difficulties, schema.$defs.Difficulty.enum],
    [value.focuses, schema.$defs.Focus.enum],
  ] as const) {
    if (items.map((item) => item.id).sort().join(',') !== [...ids].sort().join(',')) {
      invalid('選項清單缺項或有重複 ID。');
    }
  }
  if (value.focuses.some((item) => item.requiredInstrument !== requiredInstrument[item.id])) {
    invalid('練習重點的必要鼓聲與 Contract 不一致。');
  }
  return value;
}

export function validateFailure(value: unknown): ApiFailure {
  if (!failureShape(value)) invalid('服務錯誤回應不符合 Contract。');
  if (value.error.code === 'VALIDATION_FAILED') {
    if (!value.error.validation || value.error.validation.passed) invalid('驗證失敗回應缺少有效的檢查結果。');
  } else if (value.error.validation !== undefined) invalid('服務錯誤回應帶有不適用的檢查結果。');
  return value;
}

export function validateGeneration(value: unknown, request: PracticeRequest): GenerationResponse {
  if (!responseShape(value)) invalid('生成回應不符合 Contract，已阻擋播放。');
  if (!value.ok) {
    validateFailure(value);
    if (value.clientRequestId !== undefined && value.clientRequestId !== request.clientRequestId) {
      invalid('服務錯誤的請求 ID 不一致。');
    }
    return value;
  }
  if (value.clientRequestId !== request.clientRequestId || value.request.clientRequestId !== request.clientRequestId ||
      !sameConditions(value.request, request)) invalid('生成結果與送出的條件不一致，已阻擋播放。');
  validateRequest(value.request);
  if (value.pattern.bpm !== request.targetBpm) invalid('鼓譜速度與請求不一致，已阻擋播放。');
  const seen = new Set<string>();
  let previous = -1;
  let previousInstrument = -1;
  for (const event of value.pattern.events) {
    const order = INSTRUMENTS.indexOf(event.instrumentId);
    const key = `${event.beat}:${event.instrumentId}`;
    if (!request.allowedInstruments.includes(event.instrumentId) || seen.has(key) || event.beat < previous ||
        (event.beat === previous && order < previousInstrument)) invalid('鼓譜事件與播放規則不一致，已阻擋播放。');
    seen.add(key);
    previous = event.beat;
    previousInstrument = order;
  }
  return value;
}


const interpretationRequestShape = ajv.compile<InterpretationRequest>({ ...schema, $ref: '#/$defs/InterpretationRequest' });
const interpretationResponseShape = ajv.compile<InterpretationResponse>({ ...schema, $ref: '#/$defs/InterpretationResponse' });
export function validateInterpretationRequest(value: unknown): InterpretationRequest {
  if (!interpretationRequestShape(value) || !value.inputText.trim() || value.inputText !== value.inputText.trim()) invalid('請輸入 1–2000 字的需求。');
  validateRequest(value.defaults);
  if (value.defaults.clientRequestId !== value.clientRequestId) invalid('需求解讀的請求 ID 不一致。');
  return value;
}
export function validateInterpretation(value: unknown, request: InterpretationRequest): InterpretationResponse {
  if (!interpretationResponseShape(value)) invalid('需求解讀回應不符合 Contract。');
  if (!value.ok) {
    validateFailure(value);
    if (value.error.code === 'VALIDATION_FAILED' || (value.clientRequestId !== undefined && value.clientRequestId !== request.clientRequestId)) invalid('需求解讀錯誤回應不一致。');
    return value;
  }
  if (value.clientRequestId !== request.clientRequestId || value.defaults.clientRequestId !== request.clientRequestId ||
      value.inputText !== request.inputText || !sameConditions(value.defaults, request.defaults)) invalid('需求解讀與送出內容不一致。');
  if (value.interpretation.status === 'ready') {
    validateRequest(value.interpretation.resolvedRequest);
    if (value.interpretation.resolvedRequest.clientRequestId !== request.clientRequestId) invalid('解讀條件的請求 ID 不一致。');
    for (const field of value.interpretation.defaultedFields) {
      const resolved = value.interpretation.resolvedRequest[field];
      const original = request.defaults[field];
      if (JSON.stringify(resolved) !== JSON.stringify(original)) invalid('解讀回應的預設來源不一致。');
    }
  }
  return value;
}


const experimentShape = ajv.compile<ExperimentalGenerationResponse>({ ...schema, $ref: '#/$defs/ExperimentalGenerationResponse' });
const candidateShape = ajv.compile<PlannerCandidate>({ ...schema, $ref: '#/$defs/PlannerCandidate' });
export function validateExperiment(value: unknown, request: PracticeRequest): ExperimentalGenerationResponse {
  if (!experimentShape(value)) invalid('實驗回應不符合 Contract。');
  if (!value.ok) {
    validateFailure(value);
    if (value.error.code === 'VALIDATION_FAILED' || (value.clientRequestId !== undefined && value.clientRequestId !== request.clientRequestId)) invalid('實驗回應與請求或驗證模式不一致。');
    return value;
  }
  if (value.clientRequestId !== request.clientRequestId || value.request.clientRequestId !== request.clientRequestId ||
      !sameConditions(value.request, request)) invalid('實驗輸出與送出的請求不一致。');
  return value;
}

/** Shape-only preview. Never treat this as D verification or a playable result. */
export function experimentPreview(candidateJson: string): PlannerCandidate | null {
  try {
    const value: unknown = JSON.parse(candidateJson);
    return candidateShape(value) ? value : null;
  } catch { return null; }
}


const responseInspectionShape = ajv.compile<ResponseInspectionSuccess>({ ...schema, $ref: '#/$defs/ResponseInspectionSuccess' });
export function validateResponseInspection(value: unknown, requestId: string): ResponseInspectionSuccess {
  if (!responseInspectionShape(value) || value.requestId !== requestId) invalid('保存回應與請求 ID 不一致或不符合 Contract。');
  return value;
}

const chatRequestShape = ajv.compile<ChatPracticeRequest>({ ...schema, $ref: '#/$defs/ChatPracticeRequest' });
const chatResponseShape = ajv.compile<ChatPracticeResponse>({ ...schema, $ref: '#/$defs/ChatPracticeResponse' });
export function validateChatRequest(value: unknown): ChatPracticeRequest {
  if (!chatRequestShape(value)) invalid('請輸入 1–2000 字的需求。');
  validateRequest(value.defaults);
  if (!value.inputText.trim() || value.clientRequestId !== value.defaults.clientRequestId) invalid('對話請求無效。');
  return value;
}
export function validateChat(value: unknown, request: ChatPracticeRequest): ChatPracticeResponse {
  if (!chatResponseShape(value)) invalid('對話回應格式無效。');
  if (value.clientRequestId !== request.clientRequestId) invalid('對話回應不一致。');
  if (!value.ok) return value;
  if (value.inputText !== request.inputText || (!!value.request !== (value.candidateJson !== undefined))) invalid('對話回應不一致。');
  if (value.repair && value.verification !== 'passed') invalid('修正後的譜面必須通過驗證。');
  if (value.request) {
    if (value.request.clientRequestId !== request.clientRequestId) invalid('對話條件不一致。');
    if (value.verification === 'none' || (request.verify ? value.verification === 'skipped' : value.verification !== 'skipped')) invalid('對話驗證模式不一致。');
    if (request.verify && (!value.validation || value.validation.passed !== (value.verification === 'passed'))) invalid('對話驗證結果不一致。');
  } else if (value.verification !== 'none' || value.validation !== undefined) invalid('對話驗證結果不一致。');
  return value;
}

const storedChatShape = ajv.compile<ChatPracticeSuccess>({ ...schema, $ref: '#/$defs/ChatPracticeSuccess' });
export function validateStoredChat(response: unknown, defaults: unknown): { response: ChatPracticeSuccess; defaults: PracticeRequest } {
  if (!storedChatShape(response)) invalid('保存對話格式無效。');
  const request = validateRequest(defaults);
  validateChat(response, {version:2,clientRequestId:response.clientRequestId,inputText:response.inputText,
    defaults:{...request,clientRequestId:response.clientRequestId},verify:response.verification==='passed'||response.verification==='rejected'});
  return {response,defaults:request};
}
