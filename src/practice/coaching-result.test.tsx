// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Advice, PracticeFeedback, ScoreSuccess } from '../../contracts';
import requestJson from '../../contracts/examples/score-request.json';
import successJson from '../../contracts/examples/score-success.json';
import FollowResult from './FollowResult';
import { validateScoreRequest } from './follow-contract';
import { scoreFocus } from './score-focus';
import type { ScoredTake } from './useFollow';

it('uses the verified feedback and its exercise and hides playback for feedback alone', () => {
  const request = validateScoreRequest(requestJson);
  const success = successJson as ScoreSuccess;
  const fallback = scoreFocus(request.pattern, success.result)!;
  const feedback: PracticeFeedback = { rulesVersion: 'coach-v1', observation: '第一拍在準時範圍內。',
    method: 'repeat_and_check', tip: '維持原速循環完整段。', citations: [{ eventIndex: 0, timing: 'on_time' }] };
  const exercise: Advice = { action: 'repeat', targetBpm: request.pattern.bpm, evidence: [{ metric: 'hitCount', value: 47 }],
    drill: { startBeat: 0, beatCount: 16, instrumentId: null, citations: feedback.citations },
    nextPattern: request.pattern, message: feedback.tip };
  const scored: ScoredTake = { takeId: success.requestId, request, success: { ...success, focusedAdvice: fallback, coaching: feedback, coachingExercise: fallback },
    source: 'keyboard', inputName: '鍵盤', clock: { startPerfMs: 0, durationMs: 12000, beatMs: 750, countInBeats: 4, clockSource: 'currentTime' } };
  const props = { scored, adviceStatus: 'ready' as const, adviceError: null, onRetryAdvice: vi.fn(),
    onUseAdvice: vi.fn(), onGenerateFromAdvice: vi.fn(), onStages: vi.fn(), fixture: false };
  const review = { version: 2 as const, ok: true as const, requestId: success.requestId, attemptId: success.requestId, feedback, coachingStatus: { feedback: 'verified' as const, exercise: 'verified' as const } };
  const view = render(<FollowResult {...props} advice={{ ...review, advice: exercise }} />);
  view.rerender(<FollowResult {...props} adviceStatus="loading" advice={null} />);
  expect(screen.queryByRole('button', { name: /套用建議/ })).toBeNull();
  view.rerender(<FollowResult {...props} advice={{ ...review, advice: fallback, coachingStatus: { feedback: 'verified', exercise: 'score' } }} />);
  expect(screen.queryByRole('button', { name: /套用建議/ })).toBeNull();
  view.rerender(<FollowResult {...props} advice={{ ...review, advice: exercise }} />);
  expect(screen.getByText(feedback.observation!)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /套用建議/ }));
  expect(props.onUseAdvice).toHaveBeenCalledWith(exercise);
  fireEvent.click(screen.getByRole('button', { name: '自訂練習' }));
  expect(props.onGenerateFromAdvice).toHaveBeenCalledWith(expect.stringContaining(feedback.tip), [0]);
  view.rerender(<FollowResult {...props} advice={review} />);
  expect(screen.queryByRole('button', { name: /套用建議/ })).toBeNull();
});
