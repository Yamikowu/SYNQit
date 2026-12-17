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

// When several drums break down together, practise the pulse before restoring the full bar.
export function coordinationPractice(pattern: PracticePattern, result: ScoreResult) {
  if (!result.performedCount) return;
  const missed = new Set(result.missedPatternEventIndices);
  const bars = Array.from({ length: pattern.bars }, (_, bar) => {
    const indices = pattern.events.flatMap((event, i) => Math.floor(event.beat / 4) === bar ? [i] : []);
    const misses = indices.filter(i => missed.has(i));
    return { bar, indices, misses, drums: new Set(misses.map(i => pattern.events[i].instrumentId)) };
  });
  const target = bars.filter(b => b.misses.length >= 3 && b.misses.length * 2 >= b.indices.length && b.drums.size >= 2)
    .sort((a, b) => b.misses.length - a.misses.length || a.indices.length - b.indices.length)[0];
  if (!target) return;
  const section = target.indices.map(i => pattern.events[i]);
  const pulse = section.filter(e => Number.isInteger(e.beat) && e.instrumentId !== 'hihat');
  if (!pulse.length || pulse.length === section.length) return;
  const bpm = Math.max(40, pattern.bpm - 10);
  const label = `第 ${target.bar + 1} 小節`;
  function loop(events: PracticePattern['events']): PracticePattern {
    return { ...pattern, bpm, events: [0, 4, 8, 12].flatMap(base =>
      events.map(e => ({ ...e, beat: base + e.beat - target.bar * 4 }))) };
  }
  const names = { kick: '大鼓', snare: '小鼓', hihat: '踩鈸' };
  const cues = (['kick', 'snare'] as const).flatMap(drum => {
    const beats = pulse.filter(e => e.instrumentId === drum).map(e => e.beat % 4 + 1);
    return beats.length ? [`第 ${beats.join('、')} 拍打${names[drum]}`] : [];
  });
  const rest = [...new Set(section.filter(e => !pulse.includes(e)).map(e => names[e.instrumentId]))];
  const stages: PracticeStage[] = [
    { label: `${label}正拍`, pattern: loop(pulse) },
    { label: `${label}完整節奏`, pattern: loop(section) },
  ];
  const indices = [...target.drums].map(drum => target.misses.find(i => pattern.events[i].instrumentId === drum)!);
  return { stages, indices, label,
    instruction: `先用 ${bpm} BPM 練${label}：跟著節拍器數「1、2、3、4」，${cues.join('，')}。這四拍打穩後，下一級再加回${rest.join('、')}的其餘拍點。` };
}
