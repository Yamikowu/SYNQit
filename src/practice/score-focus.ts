import type { Advice, DrillCitation, PracticeDrill, PracticePattern, ScoreRequest, ScoreResult } from '../../contracts';
import { eventTiming, ON_TIME_WINDOW_MS, scoreEvidence } from './follow-contract';

export const DRUM_NAMES = { kick: '大鼓', snare: '小鼓', hihat: '踩鈸' };

// Fixture mode and older score responses use the same ranking as the scoring host.
export function scoreFocus(pattern: PracticePattern, result: ScoreResult): Advice | undefined {
  if (!result.performedCount) return;
  const offsets = new Map(result.matches.map(hit => [hit.patternEventIndex, hit.offsetMs]));
  const groups = new Map<string, DrillCitation[]>();
  pattern.events.forEach((event, eventIndex) => {
    const timing = eventTiming(offsets.get(eventIndex));
    if (timing === 'on_time') return;
    const key = [Math.floor(event.beat / 4), event.instrumentId, timing].join('/');
    const group = groups.get(key) ?? [];
    group.push({ eventIndex, timing });
    groups.set(key, group);
  });
  const deviation = (citation: DrillCitation) => Math.abs(offsets.get(citation.eventIndex) ?? 0);
  const ranked = [...groups.values()].map(group => group.sort((a, b) => deviation(b) - deviation(a)));
  const selected = ranked.sort((a, b) => b.length - a.length
    || Number(b[0].timing === 'missed') - Number(a[0].timing === 'missed')
    || deviation(b[0]) - deviation(a[0]))[0];
  if (!selected) return;
  const timing = selected[0].timing;
  const metric = timing === 'missed' ? 'missCount' : timing === 'early' ? 'earlyCount' : 'lateCount';
  const { beat, instrumentId } = pattern.events[selected[0].eventIndex];
  const startBeat = Math.floor(beat / 4) * 4;
  const section = pattern.events.filter(event => event.instrumentId === instrumentId &&
    event.beat >= startBeat && event.beat < startBeat + 4);
  const events = [0, 4, 8, 12].flatMap(base => section.map(event => ({ ...event, beat: base + event.beat - startBeat })));
  return {
    action: 'repeat', targetBpm: pattern.bpm, source: 'score_focused',
    evidence: [{ metric, value: scoreEvidence(result)[metric]! }],
    message: `以原速循環第 ${startBeat / 4 + 1} 小節的${DRUM_NAMES[instrumentId]}。`,
    drill: { startBeat, beatCount: 4, instrumentId, citations: selected.slice(0, 4) },
    nextPattern: { ...pattern, events },
  };
}

export function drillLabel(startBeat: number, instrument: keyof typeof DRUM_NAMES): string {
  return `練第 ${startBeat / 4 + 1} 小節${DRUM_NAMES[instrument]}`;
}

export function beatCue(beat: number, drum: string, timing: DrillCitation['timing']): string {
  const count = Math.floor(beat % 4) + 1;
  const fraction = beat % 1;
  const place = fraction === 0 ? `節拍器的第 ${count} 聲` : fraction === 0.5 ? `第 ${count} 聲和下一聲的正中間` : `第 ${count} 拍四等分的第 ${fraction * 4 + 1} 下`;
  if (timing === 'early') return `先等到${place}再打${drum}，讓這一下稍微靠後。`;
  if (timing === 'late') return `在${place}之前先準備好，讓${drum}剛好落在那一下。`;
  if (fraction === 0) return `跟著節拍器數「1、2、3、4」，讓${drum}和第 ${count} 聲一起響。`;
  if (fraction === 0.5) return `跟著節拍器數到「${count}」，在這一聲和下一聲的正中間打${drum}。`;
  return `把第 ${count} 拍均分成四下，在第 ${fraction * 4 + 1} 下打${drum}。`;
}

// Repeated offbeats can fall outside the scoring window even when every stroke is present.
// Only compare strokes if each one is unambiguously nearest its own target.
export function offbeatCoaching(request: ScoreRequest, drill: PracticeDrill) {
  const drum = drill.instrumentId;
  if (!drum) return;
  const targets = request.pattern.events.filter(event => event.instrumentId === drum);
  if (targets.length < 8 || targets.some(event => event.beat % 1 !== 0.5)) return;
  const beatMs = 60000 / request.pattern.bpm;
  const targetBeats = new Set(targets.map(event => event.beat));
  const byBeat = new Map<number, number>();
  for (const hit of request.performance) {
    if (hit.instrumentId !== drum) continue;
    const beat = Math.floor(hit.timeMs / beatMs) + 0.5;
    const offset = hit.timeMs - beat * beatMs;
    if (!targetBeats.has(beat) || byBeat.has(beat) || Math.abs(offset) >= beatMs / 2) return;
    byBeat.set(beat, offset);
  }
  const offsets = [...byBeat.values()];
  const early = offsets.filter(offset => offset < -ON_TIME_WINDOW_MS).length;
  const late = offsets.filter(offset => offset > ON_TIME_WINDOW_MS).length;
  const direction = early > late ? -1 : 1;
  const count = Math.max(early, late);
  if (count < targets.length * 0.75) return;
  const selected = targets.filter(event => event.beat >= drill.startBeat && event.beat < drill.startBeat + drill.beatCount);
  if (!selected.length || selected.filter(event => direction * (byBeat.get(event.beat) ?? 0) > ON_TIME_WINDOW_MS).length <= selected.length / 2) return;

  const medians = [0, 1, 2, 3].map(bar => {
    const values = [...byBeat].filter(([beat]) => Math.floor(beat / 4) === bar).map(([, offset]) => offset).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length >= 2 ? (values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2 : NaN;
  });
  const drift = direction * (medians[3] - medians[0]) > 2 * ON_TIME_WINDOW_MS &&
    medians.every((value, i) => Number.isFinite(value) && (!i || direction * (value - medians[i - 1]) >= 0));
  const label = DRUM_NAMES[drum];
  const side = direction < 0 ? '早' : '晚';
  const observation = drift ? `${label}越到後面越${side}，最後一小節最明顯。`
    : `${label}的後半拍大多打${side}了。`;
  const instruction = drift
    ? `每小節都用節拍器重新對齊「1」，再接著數「和」打${label}。`
    : direction < 0 ? `把「1」和「和」的間隔拉長一點，等到兩聲節拍器的中間才打${label}。`
    : `聽到節拍器就準備出手，把${label}提早到兩聲正中間的「和」。`;
  const evidence = `依同鼓件敲擊時間對照，${targets.length} 個後半拍中有 ${count} 下偏${side}超過 ${ON_TIME_WINDOW_MS} ms。命中仍依 ±${request.options.hitWindowMs} ms 計算。`;
  return { observation, instruction, evidence, ...(drift ? { medians } : {}) };
}

export function performanceOverview(pattern: PracticePattern, result: ScoreResult): string {
  if (!result.performedCount) return '這次沒有收到敲擊。';
  const misses = new Map<keyof typeof DRUM_NAMES, number>();
  for (const index of result.missedPatternEventIndices) {
    const drum = pattern.events[index].instrumentId;
    misses.set(drum, (misses.get(drum) ?? 0) + 1);
  }
  const early = result.matches.filter(hit => eventTiming(hit.offsetMs) === 'early').length;
  const late = result.matches.filter(hit => eventTiming(hit.offsetMs) === 'late').length;
  const onTime = result.hitCount - early - late;
  const summary = [`全段 ${result.expectedCount} 個鼓點對上了 ${result.hitCount} 個，其中 ${onTime} 個準時。`];
  const firstHalf = pattern.events.filter(event => event.beat < 8).length;
  const secondHalf = pattern.events.length - firstHalf;
  const firstHits = result.matches.filter(hit => pattern.events[hit.patternEventIndex].beat < 8).length;
  if (firstHalf >= 4 && secondHalf >= 4) {
    const gain = (result.hitCount - firstHits) / secondHalf - firstHits / firstHalf;
    if (gain >= 0.3) summary.unshift('前兩小節比較難跟上，後兩小節對上的比例明顯提高。');
    if (gain <= -0.3) summary.unshift('前兩小節對上的比例較高，後兩小節比較容易掉拍。');
  }
  if (misses.size) {
    const drums = [...misses].map(([drum, count]) => `${DRUM_NAMES[drum]} ${count} 下`);
    summary.push(`沒對上拍點的有${drums.join('、')}。`);
  }
  if (!misses.size || early + late > result.missCount) {
    if (early || late) summary.push(`對上的鼓點裡，${[early && `${early} 下偏早`, late && `${late} 下偏晚`].filter(Boolean).join('、')}。`);
  }
  if (result.extraCount && !misses.size) summary.push(`另有 ${result.extraCount} 下敲擊沒配對。`);
  return summary.join('');
}
