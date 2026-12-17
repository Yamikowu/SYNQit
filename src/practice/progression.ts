import type { InstrumentId, PracticePattern, ScoreResult } from '../../contracts';
import { eventTiming } from './follow-contract';
import { sameEvents } from './pattern';
import { INSTRUMENT_LABELS } from './validation';

export type PracticeStage = { label: string; pattern: PracticePattern };

export function buildPracticeStages(original: PracticePattern, instrument: InstrumentId): PracticeStage[] {
  const selected = original.events.filter(event => event.instrumentId === instrument);
  if (selected.length === 0) return [];

  const beatsPerBar = original.timeSignature[0];
  const essential = Array.from({ length: original.bars }, (_, bar) => {
    const events = selected.filter(event => Math.floor(event.beat / beatsPerBar) === bar);
    const wholeBeats = events.filter(event => Number.isInteger(event.beat));
    return wholeBeats.length > 0 ? wholeBeats.slice(0, 2) : events.slice(0, 1);
  }).flat();
  const slowerBpm = Math.max(40, original.bpm - 10);
  const initialTempo = slowerBpm < original.bpm ? '慢速練' : '原速練';
  const drum = INSTRUMENT_LABELS[instrument];
  const candidates: PracticeStage[] = [
    { label: `${initialTempo}主要${drum}拍點`, pattern: { ...original, bpm: slowerBpm, events: essential } },
    { label: `${initialTempo}完整${drum}`, pattern: { ...original, bpm: slowerBpm, events: selected } },
    { label: `原速練完整${drum}`, pattern: { ...original, events: selected } },
    { label: '完整原譜', pattern: original },
  ];
  return candidates.filter(({ pattern }, index) => {
    const next = candidates[index + 1]?.pattern;
    return !next || pattern.bpm !== next.bpm || !sameEvents(pattern, next);
  });
}

export function measurePracticeStage(result: ScoreResult) {
  const onTime = result.matches.filter(match => eventTiming(match.offsetMs) === 'on_time').length;
  return {
    onTime,
    passed: result.expectedCount > 0 && onTime >= Math.ceil(result.expectedCount * 0.8) && result.extraCount === 0,
  };
}
