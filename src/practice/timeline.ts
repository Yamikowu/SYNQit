import type { PatternEvent, PracticePattern } from '../../contracts';

export function beatSeconds(beat: number, bpm: number): number { return beat * 60 / bpm; }
export function patternSeconds(pattern: PracticePattern): number {
  return beatSeconds(pattern.bars * pattern.timeSignature[0], pattern.bpm);
}
export function eventPosition(event: PatternEvent): { bar: number; step: number } {
  return { bar: Math.floor(event.beat / 4), step: (event.beat % 4) * 4 };
}
