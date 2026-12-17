import type { PracticePattern } from '../../contracts';
import { PracticeClientError } from './errors';
import { INSTRUMENTS, compileDef } from './validation';

const patternShape = compileDef<PracticePattern>('PracticePattern');

/** First beat is 0 ms; the capture window is the half-open [0, durationMs). */
export function patternDurationMs(pattern: PracticePattern): number {
  return pattern.bars * pattern.timeSignature[0] * 60000 / pattern.bpm;
}

export function beatMs(pattern: PracticePattern): number { return 60000 / pattern.bpm; }

/** Contract shape plus the base pattern rules (sorted, unique, non-empty). */
export function validatePattern(value: unknown, message = '譜面不符合基本譜規則，已停用播放與跟打。'): PracticePattern {
  if (!patternShape(value) || value.events.length === 0) throw new PracticeClientError('contract', message);
  const seen = new Set<string>();
  let previousBeat = -1;
  let previousOrder = -1;
  for (const event of value.events) {
    const order = INSTRUMENTS.indexOf(event.instrumentId);
    const key = `${event.beat}:${event.instrumentId}`;
    if (seen.has(key) || event.beat < previousBeat || (event.beat === previousBeat && order < previousOrder)) {
      throw new PracticeClientError('contract', message);
    }
    seen.add(key);
    previousBeat = event.beat;
    previousOrder = order;
  }
  return value;
}

export function sameEvents(a: PracticePattern, b: PracticePattern): boolean {
  return a.events.length === b.events.length && a.events.every((event, index) => {
    const other = b.events[index];
    return event.beat === other.beat && event.instrumentId === other.instrumentId && event.velocity === other.velocity;
  });
}

export const subdivisions = ['', 'e', '&', 'a'] as const;

export function describeBeat(beat: number): string {
  const bar = Math.floor(beat / 4) + 1;
  const inBar = beat - (bar - 1) * 4 + 1;
  const subdivision = subdivisions[(beat % 1) * 4];
  if (subdivision) return `第 ${bar} 小節第 ${Math.floor(inBar)} 拍後的「${subdivision}」`;
  return `第 ${bar} 小節第 ${Number.isInteger(inBar) ? inBar : inBar.toFixed(2).replace(/0$/, '')} 拍`;
}
