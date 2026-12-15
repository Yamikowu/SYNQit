import type { ChatPracticeRequest, ChatPracticeResponse, ResponseInspectionSuccess, ExperimentalGenerationResponse, InterpretationRequest, InterpretationResponse, GenerationResponse, OptionsResponse, PracticeAdviceRequest, PracticeAdviceResponse, PracticeAttemptsResponse, PracticeRequest, ScoreRequest, ScoreResponse } from '../../contracts';
import { PracticeApiError, PracticeClientError, isAbort } from './errors';
import { isAttemptId, validateAdviceResponse, validateAttemptsResponse, validateScoreRequest, validateScoreResponse } from './follow-contract';
import { validateChat, validateChatRequest, validateResponseInspection, validateExperiment, validateInterpretation, validateInterpretationRequest, validateFailure, validateGeneration, validateOptions, validateRequest } from './validation';

export interface PracticeApi {
  /** Follow-along scoring. Resending the same attemptId + body must return the same stored result. */
  score?(request: ScoreRequest, attemptId: string, signal?: AbortSignal): Promise<ScoreResponse>;
  advise?(request: PracticeAdviceRequest, signal?: AbortSignal): Promise<PracticeAdviceResponse>;
  listAttempts?(signal?: AbortSignal): Promise<PracticeAttemptsResponse>;
  chat?(request: ChatPracticeRequest, signal?: AbortSignal): Promise<ChatPracticeResponse>;
  getResponse?(requestId: string, signal?: AbortSignal): Promise<ResponseInspectionSuccess>;
  getOptions(signal?: AbortSignal): Promise<OptionsResponse>;
  generateExperiment?(request: PracticeRequest, signal?: AbortSignal, interpretationId?: string): Promise<ExperimentalGenerationResponse>;
  interpret?(request: InterpretationRequest, signal?: AbortSignal): Promise<InterpretationResponse>;
  generate(request: PracticeRequest, signal?: AbortSignal, interpretationId?: string): Promise<GenerationResponse>;
}

const errorStatus = {
  INVALID_REQUEST: 400, LLM_OUTPUT_INVALID: 422, VALIDATION_FAILED: 422,
  LLM_UNAVAILABLE: 503, LLM_TIMEOUT: 504, INTERNAL_ERROR: 500,
} as const;

export function createHttpApi(baseUrl = '', fetcher: typeof fetch = (...args) => fetch(...args)): PracticeApi {
  const base = baseUrl.replace(/\/+$/, '');
  async function read(path: string, init: RequestInit): Promise<{ response: Response; body: unknown }> {
    let response: Response;
    try { response = await fetcher(`${base}${path}`, init); }
    catch (error) {
      if (isAbort(error)) throw error;
      throw new PracticeClientError('network', '無法連線到練習服務，請確認後端已啟動後重試。');
    }
    let body: unknown;
    try { body = await response.json(); }
    catch (error) {
      if (isAbort(error)) throw error;
      throw new PracticeClientError('json', '服務未回傳有效 JSON，請確認 API 位址與代理設定。');
    }
    return { response, body };
  }
  function checkStatus(status: number, value: { ok: boolean; error?: { code: keyof typeof errorStatus } }, allowed: readonly (keyof typeof errorStatus)[], label: string) {
    if (status === 404 || status === 405) throw new PracticeClientError('configuration', `目前後端不支援${label}，請更新並重啟後端。`);
    const expected = value.ok ? 200 : errorStatus[value.error!.code];
    if (status !== expected || (!value.ok && !allowed.includes(value.error!.code))) throw new PracticeClientError('contract', `${label}的 HTTP 狀態與回應內容不一致。`);
  }
  return {
    async score(request, attemptId, signal) {
      validateScoreRequest(request);
      if (!isAttemptId(attemptId)) throw new PracticeClientError('contract', '嘗試 ID 必須是 32 位小寫 hex。');
      const { response, body } = await read('/api/score', { method: 'POST', signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-SYNQit-Attempt-Id': attemptId }, body: JSON.stringify(request) });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援評分 API，請更新並重啟後端。');
      const value = validateScoreResponse(body, request);
      checkStatus(response.status, value, ['INVALID_REQUEST', 'INTERNAL_ERROR'], '評分 API ');
      return value;
    },
    async advise(request, signal) {
      const { response, body } = await read('/api/practice-advice', { method: 'POST', signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(request) });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援建議 API，請更新並重啟後端。');
      const value = validateAdviceResponse(body, request);
      checkStatus(response.status, value, ['INVALID_REQUEST', 'VALIDATION_FAILED', 'LLM_UNAVAILABLE', 'LLM_TIMEOUT', 'INTERNAL_ERROR'], '建議 API ');
      return value;
    },
    async listAttempts(signal) {
      const { response, body } = await read('/api/practice-attempts', { signal, headers: { Accept: 'application/json' } });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援練習歷程，請更新並重啟後端。');
      const value = validateAttemptsResponse(body);
      checkStatus(response.status, value, ['INTERNAL_ERROR'], '歷程 API ');
      return value;
    },
    async chat(request, signal) {
      validateChatRequest(request);
      const {response,body}=await read('/api/chat-practice',{method:'POST',signal,headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(request)});
      if (response.status===404 || response.status===405) throw new PracticeClientError('configuration','目前後端不支援直接對話生成，請更新並重啟後端。');
      const value=validateChat(body,request);
      if (response.status !== (value.ok ? 200 : errorStatus[value.error.code])) throw new PracticeClientError('contract','對話狀態與回應不一致。');
      return value;
    },
    async getResponse(requestId, signal) {
      if (!/^[0-9a-f]{32}$/.test(requestId)) throw new PracticeClientError('contract', '回應紀錄 ID 格式無效。');
      const { response, body } = await read(`/api/practice-responses/${requestId}`, { signal, headers: { Accept: 'application/json' } });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援保存回應查閱，請更新後端。');
      if (response.status === 200) return validateResponseInspection(body, requestId);
      const failure = validateFailure(body);
      if (!((response.status === 400 && failure.error.code === 'INVALID_REQUEST') || (response.status === 500 && failure.error.code === 'INTERNAL_ERROR'))) throw new PracticeClientError('contract', '保存回應查閱的 HTTP 狀態與內容不一致。');
      throw new PracticeApiError(failure);
    },
    async getOptions(signal) {
      const { response, body } = await read('/api/practice-options', { signal, headers: { Accept: 'application/json' } });
      if (response.status === 200) return validateOptions(body);
      const failure = validateFailure(body);
      if (response.status !== 500 || failure.error.code !== 'INTERNAL_ERROR' || failure.clientRequestId !== undefined) {
        throw new PracticeClientError('contract', '選項 API 的 HTTP 狀態與錯誤內容不一致。');
      }
      throw new PracticeApiError(failure);
    },
    async interpret(request, signal) {
      validateInterpretationRequest(request);
      const { response, body } = await read('/api/interpret-practice', {
        method: 'POST', signal, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(request),
      });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援文字需求理解，請更新後端或使用直接選條件。');
      const result = validateInterpretation(body, request);
      if (response.status !== (result.ok ? 200 : errorStatus[result.error.code])) throw new PracticeClientError('contract', '需求解讀的 HTTP 狀態與內容不一致。');
      return result;
    },
    async generateExperiment(request, signal, interpretationId) {
      validateRequest(request);
      const { response, body } = await read('/api/generate-practice-experiment', {
        method: 'POST', signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(interpretationId ? { 'X-SYNQit-Interpretation-Id': interpretationId } : {}) },
        body: JSON.stringify(request),
      });
      if (response.status === 404 || response.status === 405) throw new PracticeClientError('configuration', '目前後端不支援未驗證實驗模式，請更新後端或重新開啟 D。');
      const result = validateExperiment(body, request);
      if (response.status !== (result.ok ? 200 : errorStatus[result.error.code])) throw new PracticeClientError('contract', '實驗 API 的 HTTP 狀態與內容不一致。');
      return result;
    },
    async generate(request, signal, interpretationId) {
      validateRequest(request);
      const { response, body } = await read('/api/generate-practice', {
        method: 'POST', signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(interpretationId ? { 'X-SYNQit-Interpretation-Id': interpretationId } : {}) },
        body: JSON.stringify(request),
      });
      const result = validateGeneration(body, request);
      if (response.status !== (result.ok ? 200 : errorStatus[result.error.code])) {
        throw new PracticeClientError('contract', '生成 API 的 HTTP 狀態與回應內容不一致，已阻擋播放。');
      }
      return result;
    },
  };
}
