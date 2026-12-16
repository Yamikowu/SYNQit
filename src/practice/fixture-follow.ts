import type {
  Advice, AdviceEvidence, PracticeAdviceResponse, PracticeAttempt, PracticeAttemptsResponse, ScoreRequest, ScoreResponse, ScoreResult,
} from '../../contracts';
import { patternDurationMs } from './pattern';
import { newAttemptId, scoreEvidence, validateAdviceResponse, validateAttemptsResponse, validateScoreRequest, validateScoreResponse } from './follow-contract';

/**
 * Artificial stand-in for the scoring / advice / history routes so the UI can be exercised without a backend.
 * Mirrors the deterministic greedy pairing in contracts/RULES.md; it is NOT the backend and NOT an AI advisor.
 */
export function scoreLocally(request: ScoreRequest): ScoreResult {
  const { pattern, performance, options } = request;
  const candidates: { p: number; q: number; offset: number }[] = [];
  pattern.events.forEach((event, p) => {
    const expected = event.beat * 60000 / pattern.bpm;
    performance.forEach((hit, q) => {
      const offset = hit.timeMs - expected;
      if (hit.instrumentId === event.instrumentId && Math.abs(offset) <= options.hitWindowMs) candidates.push({ p, q, offset });
    });
  });
  candidates.sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || a.p - b.p || a.q - b.q);
  const usedP = new Set<number>(); const usedQ = new Set<number>();
  const matches = [];
  for (const item of candidates) {
    if (usedP.has(item.p) || usedQ.has(item.q)) continue;
    usedP.add(item.p); usedQ.add(item.q);
    matches.push({ patternEventIndex: item.p, performanceEventIndex: item.q, offsetMs: item.offset });
  }
  matches.sort((a, b) => a.patternEventIndex - b.patternEventIndex);
  const hitCount = matches.length;
  return {
    version: 1, expectedCount: pattern.events.length, performedCount: performance.length, hitCount,
    missCount: pattern.events.length - hitCount, extraCount: performance.length - hitCount,
    accuracy: hitCount / pattern.events.length,
    meanAbsoluteOffsetMs: hitCount ? matches.reduce((sum, match) => sum + Math.abs(match.offsetMs), 0) / hitCount : null,
    matches,
    missedPatternEventIndices: pattern.events.map((_, index) => index).filter((index) => !usedP.has(index)),
    extraPerformanceEventIndices: performance.map((_, index) => index).filter((index) => !usedQ.has(index)),
  };
}

export function fixtureAdvice(request: ScoreRequest, result: ScoreResult): Advice {
  const facts = scoreEvidence(result);
  const bpm = request.pattern.bpm;
  const pressure: AdviceEvidence[] = (['lateCount', 'missCount'] as const)
    .filter((metric) => (facts[metric] ?? 0) > 0).map((metric) => ({ metric, value: facts[metric]! }));
  const slow = pressure.length > 0 && bpm > 40;
  const targetBpm = slow ? Math.max(40, bpm - 10) : bpm;
  const evidence: AdviceEvidence[] = slow ? pressure
    : [{ metric: 'hitCount', value: result.hitCount }, ...(result.meanAbsoluteOffsetMs === null ? [] : [{ metric: 'meanAbsoluteOffsetMs' as const, value: result.meanAbsoluteOffsetMs }])];
  const quoted = evidence.map((item) => `${({ lateCount: '晚拍', missCount: '漏打', hitCount: '命中', meanAbsoluteOffsetMs: '平均偏差' } as Record<string, string>)[item.metric]} ${Math.round(item.value)}${item.metric === 'meanAbsoluteOffsetMs' ? ' ms' : ' 次'}`).join('、');
  return {
    action: slow ? 'slow_down' : 'repeat', targetBpm, evidence,
    message: `${quoted}；下一次以 ${targetBpm} BPM ${slow ? '放慢' : '維持原速'}練習。（人工範例規則，非 AI 建議）`,
    nextPattern: { ...structuredClone(request.pattern), bpm: targetBpm },
  };
}

type Stored = { request: ScoreRequest; attempt: PracticeAttempt; clientId: string | null };

export function createFixtureFollowApi() {
  const stored = new Map<string, Stored>();
  const byClient = new Map<string, string>();
  const failure = (code: 'INVALID_REQUEST', message: string) => ({ version: 2 as const, ok: false as const, requestId: newAttemptId(), error: { code, message } });
  return {
    async score(request: ScoreRequest, attemptId: string, signal?: AbortSignal): Promise<ScoreResponse> {
      signal?.throwIfAborted();
      validateScoreRequest(request);
      const previous = byClient.get(attemptId);
      if (previous) {
        const saved = stored.get(previous)!;
        if (JSON.stringify(saved.request) !== JSON.stringify(request)) return failure('INVALID_REQUEST', '同一嘗試 ID 的內容不同。');
        return { version: 2, ok: true, requestId: previous, result: saved.attempt.result };
      }
      const id = newAttemptId();
      const result = scoreLocally(request);
      const now = new Date().toISOString().replace(/\.(\d{3})Z$/, '.$1000Z');
      stored.set(id, { request: structuredClone(request), clientId: attemptId,
        attempt: { attemptId: id, createdAt: now, bpm: request.pattern.bpm, durationMs: patternDurationMs(request.pattern), result, advice: null } });
      byClient.set(attemptId, id);
      return validateScoreResponse({ version: 2, ok: true, requestId: id, result }, request);
    },
    async advise(request: { version: 2; attemptId: string }, signal?: AbortSignal): Promise<PracticeAdviceResponse> {
      signal?.throwIfAborted();
      const saved = stored.get(request.attemptId);
      if (!saved) return failure('INVALID_REQUEST', '找不到這次嘗試。');
      saved.attempt.advice ??= fixtureAdvice(saved.request, saved.attempt.result);
      return validateAdviceResponse({ version: 2, ok: true, requestId: newAttemptId(), attemptId: request.attemptId, advice: saved.attempt.advice }, request);
    },
    async listAttempts(signal?: AbortSignal): Promise<PracticeAttemptsResponse> {
      signal?.throwIfAborted();
      const attempts = [...stored.values()].map((item) => structuredClone(item.attempt))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.attemptId.localeCompare(a.attemptId)).slice(0, 20);
      return validateAttemptsResponse({ version: 2, ok: true, requestId: newAttemptId(), attempts });
    },
  };
}
