// Generated Contract v2 HTTP wire types. Do not edit by hand.
// Source: schema.json; numeric and semantic constraints require runtime validation.

export type Style = "rock" | "funk" | "hiphop";

export type Difficulty = "beginner" | "standard" | "advanced";

export type Focus = "steady_backbeat" | "offbeat_hihat" | "kick_coordination";

export type InstrumentId = "kick" | "snare" | "hihat";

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

export type PracticeRequest = {
  version: 2;
  clientRequestId: string;
  style: Style;
  difficulty: Difficulty;
  targetBpm: number;
  focus: Focus;
  allowedInstruments: Array<InstrumentId>;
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
  code: "SCHEMA_INVALID" | "BPM_MISMATCH" | "EVENTS_NOT_SORTED" | "DUPLICATE_EVENT" | "OFF_DIFFICULTY_GRID" | "TOO_MANY_SIMULTANEOUS" | "INSTRUMENT_NOT_ALLOWED" | "FOCUS_REQUIREMENT_MISSING" | "ADVANCED_VARIATION_MISSING" | "PRACTICE_TARGET_NOT_CHANGED";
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

export type GenerationRepair = {
  addedEventCount: number;
};

export type GenerationSuccess = {
  version: 2;
  ok: true;
  requestId: string;
  clientRequestId: string;
  pattern: PracticePattern;
  explanation: string;
  repair?: GenerationRepair;
  generation: GenerationMetadata;
  validation: {
  passed: true;
  errors: Array<ValidationIssue>;
};
  request: PracticeRequest;
};

export type ApiError = {
  code: "INVALID_REQUEST" | "LLM_UNAVAILABLE" | "LLM_TIMEOUT" | "LLM_OUTPUT_INVALID" | "VALIDATION_FAILED" | "INTERNAL_ERROR";
  message: string;
  validation?: ValidationResult;
};

export type ApiFailure = {
  version: 2;
  ok: false;
  requestId: string;
  clientRequestId?: string;
  error: ApiError;
};

export type GenerationResponse = (GenerationSuccess) | (ApiFailure);

export type StyleOption = {
  id: Style;
  label: string;
  description: string;
};

export type DifficultyOption = {
  id: Difficulty;
  label: string;
  description: string;
};

export type FocusOption = {
  id: Focus;
  label: string;
  description: string;
  requiredInstrument: InstrumentId;
};

export type OptionsResponse = {
  version: 2;
  styles: Array<StyleOption>;
  difficulties: Array<DifficultyOption>;
  focuses: Array<FocusOption>;
  allowedInstruments: Array<InstrumentId>;
  minBpm: 40;
  maxBpm: 200;
  bars: 4;
  timeSignature: readonly [4, 4];
};

export type PerformanceEvent = {
  instrumentId: "kick" | "snare" | "hihat";
  timeMs: number;
};

export type ScoreOptions = {
  hitWindowMs: number;
};

export type ScoreRequest = {
  version: 2;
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

export type ScoreSuccess = {
  coachingStatus?: CoachingStatus;
  coaching?: PracticeFeedback;
  coachingExercise?: Advice;
  version: 2;
  ok: true;
  requestId: string;
  result: ScoreResult;
  focusedAdvice?: Advice;
};

export type ScoreResponse = (ScoreSuccess) | (ApiFailure);

export type ConditionField = "style" | "difficulty" | "targetBpm" | "focus" | "allowedInstruments";

export type InterpretationIssue = {
  kind: "ambiguous" | "conflict" | "unsupported";
  message: string;
};

export type InterpretationExtraction = {
  conditions: {
  style?: Style;
  difficulty?: Difficulty;
  targetBpm?: number;
  focus?: Focus;
  allowedInstruments?: Array<InstrumentId>;
};
  issues: Array<InterpretationIssue>;
};

export type InterpretationRequest = {
  version: 2;
  clientRequestId: string;
  inputText: string;
  defaults: PracticeRequest;
};

export type InterpretationResult = ({
  status: "ready";
  resolvedRequest: PracticeRequest;
  defaultedFields: Array<ConditionField>;
}) | ({
  status: "needs_revision";
  issues: Array<InterpretationIssue>;
});

export type InterpretationSuccess = {
  version: 2;
  ok: true;
  requestId: string;
  clientRequestId: string;
  inputText: string;
  defaults: PracticeRequest;
  generation: GenerationMetadata;
  interpretation: InterpretationResult;
};

export type InterpretationResponse = (InterpretationSuccess) | (ApiFailure);

export type ExperimentalGenerationSuccess = {
  version: 2;
  ok: true;
  requestId: string;
  clientRequestId: string;
  generation: GenerationMetadata;
  request: PracticeRequest;
  candidateJson: string;
  verification: {
  status: "skipped";
};
  rawModelText?: string;
};

export type ExperimentalGenerationResponse = (ExperimentalGenerationSuccess) | (ApiFailure);

export type ResponseInspectionSuccess = {
  version: 2;
  ok: true;
  requestId: string;
  stage: "interpretation" | "generation";
  rawModelText?: string;
  candidateJson?: string;
  generation?: GenerationMetadata;
  validation?: ValidationResult;
  verificationMode?: "enforced" | "skipped";
  errorCode?: "INVALID_REQUEST" | "LLM_UNAVAILABLE" | "LLM_TIMEOUT" | "LLM_OUTPUT_INVALID" | "VALIDATION_FAILED" | "INTERNAL_ERROR";
  providerErrorCode?: number;
};

export type ResponseInspectionResponse = (ResponseInspectionSuccess) | (ApiFailure);

export type ChatPracticeRequest = {
  version: 2;
  clientRequestId: string;
  inputText: string;
  defaults: PracticeRequest;
  verify: boolean;
  history?: Array<ChatContextTurn>;
  currentPractice?: ChatCurrentPractice;
  previousPattern?: PracticePattern;
  referencePattern?: PracticePattern;
  referenceDifficulty?: Difficulty;
  practiceTargetIndices?: Array<number>;
};

export type ChatPracticeSuccess = {
  version: 2;
  ok: true;
  requestId: string;
  clientRequestId: string;
  inputText: string;
  reply: string;
  generation: GenerationMetadata;
  request?: PracticeRequest;
  candidateJson?: string;
  repair?: GenerationRepair;
  verification: "none" | "skipped" | "passed" | "rejected";
  validation?: ValidationResult;
};

export type ChatPracticeResponse = (ChatPracticeSuccess) | (ApiFailure);

export type ChatContextTurn = {
  requestId: string;
  inputText: string;
  reply: string;
};

export type ChatCurrentPractice = {
  requestId: string;
  request?: PracticeRequest;
  candidateJson?: string;
  verification: "none" | "skipped" | "passed" | "rejected";
};

export type AttemptId = string;

export type EvidenceMetric = "hitCount" | "missCount" | "extraCount" | "lateCount" | "earlyCount" | "meanAbsoluteOffsetMs";

export type AdviceEvidence = {
  metric: EvidenceMetric;
  value: number;
};

export type AdviceProposal = {
  action: "repeat" | "slow_down";
  targetBpm: number;
  evidence: Array<AdviceEvidence>;
  drill?: PracticeDrill;
};

export type CoachingMethod = "isolate_then_add" | "count_subdivisions" | "play_with_click" | "repeat_and_check";

export type TutorFeedback = {
  method: CoachingMethod;
  citations: Array<DrillCitation>;
};

export type CoachingStatus = {
  feedback: "score" | "verified" | "legacy" | "unavailable";
  exercise: "score" | "verified" | "unavailable";
};

export type PracticeFeedback = {
  observation?: string;
  rulesVersion?: "coach-v1";
  tip: string;
  method?: CoachingMethod;
  citations: Array<DrillCitation>;
};

export type TutorReview = {
  feedback: TutorFeedback;
  exercise: (AdviceProposal) | (null);
};

export type AdviceVerdict = {
  feedbackApproved?: boolean;
  approved: boolean;
  diagnostics: Array<string>;
};

export type AttemptEvidence = {
  attemptId: AttemptId;
  bpm: number;
  hitCount: number;
  missCount: number;
  extraCount: number;
  lateCount: number;
  earlyCount: number;
  meanAbsoluteOffsetMs: (number) | (null);
};

export type Advice = {
  action: "repeat" | "slow_down";
  targetBpm: number;
  evidence: Array<AdviceEvidence>;
  message: string;
  nextPattern: PracticePattern;
  drill?: PracticeDrill;
  source?: "score_fallback" | "score_focused";
};

export type PracticeAdviceRequest = {
  version: 2;
  attemptId: AttemptId;
};

export type PracticeAdviceSuccess = {
  coachingStatus?: CoachingStatus;
  version: 2;
  ok: true;
  requestId: AttemptId;
  attemptId: AttemptId;
  advice?: Advice;
  feedback?: PracticeFeedback;
};

export type PracticeAdviceResponse = (PracticeAdviceSuccess) | (ApiFailure);

export type PracticeAttempt = {
  coachingStatus?: CoachingStatus;
  feedback?: PracticeFeedback;
  attemptId: AttemptId;
  createdAt: string;
  bpm: number;
  durationMs: number;
  result: ScoreResult;
  advice: (Advice) | (null);
};

export type PracticeAttemptsSuccess = {
  version: 2;
  ok: true;
  requestId: AttemptId;
  attempts: Array<PracticeAttempt>;
};

export type PracticeAttemptsResponse = (PracticeAttemptsSuccess) | (ApiFailure);

export type EventTiming = "early" | "on_time" | "late" | "missed";

export type DrillCitation = {
  eventIndex: number;
  timing: EventTiming;
};

export type PracticeDrill = {
  startBeat: number;
  beatCount: 1 | 2 | 4 | 8 | 16;
  instrumentId: (InstrumentId) | (null);
  citations: Array<DrillCitation>;
};

export type AttemptTimingEvent = {
  beat: number;
  instrumentId: InstrumentId;
  offsetMs: (number) | (null);
  timing: EventTiming;
};

export type AttemptTiming = {
  attemptId: AttemptId;
  onTimeWindowMs: 30;
  events: Array<AttemptTimingEvent>;
};
