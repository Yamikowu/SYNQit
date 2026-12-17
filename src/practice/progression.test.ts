import { describe, expect, it } from 'vitest';
import type { PracticePattern } from '../../contracts';
import { performanceOverview } from './score-focus';
import { scoreLocally } from './fixture-follow';
import { buildPracticeStages, coordinationPractice, measurePracticeStage } from './progression';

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

  it('summarizes all missed drums and loops the selected bar in two playable steps', () => {
    const pattern: PracticePattern = { ...original, bpm: 90, events: [
      { beat: 0, instrumentId: 'kick', velocity: 80 }, { beat: 1, instrumentId: 'snare', velocity: 80 },
      { beat: 1.5, instrumentId: 'hihat', velocity: 80 }, { beat: 4, instrumentId: 'snare', velocity: 80 },
    ] };
    const result = scoreLocally({ version: 2, pattern, performance: [{ instrumentId: 'snare', timeMs: 4 * 60000 / 90 }],
      options: { hitWindowMs: 100 } });
    expect(performanceOverview(pattern, result)).toContain('大鼓 1 下、小鼓 1 下、踩鈸 1 下');
    const plan = coordinationPractice(pattern, result)!;
    expect(plan.indices).toEqual([0, 1, 2]);
    expect(plan.instruction).toContain('第 1 拍打大鼓，第 2 拍打小鼓');
    for (const [i, stage] of plan.stages.entries()) {
      expect(stage.pattern.bpm).toBe(80);
      expect(stage.pattern.events).toEqual([0, 4, 8, 12].flatMap(base =>
        pattern.events.slice(0, i + 2).map(e => ({ ...e, beat: base + e.beat }))));
    }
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
