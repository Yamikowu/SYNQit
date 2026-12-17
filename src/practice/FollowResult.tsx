import type { Advice, DrillCitation, EventTiming, InstrumentId, PracticeAdviceSuccess, ScoreResult } from '../../contracts';
import ErrorPanel from './ErrorPanel';
import { eventTiming, ON_TIME_WINDOW_MS } from './follow-contract';
import { beatCue, DRUM_NAMES, offbeatCoaching, performanceOverview, scoreFocus } from './score-focus';
import { coordinationPractice, type PracticeStage } from './progression';
import { describeBeat } from './pattern';
import type { EventMark } from './PatternGrid';
import type { ScoredTake } from './useFollow';
import { INSTRUMENT_LABELS } from './validation';

const ms = (value: number) => `${Number(Math.abs(value).toFixed(1))} ms`;
const TIMING_LABELS: Record<EventTiming, string> = { early: '打早', on_time: '準時', late: '打晚', missed: '漏打' };
export function offsetLabel(offset: number): string {
  const timing = eventTiming(offset);
  return timing === 'on_time' ? `準時（偏差 ${offset > 0 ? '+' : offset < 0 ? '−' : ''}${ms(offset)}）`
    : `${TIMING_LABELS[timing]} ${ms(offset)}`;
}
export const percent = (value: number) => `${Number((value * 100).toFixed(1))}%`;
export function adviceTitle(advice: Advice): string {
  if (advice.drill) {
    const { beatCount, instrumentId } = advice.drill;
    const tempo = `${advice.action === 'slow_down' ? '降至' : '維持'} ${advice.targetBpm} BPM`;
    if (beatCount === 16 && instrumentId === null) return `${tempo}，練完整段`;
    return `${tempo}，循環 ${beatCount} 拍${instrumentId === null ? '' : `的${INSTRUMENT_LABELS[instrumentId]}`}`;
  }
  return advice.action === 'slow_down' ? `降速到 ${advice.targetBpm} BPM 再練一次` : `維持 ${advice.targetBpm} BPM 再練一次`;
}

/** Marks keyed by original pattern event index, for the main groove grid. */
export function resultMarks(result: ScoreResult, citations: DrillCitation[] = []): Map<number, EventMark> {
  const marks = new Map<number, EventMark>();
  for (const match of result.matches) {
    const timing = eventTiming(match.offsetMs);
    const kind = timing === 'late' || timing === 'early' ? timing : 'ontime';
    marks.set(match.patternEventIndex, { kind, label: `命中，${offsetLabel(match.offsetMs)}` });
  }
  for (const index of result.missedPatternEventIndices) marks.set(index, { kind: 'miss', label: '漏打' });
  for (const { eventIndex } of citations) {
    const mark = marks.get(eventIndex);
    if (mark) marks.set(eventIndex, { ...mark, cited: true, label: mark.label + '，教學引用' });
  }
  return marks;
}

type CustomizeFocus = (text: string, targetIndices: number[]) => void;

function AdviceView({ scored, review, status, error, onRetry, onUse, onCustomize, onStages }: {
  scored: ScoredTake; review: PracticeAdviceSuccess | null; status: string; error: Error | null; onRetry: () => void;
  onUse: (advice: Advice) => void; onCustomize?: CustomizeFocus; onStages: (stages: PracticeStage[]) => void;
}) {
  const { request, success } = scored;
  const { pattern } = request;
  const { result } = success;
  const ready = status === 'ready';
  const reviewed = ready && review?.coachingStatus?.feedback === 'verified' ? review.feedback : undefined;
  const approved = ready && review?.coachingStatus?.exercise === 'verified' && !review.advice?.source ? review.advice : undefined;
  const state = status === 'loading' ? '教練正在分析與查核這次跟打…'
    : status === 'ready' && !approved ? '這次沒有通過查核的練習譜。' : '';
  const feedback = reviewed ?? success.coaching;
  if (feedback) {
    const practice = approved;
    const offsets = new Map(result.matches.map(hit => [hit.patternEventIndex, hit.offsetMs]));
    return <section className="practice-advice" aria-label="下一步建議">
      <h3>整體表現</h3><p>{performanceOverview(pattern, result)}</p>
      <h3>{reviewed ? '教練回饋' : '跟打觀察'}</h3><p>{feedback.observation}</p>
      {reviewed && <><p>{reviewed.tip}</p><small>Tutor 提案 · Verifier 已查證</small></>}
      {state && <p role="status">{state}</p>}
      {practice && <button type="button" className="practice-primary" onClick={() => onUse(practice)}>
        套用建議：{adviceTitle(practice)}</button>}
      {onCustomize && result.performedCount > 0 && <button type="button" onClick={() =>
        onCustomize([feedback.observation, reviewed?.tip].filter(Boolean).join('\n'), feedback.citations.map(c => c.eventIndex))}>自訂練習</button>}
      <details><summary>查看依據</summary><ul>{feedback.citations.map(({ eventIndex }) => {
        const hit = pattern.events[eventIndex];
        const offset = offsets.get(eventIndex);
        return <li key={eventIndex}>{describeBeat(hit.beat)} · {DRUM_NAMES[hit.instrumentId]} · {offset === undefined ? '未配對' : offsetLabel(offset)}</li>;
      })}</ul></details>
      {status === 'error' && error && <ErrorPanel error={error} message="無法取得額外的 AI 回饋。" retry={onRetry} label="重試取得建議" />}
    </section>;
  }
  const exercise = success.focusedAdvice ?? scoreFocus(pattern, result);
  const drill = exercise?.drill;
  const ensemble = coordinationPractice(pattern, result);
  const citations = ensemble ? ensemble.indices.map(eventIndex => ({ eventIndex, timing: 'missed' as const })) : drill?.citations ?? [];
  const overall = performanceOverview(pattern, result);
  const first = citations[0];
  const event = first && pattern.events[first.eventIndex];
  const extra = request.performance[result.extraPerformanceEventIndices[0]];
  const repeated = !ensemble && drill ? offbeatCoaching(request, drill) : undefined;
  let observation = '這次每個鼓點都打在拍上了。';
  let instruction = '維持原速再打一輪，聽聽每一下是否都一樣穩。';
  if (!result.performedCount) {
    observation = '這次沒有收到敲擊。';
    instruction = '先確認輸入裝置，再敲一下確認有反應。';
  } else if (ensemble) {
    observation = `${ensemble.label}有好幾種鼓都沒對上拍點。`;
    instruction = ensemble.instruction;
  } else if (repeated) {
    ({ observation, instruction } = repeated);
  } else if (event) {
    const drum = DRUM_NAMES[event.instrumentId];
    const problem = first.timing === 'missed' ? '漏打了' : first.timing === 'late' ? '有打到，時間偏晚' : '有打到，時間偏早';
    observation = `${describeBeat(event.beat)}的${drum}${problem}。`;
    instruction = beatCue(event.beat, drum, first.timing);
  } else if (extra) {
    observation = `這次在${describeBeat(extra.timeMs / scored.clock.beatMs)}附近多打了一下${DRUM_NAMES[extra.instrumentId]}。`;
    instruction = '照原譜數拍，這個位置只打譜上標出的鼓點。';
  }
  const offsets = new Map(result.matches.map(hit => [hit.patternEventIndex, hit.offsetMs]));
  return <section className="practice-advice" aria-label="下一步建議">
    <h3>整體表現</h3>
    <p className="practice-advice-message">{overall}</p>
    <h3>下一輪怎麼練</h3>
    {result.performedCount > 0 && <p className="practice-advice-message">{observation}</p>}
    <p className="practice-advice-message">{instruction}</p>
    {state && <p role="status">{state}</p>}
    {approved && <button type="button" className="practice-primary" onClick={() => onUse(approved)}>套用建議：{adviceTitle(approved)}</button>}
    {ensemble && <button type="button" className="practice-secondary" onClick={() => onStages(ensemble.stages)}>手動分步練{ensemble.label}</button>}
    {onCustomize && <button type="button" className="practice-secondary"
      onClick={() => onCustomize([...new Set([overall, observation, instruction])].join('\n'), citations.map(item => item.eventIndex))}>自訂練習</button>}
    <details className="practice-details"><summary>查看依據</summary>
      {repeated && <p>{repeated.evidence}</p>}
      {repeated?.medians && <p>各小節偏差中位數（負值為早）：{repeated.medians.map(Math.round).join('、')} ms。</p>}
      {citations.length ? <ul className="practice-evidence" aria-label="實際評分拍點">
        {citations.map(({ eventIndex }) => {
          const hit = pattern.events[eventIndex];
          const offset = offsets.get(eventIndex);
          return <li key={eventIndex}>{describeBeat(hit.beat)} · {DRUM_NAMES[hit.instrumentId]} · {offset === undefined ? '漏打' : offsetLabel(offset)}</li>;
        })}
      </ul> : <p>實際敲擊 {result.performedCount} 下，準時 {result.matches.filter(hit => eventTiming(hit.offsetMs) === 'on_time').length} 下，多打 {result.extraCount} 下。</p>}
      {status === 'error' && error && <ErrorPanel error={error} message="無法取得額外的 AI 回饋。" retry={onRetry} label="重試取得建議" />}
    </details>
  </section>;
}

export default function FollowResult({ scored, adviceStatus, advice, adviceError, onRetryAdvice, onUseAdvice, onGenerateFromAdvice,
  onRepeat, fixture, onStages, progressionDrums, onStartProgression, stage }: {
  scored: ScoredTake; adviceStatus: 'idle' | 'loading' | 'ready' | 'error'; advice: PracticeAdviceSuccess | null; adviceError: Error | null;
  onRetryAdvice: () => void; onUseAdvice: (advice: Advice) => void; onRepeat?: () => void; fixture: boolean;
  onGenerateFromAdvice?: CustomizeFocus;
  onStages: (stages: PracticeStage[]) => void;
  progressionDrums?: InstrumentId[];
  onStartProgression?: (instrument: InstrumentId) => void;
  stage?: { result: { onTime: number; passed: boolean } | null; hasNext: boolean; onAdvance: () => void };
}) {
  const { request, success, source, inputName, clock } = scored;
  const result = success.result;
  const early = result.matches.filter((match) => eventTiming(match.offsetMs) === 'early').length;
  const late = result.matches.filter((match) => eventTiming(match.offsetMs) === 'late').length;
  const ontime = result.hitCount - early - late;
  const byPattern = new Map(result.matches.map((match) => [match.patternEventIndex, match]));
  return <section className="practice-result-panel" aria-label="跟打結果">
    <h2>這次的跟打結果</h2>
    {(fixture || source === 'keyboard') && <p className="practice-provenance">
      {fixture ? '人工範例評分與建議。' : ''}{source === 'keyboard' ? ` 本次使用鍵盤（${inputName}）。` : ''}</p>}
    <dl className="practice-stats">
      <div className="is-primary"><dt>命中率</dt><dd>{percent(result.accuracy)}</dd></div>
      <div><dt>命中</dt><dd>{result.hitCount}<small> / {result.expectedCount}</small></dd></div>
      <div><dt>漏打</dt><dd>{result.missCount}</dd></div>
      <div><dt>多打</dt><dd>{result.extraCount}</dd></div>
    </dl>
    <p className="practice-timing-summary">命中裡：打早 {early} 次 · 準時（±{ON_TIME_WINDOW_MS} ms）{ontime} 次 · 打晚 {late} 次</p>
    <div className="practice-mark-legend">
      <span className="practice-mark-ontime">準時</span><span className="practice-mark-early">早</span>
      <span className="practice-mark-late">晚</span><span className="practice-mark-miss">漏打</span>
    </div>
    {stage ? <section className="practice-advice" aria-label="分級練習">
      <h3>分級練習</h3>
      <p>達標需要至少 80% 的譜面拍點在 ±{ON_TIME_WINDOW_MS} ms 內，且沒有多打。</p>
      {stage.result && <p role="status">這次準時 {stage.result.onTime}／{result.expectedCount} 擊，多打 {result.extraCount} 擊。
        {stage.result.passed ? (stage.hasNext ? '已達標，可以進到下一級。' : '已達標，完成分級練習。') : '還未達標，請再練這一級。'}</p>}
      {stage.result?.passed && stage.hasNext && <button type="button" className="practice-primary" onClick={stage.onAdvance}>下一級</button>}
    </section> : <AdviceView scored={scored} review={advice} status={adviceStatus} error={adviceError} onRetry={onRetryAdvice}
      onUse={onUseAdvice} onStages={onStages} onCustomize={onGenerateFromAdvice} />}
    {!stage && !!progressionDrums?.length && onStartProgression &&
      <form key={scored.takeId} className="practice-advice" aria-label="分級練習" onSubmit={event => {
        event.preventDefault();
        const selected = new FormData(event.currentTarget).get('instrument');
        const drum = progressionDrums.find(instrument => instrument === selected);
        if (drum) onStartProgression(drum);
      }}>
        <h3>分級練習</h3>
        <div className="practice-action-row">
          <label>單練鼓件 <select name="instrument" defaultValue="" required>
            <option value="" disabled>選擇鼓件</option>
            {progressionDrums.map(drum => <option key={drum} value={drum}>{INSTRUMENT_LABELS[drum]}</option>)}
          </select></label>
          <button type="submit" className="practice-secondary">開始分級練習</button>
        </div>
      </form>}
    {onRepeat &&
      <button type="button" className="practice-secondary" onClick={onRepeat}>{stage ? '再練這一級' : '原速再練'}</button>}
    <details className="practice-details">
      <summary>逐拍明細（原譜 {result.expectedCount} 擊、實際 {result.performedCount} 擊）</summary>
      <p>容許誤差 ±{request.options.hitWindowMs} ms。平均絕對偏差 {result.meanAbsoluteOffsetMs === null ? '無命中資料' : ms(result.meanAbsoluteOffsetMs)}。</p>
      <div className="practice-table-scroll">
        <table className="practice-result-table">
          <thead><tr><th scope="col">原譜 #</th><th scope="col">位置</th><th scope="col">鼓件</th><th scope="col">結果</th><th scope="col">實際 #</th></tr></thead>
          <tbody>{request.pattern.events.map((event, index) => {
            const match = byPattern.get(index);
            return <tr key={index} className={match ? '' : 'is-miss'}>
              <td>{index}</td><td>{describeBeat(event.beat)}</td><td>{INSTRUMENT_LABELS[event.instrumentId]}</td>
              <td>{match ? `命中，${offsetLabel(match.offsetMs)}` : '漏打'}</td><td>{match ? match.performanceEventIndex : '—'}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <h4>多打（不在容許範圍內或鼓件不符）</h4>
      {result.extraPerformanceEventIndices.length ? <ul className="practice-extra-list">
        {result.extraPerformanceEventIndices.map((index) => {
          const hit = request.performance[index];
          return <li key={index}>實際 #{index} · {INSTRUMENT_LABELS[hit.instrumentId]} · {ms(hit.timeMs)}（約 {describeBeat(hit.timeMs / clock.beatMs)}）</li>;
        })}
      </ul> : <p className="practice-field-help">沒有多打。</p>}
    </details>
    <details className="practice-details">
      <summary>紀錄與環境</summary>
      <dl>
        <div><dt>嘗試 ID</dt><dd>{scored.takeId}</dd></div>
        <div><dt>評分 ID</dt><dd>{success.requestId}</dd></div>
        <div><dt>輸入</dt><dd>{source === 'keyboard' ? `鍵盤：${inputName}` : `MIDI：${inputName}`}</dd></div>
        <div><dt>速度</dt><dd>{request.pattern.bpm} BPM · {ms(clock.durationMs)}</dd></div>
        <div><dt>時鐘對應</dt><dd>{clock.clockSource === 'outputTimestamp' ? 'AudioContext.getOutputTimestamp()' : 'currentTime ↔ performance.now()'}；未做手動延遲校準</dd></div>
      </dl>
    </details>
  </section>;
}
