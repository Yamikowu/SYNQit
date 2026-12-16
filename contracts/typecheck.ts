// Compile-time integration examples; no runtime service implementation.
import type { PracticeRequest, PracticePattern, ValidationResult, GenerationResponse, ScoreResponse } from './index';
import type { PracticeAdviceResponse, PracticeAttemptsResponse } from './index';
export const request: PracticeRequest = { version: 2, clientRequestId: 'client-1', style: 'rock', difficulty: 'beginner', targetBpm: 80, focus: 'steady_backbeat', allowedInstruments: ['kick', 'snare', 'hihat'] };
export const pattern: PracticePattern = { version: 1, bpm: 80, bars: 4, timeSignature: [4, 4], events: [{ beat: 0, instrumentId: 'kick', velocity: 100 }] };
export const result: ValidationResult = { passed: false, errors: [{ code: 'SCHEMA_INVALID', path: '/pattern', message: 'Invalid candidate' }] };
export function display(response: GenerationResponse): string { return response.ok ? response.explanation : response.error.message; }
export function scoreDisplay(response: ScoreResponse): number | string { return response.ok ? response.result.accuracy : response.error.message; }
export function adviceDisplay(response: PracticeAdviceResponse): string { return response.ok ? response.feedback?.tip ?? response.advice?.message ?? '' : response.error.message; }
export function attemptCount(response: PracticeAttemptsResponse): number { return response.ok ? response.attempts.length : 0; }
// @ts-expect-error Unsupported difficulty must be rejected by TS as well as Schema.
export const badDifficulty: PracticeRequest['difficulty'] = 'expert';
// @ts-expect-error A successful response must include the validated pattern and metadata.
export const incomplete: GenerationResponse = { version: 2, ok: true };

// @ts-expect-error Source-song requests were removed in Contract v2.
export const oldSongId: PracticeRequest["songId"] = "old-song";
