import { describe, expect, it } from 'vitest';
import type { PracticePattern } from '../../contracts';
import { scoreLocally } from './fixture-follow';
import { buildPracticeStages, measurePracticeStage } from './progression';

describe('practice progression', () => {
  const original: PracticePattern = {
    version: 1, bpm: 40, timeSignature: [4, 4], bars: 4,
    events: [0, 1, 2, 4.25, 4.75].map(beat => ({ beat, instrumentId: 'snare', velocity: 80 })),
  };

  it('keeps up to two whole beats per bar, falls back to a source offbeat, and merges identical stages', () => {
    const stages = buildPracticeStages(original, 'snare');
    expect(stages).toHaveLength(2);
    expect(stages[0].label).toContain('原速');
    expect(stages[0].pattern).toEqual({ ...original, events: [original.events[0], original.events[1], original.events[3]] });
    expect(stages[1].pattern).toEqual(original);
    expect(buildPracticeStages(original, 'kick')).toEqual([]);
  });

  it('requires 80 percent of target beats within 30 ms and no extras', () => {
    const performance = original.events.map(({ beat, instrumentId }, index) => ({
      instrumentId, timeMs: beat * 1500 + (index === 4 ? 31 : 30),
    }));
    function measure(hits = performance) {
      return measurePracticeStage(scoreLocally({ version: 2, pattern: original, performance: hits, options: { hitWindowMs: 100 } }));
    }
    expect(measure()).toEqual({ onTime: 4, passed: true });
    expect(measure(performance.slice(1))).toEqual({ onTime: 3, passed: false });
    expect(measure([...performance, { instrumentId: 'kick', timeMs: 500 }])).toEqual({ onTime: 4, passed: false });
  });
});
