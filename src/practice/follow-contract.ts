import type {
  Advice, EventTiming, EvidenceMetric, PerformanceEvent, PracticeAdviceRequest, PracticeAdviceResponse, PracticeAdviceSuccess, PracticeAttemptsResponse,
  PracticePattern, ScoreRequest, ScoreResponse, ScoreResult,
} from '../../contracts';
import { PracticeClientError } from './errors';
import { sameEvents, validatePattern } from './pattern';
import { compileDef, validateFailure } from './validation';

export const HIT_WINDOW_MS = 100;
export const ON_TIME_WINDOW_MS = 30;
export const MAX_ATTEMPTS = 20;
const ID = /^[0-9a-f]{32}$/;
const EPSILON = 1e-6;

const scoreRequestShape = compileDef<ScoreRequest>('ScoreRequest');
const scoreResponseShape = compileDef<ScoreResponse>('ScoreResponse');
const adviceRequestShape = compileDef<PracticeAdviceRequest>('PracticeAdviceRequest');
const adviceResponseShape = compileDef<PracticeAdviceResponse>('PracticeAdviceResponse');
const attemptsResponseShape = compileDef<PracticeAttemptsResponse>('PracticeAttemptsResponse');

function invalid(message: string): never { throw new PracticeClientError('contract', message); }
const close = (a: number, b: number) => Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(a), Math.abs(b));

/** Lowercase 32-hex UUID used as `X-SYNQit-Attempt-Id`. */
export function newAttemptId(): string { return crypto.randomUUID().replace(/-/g, '').toLowerCase(); }
export function isAttemptId(value: unknown): value is string { return typeof value === 'string' && ID.test(value); }

export function buildScoreRequest(pattern: PracticePattern, performance: PerformanceEvent[]): ScoreRequest {
  const request: ScoreRequest = { version: 2, pattern: structuredClone(pattern), performance: performance.map((event) => ({ ...event })),
    options: { hitWindowMs: HIT_WINDOW_MS } };
  validateScoreRequest(request);
  return request;
}

export function validateScoreRequest(value: unknown): ScoreRequest {
  if (!scoreRequestShape(value) || !value.performance.every((event) => Number.isFinite(event.timeMs))) invalid('評分請求格式無效，未送出。');
  validatePattern(value.pattern, '跟打譜面不符合基本譜規則，未送出評分。');
  return value;
}

function expectedMs(pattern: PracticePattern, index: number): number {
  return pattern.events[index].beat * 60000 / pattern.bpm;
}

/** Cross-field checks: counts, index coverage, instruments and offsets must describe the request we sent. */
export function checkScoreResult(result: ScoreResult, request: ScoreRequest): ScoreResult {
  const fail = () => invalid('評分結果與送出的跟打紀錄不一致，已停止顯示。');
  const { pattern, performance, options } = request;
  if (result.expectedCount !== pattern.events.length || result.performedCount !== performance.length) fail();
  if (result.hitCount !== result.matches.length || result.missCount !== result.expectedCount - result.hitCount ||
      result.extraCount !== result.performedCount - result.hitCount || !close(result.accuracy, result.hitCount / result.expectedCount)) fail();
  const usedPattern = new Set<number>();
  const usedPerformance = new Set<number>();
  let total = 0;
  let previous = -1;
  for (const match of result.matches) {
    const { patternEventIndex: p, performanceEventIndex: q, offsetMs } = match;
    if (p <= previous || p >= pattern.events.length || q >= performance.length || usedPerformance.has(q)) fail();
    if (pattern.events[p].instrumentId !== performance[q].instrumentId) fail();
    if (Math.abs(offsetMs - (performance[q].timeMs - expectedMs(pattern, p))) > 1e-3 || Math.abs(offsetMs) > options.hitWindowMs + 1e-3) fail();
    usedPattern.add(p); usedPerformance.add(q); previous = p; total += Math.abs(offsetMs);
  }
  const missed = pattern.events.map((_, index) => index).filter((index) => !usedPattern.has(index));
  const extra = performance.map((_, index) => index).filter((index) => !usedPerformance.has(index));
  if (missed.join() !== result.missedPatternEventIndices.join() || extra.join() !== result.extraPerformanceEventIndices.join()) fail();
  if (result.hitCount === 0 ? result.meanAbsoluteOffsetMs !== null
    : result.meanAbsoluteOffsetMs === null || Math.abs(result.meanAbsoluteOffsetMs - total / result.hitCount) > 1e-3) fail();
  return result;
}

export function validateScoreResponse(value: unknown, request: ScoreRequest): ScoreResponse {
  if (!scoreResponseShape(value)) invalid('評分回應不符合 Contract。');
  if (!value.ok) { validateFailure(value); return value; }
  if (!isAttemptId(value.requestId)) invalid('評分回應的 requestId 不是 32 位小寫 hex。');
  checkScoreResult(value.result, request);
  if (value.coaching) checkFeedback(value.coaching, request.pattern, value.result);
  if (value.coachingExercise) checkAdvice(value.coachingExercise, request.pattern, value.result);
  if (value.focusedAdvice) {
    checkAdvice(value.focusedAdvice, request.pattern, value.result);
    const drill = value.focusedAdvice.drill;
    if (value.focusedAdvice.source !== 'score_focused' || !drill?.instrumentId || drill.beatCount !== 4 || drill.startBeat % 4 !== 0
      || drill.citations.some(item => item.timing === 'on_time' || item.timing !== drill.citations[0].timing)) invalid('評分練習範圍無效。');
  }
  return value;
}

export function adviceRequest(attemptId: string): PracticeAdviceRequest {
  const request = { version: 2 as const, attemptId };
  if (!adviceRequestShape(request)) invalid('建議請求的嘗試 ID 無效。');
  return request;
}

export function validateAdviceResponse(value: unknown, request: PracticeAdviceRequest): PracticeAdviceResponse {
  if (!adviceResponseShape(value)) invalid('建議回應不符合 Contract。');
  if (!value.ok) { validateFailure(value); return value; }
  if (value.attemptId !== request.attemptId) invalid('建議回應不屬於這次嘗試。');
  return value;
}

export function validateAttemptsResponse(value: unknown): PracticeAttemptsResponse {
  if (!attemptsResponseShape(value)) invalid('練習歷程回應不符合 Contract。');
  if (!value.ok) validateFailure(value);
  return value;
}

/** Same metric definitions as the backend tools: early/late count hits by negative/positive offset. */
export function scoreEvidence(result: ScoreResult): Record<EvidenceMetric, number | null> {
  return {
    hitCount: result.hitCount, missCount: result.missCount, extraCount: result.extraCount,
    lateCount: result.matches.filter((match) => match.offsetMs > 0).length,
    earlyCount: result.matches.filter((match) => match.offsetMs < 0).length,
    meanAbsoluteOffsetMs: result.meanAbsoluteOffsetMs,
  };
}

export function eventTiming(offset: number | undefined): EventTiming {
  if (offset === undefined) return 'missed';
  if (offset < -ON_TIME_WINDOW_MS) return 'early';
  if (offset > ON_TIME_WINDOW_MS) return 'late';
  return 'on_time';
}

export function checkFeedback(feedback: NonNullable<PracticeAdviceSuccess['feedback']>, pattern: PracticePattern, result: ScoreResult) {
  const offsets = new Map(result.matches.map(match => [match.patternEventIndex, match.offsetMs]));
  const indices = new Set(feedback.citations.map(citation => citation.eventIndex));
  if (!feedback.tip.trim() || indices.size !== feedback.citations.length || feedback.citations.some(
    ({ eventIndex, timing }) => !pattern.events[eventIndex] || eventTiming(offsets.get(eventIndex)) !== timing,
  )) invalid('文字建議的引用與本次評分不一致。');
}

/** Client-side guard: advice must follow the action rules and quote this attempt's numbers. */
export function checkAdvice(advice: Advice, pattern: PracticePattern, result: ScoreResult): Advice {
  const fail = (message: string): never => invalid(`建議與本次評分不一致：${message}`);
  const facts = scoreEvidence(result);
  const metrics = new Set<string>();
  for (const item of advice.evidence) {
    if (metrics.has(item.metric)) fail('引用指標重複。');
    metrics.add(item.metric);
    const fact = facts[item.metric];
    if (fact === null || !close(item.value, fact)) fail(`${item.metric} 引用值不符。`);
  }
  if (advice.action === 'repeat' && advice.targetBpm !== pattern.bpm) fail('維持練習卻改變了 BPM。');
  if (advice.action === 'slow_down') {
    if (pattern.bpm <= 40 || advice.targetBpm !== Math.max(40, pattern.bpm - 10)) fail('降速幅度不符規則。');
    if (!advice.evidence.some((item) => (['earlyCount', 'lateCount', 'missCount'].includes(item.metric)) && item.value > 0)) fail('降速缺少早拍、晚拍或漏打證據。');
  }
  if (advice.source === 'score_fallback' && (advice.action !== 'repeat' || advice.drill)) fail('原速重練須使用完整原譜。');
  if (advice.source === 'score_focused' && (advice.action !== 'repeat' || !advice.drill)) fail('評分局部練習須維持原速並指定練習範圍。');
  let expected = pattern;
  const { drill } = advice;
  if (drill) {
    const end = drill.startBeat + drill.beatCount;
    if (end > 16) fail('練習範圍超出原譜。');
    const offsets = new Map(result.matches.map((match) => [match.patternEventIndex, match.offsetMs]));
    const seen = new Set<number>();
    const inDrill = (event: PracticePattern['events'][number]) =>
      event.beat >= drill.startBeat && event.beat < end &&
      (drill.instrumentId === null || event.instrumentId === drill.instrumentId);
    for (const citation of drill.citations) {
      const event = pattern.events[citation.eventIndex];
      if (!event || seen.has(citation.eventIndex) || !inDrill(event) ||
          eventTiming(offsets.get(citation.eventIndex)) !== citation.timing) fail('逐拍引用不符。');
      seen.add(citation.eventIndex);
    }
    const segment = pattern.events.filter(inDrill);
    const events: PracticePattern['events'] = [];
    for (let base = 0; base < 16; base += drill.beatCount) {
      events.push(...segment.map((event) => ({ ...event, beat: base + event.beat - drill.startBeat })));
    }
    expected = { ...pattern, events };
  }
  validatePattern(advice.nextPattern, '建議的下一段譜面不符合基本譜規則。');
  if (advice.nextPattern.bpm !== advice.targetBpm || !sameEvents(advice.nextPattern, expected)) fail('下一段譜面與建議的拍點或速度不符。');
  return advice;
}
