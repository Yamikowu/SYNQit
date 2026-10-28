// Contract v1. JSON Schema is the cross-language wire-format source of truth.
// TypeScript types do not validate untrusted input or encode numeric constraints.

export type PatternEvent = {
  beat: number;
  instrumentId: "kick" | "snare" | "hihat";
  velocity: number;
};

export type PracticePattern = {
  version: 1;
  bpm: number;
  timeSignature: readonly [4, 4];
  bars: 4;
  events: Array<PatternEvent>;
};

export type SongExcerpt = {
  version: 1;
  songId: string;
  sourceVersion: string;
  title: string;
  attribution: string;
  pattern: PracticePattern;
};

export type SongSummary = {
  songId: string;
  sourceVersion: string;
  title: string;
  bpm: number;
  bars: 4;
  timeSignature: readonly [4, 4];
};

export type PracticeRequest = {
  version: 1;
  clientRequestId: string;
  songId: string;
  sourceVersion: string;
  difficulty: "beginner" | "standard";
  targetBpm: number;
};

export type PlannerCandidate = {
  pattern: PracticePattern;
  explanation: string;
};

export type GenerationMetadata = {
  provider: string;
  model: string;
  promptVersion: string;
};

export type ValidationIssue = {
  code: "SCHEMA_INVALID" | "BPM_MISMATCH" | "EVENTS_NOT_SORTED" | "DUPLICATE_EVENT" | "OFF_DIFFICULTY_GRID" | "TOO_MANY_SIMULTANEOUS" | "MISSING_REQUIRED_BEAT";
  path: string;
  message: string;
};

export type ValidationResult = ({
  passed: true;
  errors: Array<ValidationIssue>;
}) | ({
  passed: false;
  errors: Array<ValidationIssue>;
});

export type GenerationSuccess = {
  version: 1;
  ok: true;
  requestId: string;
  clientRequestId: string;
  songId: string;
  sourceVersion: string;
  difficulty: "beginner" | "standard";
  pattern: PracticePattern;
  explanation: string;
  generation: GenerationMetadata;
  validation: {
  passed: true;
  errors: Array<ValidationIssue>;
};
};

export type ApiError = {
  code: "INVALID_REQUEST" | "SONG_NOT_FOUND" | "SOURCE_VERSION_MISMATCH" | "LLM_UNAVAILABLE" | "LLM_TIMEOUT" | "LLM_OUTPUT_INVALID" | "VALIDATION_FAILED" | "INTERNAL_ERROR";
  message: string;
  validation?: ValidationResult;
};

export type ApiFailure = {
  version: 1;
  ok: false;
  requestId: string;
  clientRequestId?: string;
  error: ApiError;
};

export type GenerationResponse = (GenerationSuccess) | (ApiFailure);

export type SongListResponse = {
  version: 1;
  songs: Array<SongSummary>;
};

export type PerformanceEvent = {
  instrumentId: "kick" | "snare" | "hihat";
  timeMs: number;
};

export type ScoreOptions = {
  hitWindowMs: number;
};

export type ScoreRequest = {
  version: 1;
  pattern: PracticePattern;
  performance: Array<PerformanceEvent>;
  options: ScoreOptions;
};

export type ScoreMatch = {
  patternEventIndex: number;
  performanceEventIndex: number;
  offsetMs: number;
};

export type ScoreResult = {
  version: 1;
  expectedCount: number;
  performedCount: number;
  hitCount: number;
  missCount: number;
  extraCount: number;
  accuracy: number;
  meanAbsoluteOffsetMs: (number) | (null);
  matches: Array<ScoreMatch>;
  missedPatternEventIndices: Array<number>;
  extraPerformanceEventIndices: Array<number>;
};

export type GeneratePractice = (source: SongExcerpt, request: PracticeRequest) => Promise<{ candidate: unknown; generation: GenerationMetadata }>;
export type ValidatePractice = (source: SongExcerpt, request: PracticeRequest, candidate: unknown) => ValidationResult;
export type ScorePerformance = (pattern: PracticePattern, performance: PerformanceEvent[], options: ScoreOptions) => ScoreResult;
