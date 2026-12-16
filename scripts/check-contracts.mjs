// Dependency-free conformance checks for this contract's schema vocabulary only.
// Not a general JSON Schema implementation or the production Verifier.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (name) => JSON.parse(readFileSync(new URL(`../contracts/${name}`, import.meta.url), 'utf8'));
const schema = read('schema.json');
const supported = new Set(['$ref', 'type', 'const', 'enum', 'oneOf', 'anyOf', 'additionalProperties', 'properties', 'required', 'items', 'minItems', 'maxItems', 'uniqueItems', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'pattern']);
function checkVocabulary(s) {
  for (const key of Object.keys(s)) assert(supported.has(key), `Unsupported schema keyword: ${key}`);
  for (const child of Object.values(s.properties ?? {})) checkVocabulary(child);
  if (s.items) checkVocabulary(s.items);
  for (const child of s.oneOf ?? []) checkVocabulary(child);
  for (const child of s.anyOf ?? []) checkVocabulary(child);
  if (s.$ref) assert(schema.$defs[s.$ref.split('/').at(-1)], `Missing ref ${s.$ref}`);
}
for (const s of Object.values(schema.$defs)) checkVocabulary(s);
function valid(s, value) {
  if (s.$ref) return valid(schema.$defs[s.$ref.split('/').at(-1)], value);
  if (s.oneOf) return s.oneOf.filter((child) => valid(child, value)).length === 1;
  if (s.anyOf && !s.anyOf.some((child) => valid(child, value))) return false;
  if (value && typeof value === 'object' && !Array.isArray(value) &&
      (s.required ?? []).some((key) => !Object.hasOwn(value, key))) return false;
  if ('const' in s && JSON.stringify(s.const) !== JSON.stringify(value)) return false;
  if (s.enum && !s.enum.includes(value)) return false;
  if (!s.type) return true;
  if (s.type === 'null') return value === null;
  if (s.type === 'boolean') return typeof value === 'boolean';
  if (s.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    if (s.additionalProperties === false && Object.keys(value).some((key) => !Object.hasOwn(s.properties, key))) return false;
    return Object.entries(value).every(([key, item]) => valid(s.properties[key], item));
  }
  if (s.type === 'array') return Array.isArray(value)
    && (s.minItems === undefined || value.length >= s.minItems)
    && (s.maxItems === undefined || value.length <= s.maxItems)
    && (!s.uniqueItems || new Set(value.map((v) => JSON.stringify(v))).size === value.length)
    && value.every((v) => valid(s.items, v));
  if (s.type === 'string') return typeof value === 'string'
    && (s.minLength === undefined || [...value].length >= s.minLength)
    && (s.maxLength === undefined || [...value].length <= s.maxLength)
    && (!s.pattern || new RegExp(s.pattern).test(value));
  if (s.type === 'number' || s.type === 'integer') return typeof value === 'number' && Number.isFinite(value)
    && (s.type !== 'integer' || Number.isInteger(value))
    && (s.minimum === undefined || value >= s.minimum)
    && (s.maximum === undefined || value <= s.maximum)
    && (s.exclusiveMinimum === undefined || value > s.exclusiveMinimum)
    && (s.exclusiveMaximum === undefined || value < s.exclusiveMaximum)
    && (s.multipleOf === undefined || Math.abs(value / s.multipleOf - Math.round(value / s.multipleOf)) < 1e-9);
  throw new Error(`Unsupported type: ${s.type}`);
}
const request = read('examples/practice-request.json');
const order = { kick: 0, snare: 1, hihat: 2 };
// Reference assertions for fixtures, not exported as application validation logic.
function semanticCodes(candidate, requestOverride = request) {
  const request = requestOverride;
  if (!valid(schema.$defs.PlannerCandidate, candidate)) return ['SCHEMA_INVALID'];
  const codes = new Set();
  const { pattern } = candidate;
  if (pattern.bpm !== request.targetBpm) codes.add('BPM_MISMATCH');
  const seen = new Set();
  const atBeat = new Map();
  pattern.events.forEach((event, i, events) => {
    const previous = events[i - 1];
    if (previous && (previous.beat > event.beat || (previous.beat === event.beat && order[previous.instrumentId] > order[event.instrumentId]))) codes.add('EVENTS_NOT_SORTED');
    const key = `${event.beat}:${event.instrumentId}`;
    if (seen.has(key)) codes.add('DUPLICATE_EVENT');
    if (!request.allowedInstruments.includes(event.instrumentId)) codes.add('INSTRUMENT_NOT_ALLOWED');
    seen.add(key);
    if (request.difficulty === 'beginner' && !Number.isInteger(event.beat / .5)) codes.add('OFF_DIFFICULTY_GRID');
    const instruments = atBeat.get(event.beat) ?? new Set();
    instruments.add(event.instrumentId); atBeat.set(event.beat, instruments);
  });
  if ([...atBeat.values()].some((s) => s.size > (request.difficulty === 'beginner' ? 2 : 3))) codes.add('TOO_MANY_SIMULTANEOUS');
  if (request.difficulty === 'advanced') {
    const bars = [0, 4, 8, 12].map(base => JSON.stringify(candidate.pattern.events
      .filter(event => event.beat >= base && event.beat < base + 4)
      .map(event => [event.beat - base, event.instrumentId])));
    const offbeat = candidate.pattern.events.filter(event => event.instrumentId !== 'hihat' && !Number.isInteger(event.beat));
    if (new Set(bars).size === 1 && offbeat.length < 2) codes.add('ADVANCED_VARIATION_MISSING');
  }
  for (const base of [0, 4, 8, 12]) {
    const focusOk = request.focus === 'steady_backbeat'
      ? [base + 1, base + 3].every((beat) => seen.has(`${beat}:snare`))
      : request.focus === 'kick_coordination'
        ? [base, base + 2].every((beat) => seen.has(`${beat}:kick`))
        : pattern.events.some((e) => e.instrumentId === 'hihat' && e.beat >= base && e.beat < base + 4 && e.beat % 1 === .5);
    if (!focusOk) codes.add('FOCUS_REQUIREMENT_MISSING');
  }
  return [...codes];
}
const manifest = read('examples/manifest.json');
for (const entry of manifest) {
  const value = read(`examples/${entry.file}`);
  assert.equal(valid(schema.$defs[entry.definition], value), entry.schemaValid, entry.file);
  if (entry.expectedValidationCode) assert(semanticCodes(value, entry.requestFile ? read(`examples/${entry.requestFile}`) : request).includes(entry.expectedValidationCode), entry.file);
  if (entry.expectedRequestError) {
    const required = { steady_backbeat: 'snare', offbeat_hihat: 'hihat', kick_coordination: 'kick' };
    assert(!value.allowedInstruments.includes(required[value.focus]), entry.file);
  }
}
assert.deepEqual(semanticCodes(read('examples/planner-candidate.json')), []);
const response = read('examples/generation-success.json');
assert.deepEqual(response.pattern, read('examples/planner-candidate.json').pattern);
assert.deepEqual(response.request, request);
assert.equal(response.clientRequestId, request.clientRequestId);
const options = read('examples/options-response.json');
for (const [key, definition] of [['styles', 'Style'], ['difficulties', 'Difficulty'], ['focuses', 'Focus']]) {
  assert.deepEqual(options[key].map((option) => option.id).sort(), [...schema.$defs[definition].enum].sort());
}
assert(!valid(schema.$defs.PracticeRequest, { ...request, songId: 'old-song' }));
// Exercise boundaries and extra-field rejection independently of the fixtures.
for (const bpm of [39, 201, 80.5]) assert(!valid(schema.$defs.PracticeRequest, { ...request, targetBpm: bpm }));
for (const bpm of [40, 200]) assert(valid(schema.$defs.PracticeRequest, { ...request, targetBpm: bpm }));
assert(!valid(schema.$defs.PracticeRequest, { ...request, apiKey: 'must-not-be-accepted' }));
assert(!valid(schema.$defs.ValidationResult, { passed: false, errors: [] }));
assert(!valid(schema.$defs.ValidationResult, { passed: true, errors: [{ code: 'SCHEMA_INVALID', path: '', message: 'error' }] }));
// Check scoring fixture against the documented one-to-one greedy rule.
const input = read('examples/score-request.json');
const expected = read('examples/score-result.json');
const pairs = [];
input.pattern.events.forEach((event, i) => input.performance.forEach((hit, j) => {
  const offsetMs = hit.timeMs - event.beat * 60000 / input.pattern.bpm;
  if (event.instrumentId === hit.instrumentId && Math.abs(offsetMs) <= input.options.hitWindowMs) pairs.push({ patternEventIndex: i, performanceEventIndex: j, offsetMs });
}));
pairs.sort((a, b) => Math.abs(a.offsetMs) - Math.abs(b.offsetMs) || a.patternEventIndex - b.patternEventIndex || a.performanceEventIndex - b.performanceEventIndex);
const usedExpected = new Set(), usedActual = new Set(), matches = [];
for (const p of pairs) if (!usedExpected.has(p.patternEventIndex) && !usedActual.has(p.performanceEventIndex)) {
  usedExpected.add(p.patternEventIndex); usedActual.add(p.performanceEventIndex); matches.push(p);
}
matches.sort((a, b) => a.patternEventIndex - b.patternEventIndex);
assert.deepEqual(expected.matches, matches);
assert.deepEqual(expected.missedPatternEventIndices, input.pattern.events.flatMap((_, i) => usedExpected.has(i) ? [] : [i]));
assert.deepEqual(expected.extraPerformanceEventIndices, input.performance.flatMap((_, i) => usedActual.has(i) ? [] : [i]));
assert.equal(expected.expectedCount, input.pattern.events.length);
assert.equal(expected.performedCount, input.performance.length);
assert.equal(expected.hitCount, matches.length);
assert.equal(expected.missCount, expected.expectedCount - matches.length);
assert.equal(expected.extraCount, expected.performedCount - matches.length);
assert.equal(expected.accuracy, matches.length / expected.expectedCount);
assert.equal(expected.meanAbsoluteOffsetMs, matches.length ? matches.reduce((sum, p) => sum + Math.abs(p.offsetMs), 0) / matches.length : null);
// Natural-language additions are separate: the original generation request stays closed.
const interpretationInput = read('examples/interpretation-request.json');
const understood = read('examples/interpretation-ready.json');
assert.equal(interpretationInput.clientRequestId, interpretationInput.defaults.clientRequestId);
assert.deepEqual(understood.defaults, interpretationInput.defaults);
assert.equal(understood.interpretation.resolvedRequest.clientRequestId, interpretationInput.clientRequestId);
for (const field of understood.interpretation.defaultedFields) {
  assert.deepEqual(understood.interpretation.resolvedRequest[field], interpretationInput.defaults[field]);
}
assert(!valid(schema.$defs.PracticeRequest, { ...request, inputText: 'must use the new endpoint' }));
assert(!valid(schema.$defs.InterpretationExtraction, { conditions: { style: 'jazz' }, issues: [] }));
assert(!valid(schema.$defs.InterpretationExtraction, { conditions: { targetBpm: 300 }, issues: [] }));
assert(!valid(schema.$defs.InterpretationResult, { status: 'needs_revision', issues: [] }));
assert(!valid(schema.$defs.InterpretationRequest, { ...interpretationInput, inputText: '' }));
assert(!valid(schema.$defs.InterpretationRequest, { ...interpretationInput, inputText: 'x'.repeat(2001) }));
const unverified = read('examples/generation-unverified.json');
assert(!valid(schema.$defs.GenerationResponse, unverified));
assert(valid(schema.$defs.ExperimentalGenerationResponse, unverified));
assert.equal(unverified.verification.status, 'skipped');
assert(!Object.hasOwn(unverified, 'validation'));
assert(!valid(schema.$defs.ExperimentalGenerationSuccess, { ...unverified, validation: { passed: true, errors: [] } }));
console.log(`Contract v2: ${Object.keys(schema.$defs).length} definitions, ${manifest.length} fixtures, boundaries, semantic expectations and score fixture passed.`);

const chatExample = read('examples/chat-request.json');
assert(valid(schema.$defs.ChatPracticeRequest, {...chatExample, verify: true}), 'chat verify accepts true');
assert(valid(schema.$defs.ChatPracticeRequest, {...chatExample, verify: false}), 'chat verify accepts false');
assert(!valid(schema.$defs.ChatPracticeRequest, {...chatExample, verify: 'false'}), 'chat verify rejects string');

// Practice additions preserve v2 envelopes and the original v1 scoring/pattern objects.
const evidence = read('examples/attempt-evidence.json');
const advice = read('examples/advice-success.json');
const history = read('examples/practice-attempts.json');
assert.equal(evidence.lateCount, expected.matches.filter((match) => match.offsetMs > 0).length);
assert.equal(evidence.earlyCount, expected.matches.filter((match) => match.offsetMs < 0).length);
assert.equal(advice.attemptId, evidence.attemptId);
assert.equal(advice.advice.targetBpm, Math.max(40, input.pattern.bpm - 10));
for (const citation of advice.advice.evidence) assert.equal(citation.value, evidence[citation.metric]);
assert.deepEqual(advice.advice.nextPattern, { ...input.pattern, bpm: advice.advice.targetBpm });
assert.deepEqual(history.attempts[0].result, expected);
assert.equal(history.attempts[0].durationMs, 16 * 60000 / input.pattern.bpm);
assert(!valid(schema.$defs.PracticeAdviceRequest, {version: 2, attemptId: 'A'.repeat(32)}));
assert(!valid(schema.$defs.PracticeAdviceRequest, {version: 2, attemptId: 'a'.repeat(31)}));
assert(!valid(schema.$defs.PracticeAttemptsSuccess, {...history, attempts: Array(21).fill(history.attempts[0])}));
assert(!valid(schema.$defs.AdviceProposal, {...advice.advice, message: 'model text'}));
assert(!valid(schema.$defs.AdviceEvidence, {metric: 'meanAbsoluteOffsetMs', value: null}));
