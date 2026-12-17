import { describe, expect, it, vi } from 'vitest';
import type { Advice, ScoreRequest, ScoreResult } from '../../contracts';
import scoreRequest from '../../contracts/examples/score-request.json';
import scoreSuccess from '../../contracts/examples/score-success.json';
import adviceSuccess from '../../contracts/examples/advice-success.json';
import adviceFailure from '../../contracts/examples/advice-failure.json';
import attempts from '../../contracts/examples/practice-attempts.json';
import { createHttpApi } from './api';
import { PracticeClientError } from './errors';
import { checkAdvice, checkScoreResult, newAttemptId, scoreEvidence, validateAdviceResponse, validateAttemptsResponse, validateScoreRequest } from './follow-contract';
import { createFixtureFollowApi, fixtureAdvice, scoreLocally } from './fixture-follow';
import { beatCue, offbeatCoaching, scoreFocus } from './score-focus';
import { bindPad, capture, missingInstruments, resolvePad } from './pads';

const request = () => validateScoreRequest(structuredClone(scoreRequest)) as ScoreRequest;
const ID = 'a'.repeat(32);

describe('score contract checks', () => {
  it('local fixture scoring reproduces the shared contract example', () => {
    expect(scoreLocally(request())).toEqual(scoreSuccess.result);
    expect(checkScoreResult(scoreSuccess.result as never, request())).toBeTruthy();
  });

  it('distinguishes repeated early, late and drifting offbeats including strokes outside the hit window', () => {
    const take = request();
    take.pattern.events = Array.from({ length: 16 }, (_, i) => ({ beat: i + 0.5, instrumentId: 'hihat', velocity: 80 }));
    const coach = (offsets: number[]) => {
      take.performance = offsets.map((offset, i) => ({ instrumentId: 'hihat', timeMs: (i + 0.5) * 750 + offset }));
      const drill = scoreFocus(take.pattern, scoreLocally(take))?.drill;
      return drill && offbeatCoaching(take, drill);
    };
    expect(coach(Array(16).fill(-130))?.instruction).toContain('間隔拉長');
    expect(coach(Array(16).fill(130))?.instruction).toContain('提早');
    expect(coach(Array.from({ length: 16 }, (_, i) => -40 - i * 10))?.observation).toContain('越到後面越早');
    expect(coach(Array(14).fill(-130))?.instruction).toContain('間隔拉長');
    expect(coach(Array(10).fill(-130))).toBeUndefined();
    expect(coach(Array(16).fill(375))).toBeUndefined();
    expect(coach(Array.from({ length: 16 }, (_, i) => i % 2 ? -130 : 130))).toBeUndefined();
    expect(beatCue(0.5, '踩鈸', 'early')).not.toBe(beatCue(0.5, '踩鈸', 'late'));
  });

  it('focuses a missed half beat before an equally frequent early hit and preserves its rests', () => {
    const take = request();
    take.pattern.events = [
      { beat: 4, instrumentId: 'kick', velocity: 80 },
      { beat: 5.5, instrumentId: 'snare', velocity: 77 },
      { beat: 6, instrumentId: 'hihat', velocity: 88 },
    ];
    take.performance = [{ instrumentId: 'kick', timeMs: 4 * 750 - 75 }, { instrumentId: 'hihat', timeMs: 6 * 750 + 30 }];
    const focus = scoreFocus(take.pattern, scoreLocally(take))!;
    expect(focus.drill).toEqual({ startBeat: 4, beatCount: 4, instrumentId: 'snare', citations: [{ eventIndex: 1, timing: 'missed' }] });
    expect(focus.nextPattern.events).toEqual([1.5, 5.5, 9.5, 13.5].map(beat => ({ beat, instrumentId: 'snare', velocity: 77 })));
    expect(beatCue(5.5, '小鼓', 'missed')).toContain('在這一聲和下一聲的正中間打小鼓');
    take.performance.push({ instrumentId: 'snare', timeMs: 5.5 * 750 });
    expect(scoreFocus(take.pattern, scoreLocally(take))?.drill?.citations[0]).toEqual({ eventIndex: 0, timing: 'early' });
    take.performance[0].timeMs = 4 * 750 - 30;
    expect(scoreFocus(take.pattern, scoreLocally(take))).toBeUndefined();
    take.performance = [];
    expect(scoreFocus(take.pattern, scoreLocally(take))).toBeUndefined();
  });

  it('rejects results that do not describe the request that was sent', () => {
    const tampered = structuredClone(scoreSuccess.result);
    tampered.matches[0].offsetMs = 5;
    expect(() => checkScoreResult(tampered as never, request())).toThrow(PracticeClientError);
    const counts = structuredClone(scoreSuccess.result);
    counts.extraCount = 0;
    expect(() => checkScoreResult(counts as never, request())).toThrow(/不一致/);
  });

  it('computes early/late evidence like the backend tools', () => {
    expect(scoreEvidence(scoreSuccess.result as never)).toEqual({ hitCount: 47, missCount: 1, extraCount: 1, lateCount: 47, earlyCount: 0, meanAbsoluteOffsetMs: 20 });
    expect(newAttemptId()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('advice checks', () => {
  it('accepts the shared example and the fixture rule; rejects wrong quotes or BPM rules', () => {
    const value = validateAdviceResponse(structuredClone(adviceSuccess), { version: 2, attemptId: adviceSuccess.attemptId });
    if (!value.ok || !value.advice) throw new Error('expected an exercise');
    expect(checkAdvice(value.advice, request().pattern, scoreSuccess.result as never).targetBpm).toBe(70);
    expect(fixtureAdvice(request(), scoreSuccess.result as never)).toMatchObject({ action: 'repeat', targetBpm: 80 });
    const forged = { ...value.advice, evidence: [{ metric: 'lateCount' as const, value: 3 }] };
    expect(() => checkAdvice(forged, request().pattern, scoreSuccess.result as never)).toThrow(/引用值不符/);
    const wrongBpm = { ...value.advice, targetBpm: 60, nextPattern: { ...value.advice.nextPattern, bpm: 60 } };
    expect(() => checkAdvice(wrongBpm, request().pattern, scoreSuccess.result as never)).toThrow(/降速/);
    expect(() => validateAdviceResponse(structuredClone(adviceSuccess), { version: 2, attemptId: ID.replace('a', 'b') })).toThrow(/不屬於/);
  });

  it('validates the history examples', () => {
    const value = validateAttemptsResponse(structuredClone(attempts));
    expect(value.ok && value.attempts.length).toBeGreaterThan(0);
  });

  it('checks the source beat, measured timing and playable loop for a focused drill', () => {
    const { pattern } = request();
    const result: ScoreResult = scoreSuccess.result as ScoreResult;
    const advice: Advice = {
      action: 'repeat', targetBpm: pattern.bpm, message: '循環大鼓',
      evidence: [{ metric: 'hitCount', value: result.hitCount }],
      drill: { startBeat: 0, beatCount: 2, instrumentId: 'kick', citations: [{ eventIndex: 0, timing: 'on_time' }] },
      nextPattern: { ...pattern, events: Array.from({ length: 8 }, (_, index) => ({ ...pattern.events[0], beat: index * 2 })) },
    };
    expect(checkAdvice(advice, pattern, result)).toBe(advice);
    const forged: Advice = { ...advice, drill: { ...advice.drill!, citations: [{ eventIndex: 0, timing: 'late' }] } };
    expect(() => checkAdvice(forged, pattern, result)).toThrow(/逐拍引用/);
    expect(() => checkAdvice({ ...advice, nextPattern: pattern }, pattern, result)).toThrow(/下一段譜面/);
  });
});

describe('HTTP adapter for the final-round endpoints', () => {
  function respond(status: number, body: unknown) {
    return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  }

  it('sends the attempt header and validates the score against the request', async () => {
    const fetcher = respond(200, { ...scoreSuccess, requestId: ID });
    const value = await createHttpApi('', fetcher).score!(request(), 'b'.repeat(32));
    expect(value.ok).toBe(true);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('/api/score');
    expect((init!.headers as Record<string, string>)['X-SYNQit-Attempt-Id']).toBe('b'.repeat(32));
    expect(JSON.parse(init!.body as string)).toEqual(request());
  });

  it('rejects non-hex requestId, status mismatches and missing routes', async () => {
    await expect(createHttpApi('', respond(200, scoreSuccess)).score!(request(), ID)).rejects.toThrow(/32 位/);
    await expect(createHttpApi('', respond(500, adviceFailure)).advise!({ version: 2, attemptId: ID })).rejects.toThrow(/不一致/);
    await expect(createHttpApi('', respond(404, {})).listAttempts!()).rejects.toThrow(/不支援練習歷程/);
    const failure = await createHttpApi('', respond(422, adviceFailure)).advise!({ version: 2, attemptId: ID });
    expect(failure.ok).toBe(false);
  });
});

describe('fixture follow API', () => {
  it('is idempotent per attempt header and lists newest attempts with saved advice', async () => {
    const api = createFixtureFollowApi();
    const first = await api.score(request(), ID);
    const again = await api.score(request(), ID);
    expect(first.ok && again.ok && first.requestId === again.requestId).toBe(true);
    const changed = { ...request(), performance: [] };
    expect((await api.score(changed, ID)).ok).toBe(false);
    if (!first.ok) throw new Error('expected success');
    const advice = await api.advise({ version: 2, attemptId: first.requestId });
    expect(advice.ok).toBe(true);
    const list = await api.listAttempts();
    expect(list.ok && list.attempts[0].advice?.targetBpm).toBe(80);
  });
});

describe('pads', () => {
  it('moves an input to the newly learned drum and reports missing drums per device', () => {
    const base = { inputId: 'in', inputName: 'Pad', channel: 10 };
    let { bindings } = bindPad([], { ...base, note: 36, instrumentId: 'kick' });
    const moved = bindPad(bindings, { ...base, note: 36, instrumentId: 'snare' });
    expect(moved.movedFrom).toBe('kick');
    bindings = moved.bindings;
    expect(bindings).toHaveLength(1);
    expect(resolvePad(bindings, { inputId: 'in', channel: 10, note: 36 })).toBe('snare');
    expect(resolvePad(bindings, { inputId: 'other', channel: 10, note: 36 })).toBeNull();
    expect(missingInstruments(bindings, 'in', request().pattern)).toEqual(['kick', 'hihat']);
  });

  it('captures only bound positive hits inside [0, durationMs)', () => {
    const performance: { instrumentId: 'kick' | 'snare' | 'hihat'; timeMs: number }[] = [];
    expect(capture(performance, 'kick', 90, 999, 1000, 12000)).toBe(false); // count-in
    expect(capture(performance, 'kick', 90, 1000, 1000, 12000)).toBe(true); // 0 ms
    expect(capture(performance, null, 90, 1500, 1000, 12000)).toBe(false); // unbound
    expect(capture(performance, 'snare', 0, 1500, 1000, 12000)).toBe(false); // velocity 0
    expect(capture(performance, 'snare', 90, 13000, 1000, 12000)).toBe(false); // == durationMs
    expect(capture(performance, 'hihat', 90, 12999.5, 1000, 12000)).toBe(true);
    expect(performance).toEqual([{ instrumentId: 'kick', timeMs: 0 }, { instrumentId: 'hihat', timeMs: 11999.5 }]);
  });
});
