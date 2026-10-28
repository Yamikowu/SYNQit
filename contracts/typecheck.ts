// Compile-time integration examples; no runtime service implementation.
import type { PracticeRequest, PracticePattern, ValidationResult, GenerationResponse, GeneratePractice, ValidatePractice, ScorePerformance } from './index';
export const request: PracticeRequest = { version: 1, clientRequestId: 'client-1', songId: 'demo-original-01', sourceVersion: '1', difficulty: 'beginner', targetBpm: 80 };
export const pattern: PracticePattern = { version: 1, bpm: 80, bars: 4, timeSignature: [4, 4], events: [{ beat: 0, instrumentId: 'kick', velocity: 100 }] };
export const result: ValidationResult = { passed: false, errors: [{ code: 'SCHEMA_INVALID', path: '/pattern', message: 'Invalid candidate' }] };
export function display(response: GenerationResponse): string { return response.ok ? response.explanation : response.error.message; }
export type Interfaces = { generate: GeneratePractice; validate: ValidatePractice; score: ScorePerformance };
// @ts-expect-error Unsupported difficulty must be rejected by TS as well as Schema.
export const badDifficulty: PracticeRequest['difficulty'] = 'expert';
// @ts-expect-error A successful response must include the validated pattern and metadata.
export const incomplete: GenerationResponse = { version: 1, ok: true };
