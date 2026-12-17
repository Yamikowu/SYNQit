"""Generated Contract v2 wire types; do not edit by hand.
Run scripts/generate-contract-types.py after changing schema.json.
HTTP keys stay camelCase; TypedDict does not validate runtime values.
"""
from __future__ import annotations

from typing import Literal, NotRequired, Protocol, TypedDict, TypeAlias

Style: TypeAlias = Literal['rock', 'funk', 'hiphop']

Difficulty: TypeAlias = Literal['beginner', 'standard', 'advanced']

Focus: TypeAlias = Literal['steady_backbeat', 'offbeat_hihat', 'kick_coordination']

InstrumentId: TypeAlias = Literal['kick', 'snare', 'hihat']

class PatternEvent(TypedDict):
    beat: float
    instrumentId: Literal['kick', 'snare', 'hihat']
    velocity: int

class PracticePattern(TypedDict):
    version: Literal[1]
    bpm: int
    timeSignature: list[Literal[4]]
    bars: Literal[4]
    events: list[PatternEvent]

class PracticeRequest(TypedDict):
    version: Literal[2]
    clientRequestId: str
    style: Style
    difficulty: Difficulty
    targetBpm: int
    focus: Focus
    allowedInstruments: list[InstrumentId]

class PlannerCandidate(TypedDict):
    pattern: PracticePattern
    explanation: str

class GenerationMetadata(TypedDict):
    provider: str
    model: str
    promptVersion: str

class ValidationIssue(TypedDict):
    code: Literal['SCHEMA_INVALID', 'BPM_MISMATCH', 'EVENTS_NOT_SORTED', 'DUPLICATE_EVENT', 'OFF_DIFFICULTY_GRID', 'TOO_MANY_SIMULTANEOUS', 'INSTRUMENT_NOT_ALLOWED', 'FOCUS_REQUIREMENT_MISSING', 'ADVANCED_VARIATION_MISSING', 'PRACTICE_TARGET_NOT_CHANGED']
    path: str
    message: str

class ValidationResultValue1(TypedDict):
    passed: Literal[True]
    errors: list[ValidationIssue]

class ValidationResultValue2(TypedDict):
    passed: Literal[False]
    errors: list[ValidationIssue]

ValidationResult: TypeAlias = ValidationResultValue1 | ValidationResultValue2

class GenerationRepair(TypedDict):
    addedEventCount: int

class GenerationSuccessValidation(TypedDict):
    passed: Literal[True]
    errors: list[ValidationIssue]

class GenerationSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    clientRequestId: str
    pattern: PracticePattern
    explanation: str
    repair: NotRequired[GenerationRepair]
    generation: GenerationMetadata
    validation: GenerationSuccessValidation
    request: PracticeRequest

class ApiError(TypedDict):
    code: Literal['INVALID_REQUEST', 'LLM_UNAVAILABLE', 'LLM_TIMEOUT', 'LLM_OUTPUT_INVALID', 'VALIDATION_FAILED', 'INTERNAL_ERROR']
    message: str
    validation: NotRequired[ValidationResult]

class ApiFailure(TypedDict):
    version: Literal[2]
    ok: Literal[False]
    requestId: str
    clientRequestId: NotRequired[str]
    error: ApiError

GenerationResponse: TypeAlias = GenerationSuccess | ApiFailure

class StyleOption(TypedDict):
    id: Style
    label: str
    description: str

class DifficultyOption(TypedDict):
    id: Difficulty
    label: str
    description: str

class FocusOption(TypedDict):
    id: Focus
    label: str
    description: str
    requiredInstrument: InstrumentId

class OptionsResponse(TypedDict):
    version: Literal[2]
    styles: list[StyleOption]
    difficulties: list[DifficultyOption]
    focuses: list[FocusOption]
    allowedInstruments: list[InstrumentId]
    minBpm: Literal[40]
    maxBpm: Literal[200]
    bars: Literal[4]
    timeSignature: list[Literal[4]]

class PerformanceEvent(TypedDict):
    instrumentId: Literal['kick', 'snare', 'hihat']
    timeMs: float

class ScoreOptions(TypedDict):
    hitWindowMs: float

class ScoreRequest(TypedDict):
    version: Literal[2]
    pattern: PracticePattern
    performance: list[PerformanceEvent]
    options: ScoreOptions

class ScoreMatch(TypedDict):
    patternEventIndex: int
    performanceEventIndex: int
    offsetMs: float

ScoreResultMeanAbsoluteOffsetMs1: TypeAlias = float

ScoreResultMeanAbsoluteOffsetMs2: TypeAlias = None

class ScoreResult(TypedDict):
    version: Literal[1]
    expectedCount: int
    performedCount: int
    hitCount: int
    missCount: int
    extraCount: int
    accuracy: float
    meanAbsoluteOffsetMs: ScoreResultMeanAbsoluteOffsetMs1 | ScoreResultMeanAbsoluteOffsetMs2
    matches: list[ScoreMatch]
    missedPatternEventIndices: list[int]
    extraPerformanceEventIndices: list[int]

class ScoreSuccess(TypedDict):
    coachingStatus: NotRequired[CoachingStatus]
    coaching: NotRequired[PracticeFeedback]
    coachingExercise: NotRequired[Advice]
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    result: ScoreResult
    focusedAdvice: NotRequired[Advice]

ScoreResponse: TypeAlias = ScoreSuccess | ApiFailure

ConditionField: TypeAlias = Literal['style', 'difficulty', 'targetBpm', 'focus', 'allowedInstruments']

class InterpretationIssue(TypedDict):
    kind: Literal['ambiguous', 'conflict', 'unsupported']
    message: str

class InterpretationExtractionConditions(TypedDict):
    style: NotRequired[Style]
    difficulty: NotRequired[Difficulty]
    targetBpm: NotRequired[int]
    focus: NotRequired[Focus]
    allowedInstruments: NotRequired[list[InstrumentId]]

class InterpretationExtraction(TypedDict):
    conditions: InterpretationExtractionConditions
    issues: list[InterpretationIssue]

class InterpretationRequest(TypedDict):
    version: Literal[2]
    clientRequestId: str
    inputText: str
    defaults: PracticeRequest

class InterpretationResultValue1(TypedDict):
    status: Literal['ready']
    resolvedRequest: PracticeRequest
    defaultedFields: list[ConditionField]

class InterpretationResultValue2(TypedDict):
    status: Literal['needs_revision']
    issues: list[InterpretationIssue]

InterpretationResult: TypeAlias = InterpretationResultValue1 | InterpretationResultValue2

class InterpretationSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    clientRequestId: str
    inputText: str
    defaults: PracticeRequest
    generation: GenerationMetadata
    interpretation: InterpretationResult

InterpretationResponse: TypeAlias = InterpretationSuccess | ApiFailure

class ExperimentalGenerationSuccessVerification(TypedDict):
    status: Literal['skipped']

class ExperimentalGenerationSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    clientRequestId: str
    generation: GenerationMetadata
    request: PracticeRequest
    candidateJson: str
    verification: ExperimentalGenerationSuccessVerification
    rawModelText: NotRequired[str]

ExperimentalGenerationResponse: TypeAlias = ExperimentalGenerationSuccess | ApiFailure

class ResponseInspectionSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    stage: Literal['interpretation', 'generation']
    rawModelText: NotRequired[str]
    candidateJson: NotRequired[str]
    generation: NotRequired[GenerationMetadata]
    validation: NotRequired[ValidationResult]
    verificationMode: NotRequired[Literal['enforced', 'skipped']]
    errorCode: NotRequired[Literal['INVALID_REQUEST', 'LLM_UNAVAILABLE', 'LLM_TIMEOUT', 'LLM_OUTPUT_INVALID', 'VALIDATION_FAILED', 'INTERNAL_ERROR']]
    providerErrorCode: NotRequired[int]

ResponseInspectionResponse: TypeAlias = ResponseInspectionSuccess | ApiFailure

class ChatPracticeRequest(TypedDict):
    version: Literal[2]
    clientRequestId: str
    inputText: str
    defaults: PracticeRequest
    verify: bool
    history: NotRequired[list[ChatContextTurn]]
    currentPractice: NotRequired[ChatCurrentPractice]
    previousPattern: NotRequired[PracticePattern]
    referencePattern: NotRequired[PracticePattern]
    referenceDifficulty: NotRequired[Difficulty]
    practiceTargetIndices: NotRequired[list[int]]

class ChatPracticeSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: str
    clientRequestId: str
    inputText: str
    reply: str
    generation: GenerationMetadata
    request: NotRequired[PracticeRequest]
    candidateJson: NotRequired[str]
    repair: NotRequired[GenerationRepair]
    verification: Literal['none', 'skipped', 'passed', 'rejected']
    validation: NotRequired[ValidationResult]

ChatPracticeResponse: TypeAlias = ChatPracticeSuccess | ApiFailure

class ChatContextTurn(TypedDict):
    requestId: str
    inputText: str
    reply: str

class ChatCurrentPractice(TypedDict):
    requestId: str
    request: NotRequired[PracticeRequest]
    candidateJson: NotRequired[str]
    verification: Literal['none', 'skipped', 'passed', 'rejected']

AttemptId: TypeAlias = str

EvidenceMetric: TypeAlias = Literal['hitCount', 'missCount', 'extraCount', 'lateCount', 'earlyCount', 'meanAbsoluteOffsetMs']

class AdviceEvidence(TypedDict):
    metric: EvidenceMetric
    value: float

class AdviceProposal(TypedDict):
    action: Literal['repeat', 'slow_down']
    targetBpm: int
    evidence: list[AdviceEvidence]
    drill: NotRequired[PracticeDrill]

CoachingMethod: TypeAlias = Literal['isolate_then_add', 'count_subdivisions', 'play_with_click', 'repeat_and_check']

class TutorFeedback(TypedDict):
    method: CoachingMethod
    citations: list[DrillCitation]

class CoachingStatus(TypedDict):
    feedback: Literal['score', 'verified', 'legacy', 'unavailable']
    exercise: Literal['score', 'verified', 'unavailable']

class PracticeFeedback(TypedDict):
    observation: NotRequired[str]
    rulesVersion: NotRequired[Literal['coach-v1']]
    tip: str
    method: NotRequired[CoachingMethod]
    citations: list[DrillCitation]

TutorReviewExercise2: TypeAlias = None

class TutorReview(TypedDict):
    feedback: TutorFeedback
    exercise: AdviceProposal | TutorReviewExercise2

class AdviceVerdict(TypedDict):
    feedbackApproved: NotRequired[bool]
    approved: bool
    diagnostics: list[str]

AttemptEvidenceMeanAbsoluteOffsetMs1: TypeAlias = float

AttemptEvidenceMeanAbsoluteOffsetMs2: TypeAlias = None

class AttemptEvidence(TypedDict):
    attemptId: AttemptId
    bpm: int
    hitCount: int
    missCount: int
    extraCount: int
    lateCount: int
    earlyCount: int
    meanAbsoluteOffsetMs: AttemptEvidenceMeanAbsoluteOffsetMs1 | AttemptEvidenceMeanAbsoluteOffsetMs2

class Advice(TypedDict):
    action: Literal['repeat', 'slow_down']
    targetBpm: int
    evidence: list[AdviceEvidence]
    message: str
    nextPattern: PracticePattern
    drill: NotRequired[PracticeDrill]
    source: NotRequired[Literal['score_fallback', 'score_focused']]

class PracticeAdviceRequest(TypedDict):
    version: Literal[2]
    attemptId: AttemptId

class PracticeAdviceSuccess(TypedDict):
    coachingStatus: NotRequired[CoachingStatus]
    version: Literal[2]
    ok: Literal[True]
    requestId: AttemptId
    attemptId: AttemptId
    advice: NotRequired[Advice]
    feedback: NotRequired[PracticeFeedback]

PracticeAdviceResponse: TypeAlias = PracticeAdviceSuccess | ApiFailure

PracticeAttemptAdvice2: TypeAlias = None

class PracticeAttempt(TypedDict):
    coachingStatus: NotRequired[CoachingStatus]
    feedback: NotRequired[PracticeFeedback]
    attemptId: AttemptId
    createdAt: str
    bpm: int
    durationMs: float
    result: ScoreResult
    advice: Advice | PracticeAttemptAdvice2

class PracticeAttemptsSuccess(TypedDict):
    version: Literal[2]
    ok: Literal[True]
    requestId: AttemptId
    attempts: list[PracticeAttempt]

PracticeAttemptsResponse: TypeAlias = PracticeAttemptsSuccess | ApiFailure

EventTiming: TypeAlias = Literal['early', 'on_time', 'late', 'missed']

class DrillCitation(TypedDict):
    eventIndex: int
    timing: EventTiming

PracticeDrillInstrumentId2: TypeAlias = None

class PracticeDrill(TypedDict):
    startBeat: int
    beatCount: Literal[1, 2, 4, 8, 16]
    instrumentId: InstrumentId | PracticeDrillInstrumentId2
    citations: list[DrillCitation]

AttemptTimingEventOffsetMs1: TypeAlias = float

AttemptTimingEventOffsetMs2: TypeAlias = None

class AttemptTimingEvent(TypedDict):
    beat: float
    instrumentId: InstrumentId
    offsetMs: AttemptTimingEventOffsetMs1 | AttemptTimingEventOffsetMs2
    timing: EventTiming

class AttemptTiming(TypedDict):
    attemptId: AttemptId
    onTimeWindowMs: Literal[30]
    events: list[AttemptTimingEvent]

class PlannerResult(TypedDict):
    candidate: object
    generation: GenerationMetadata

class GeneratePractice(Protocol):
    async def __call__(self, request: PracticeRequest) -> PlannerResult: ...

class ValidatePractice(Protocol):
    def __call__(self, request: PracticeRequest, candidate: object) -> ValidationResult: ...

class ScorePerformance(Protocol):
    def __call__(self, pattern: PracticePattern, performance: list[PerformanceEvent], options: ScoreOptions) -> ScoreResult: ...
