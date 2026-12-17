import type { Advice, EventTiming, EvidenceMetric, InstrumentId, PracticeAdviceSuccess, PracticeFeedback, ScoreRequest, ScoreResult } from '../../contracts';
import ErrorPanel from './ErrorPanel';
import { eventTiming, ON_TIME_WINDOW_MS } from './follow-contract';
import { describeBeat, sameEvents } from './pattern';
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
export const METRIC_LABELS: Record<EvidenceMetric, string> = {
  hitCount: '命中', missCount: '漏打', extraCount: '多打', lateCount: '命中且偏差為正', earlyCount: '命中且偏差為負', meanAbsoluteOffsetMs: '平均絕對偏差',
};
export function evidenceText(metric: EvidenceMetric, value: number): string {
  return `${METRIC_LABELS[metric]} ${metric === 'meanAbsoluteOffsetMs' ? ms(value) : `${value} 次`}`;
}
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
export function resultMarks(result: ScoreResult): Map<number, EventMark> {
  const marks = new Map<number, EventMark>();
  for (const match of result.matches) {
    const timing = eventTiming(match.offsetMs);
    const kind = timing === 'late' || timing === 'early' ? timing : 'ontime';
    marks.set(match.patternEventIndex, { kind, label: `命中，${offsetLabel(match.offsetMs)}` });
  }
  for (const index of result.missedPatternEventIndices) marks.set(index, { kind: 'miss', label: '漏打' });
  return marks;
}

function AdviceView({ status, advice, error, onRetry, onUse, fixture, pattern, offsets }: {
  status: 'idle' | 'loading' | 'ready' | 'error'; advice: PracticeAdviceSuccess | null; error: Error | null;
  onRetry: () => void; onUse: (advice: Advice) => void; fixture: boolean;
  pattern: ScoreRequest['pattern']; offsets: Map<number, ScoreResult['matches'][number]>;
}) {
  const exercise = advice?.advice;
  const feedback = advice?.feedback;
  const source = exercise?.source;
  const fallback = source === 'score_fallback' || source === 'score_focused';
  const changed = exercise && (exercise.targetBpm !== pattern.bpm || !sameEvents(exercise.nextPattern, pattern));
  const groups = new Map<string, { label: string; total: number; missed: number; early: number; late: number; on_time: number }>();
  function groupKey(event: ScoreRequest['pattern']['events'][number]) {
    return `${Math.floor(event.beat / 4) + 1}:${event.instrumentId}`;
  }
  pattern.events.forEach((event, index) => {
    const key = groupKey(event);
    const group = groups.get(key) ?? {
      label: `第 ${Math.floor(event.beat / 4) + 1} 小節${INSTRUMENT_LABELS[event.instrumentId]}`,
      total: 0, missed: 0, early: 0, late: 0, on_time: 0,
    };
    group.total += 1;
    group[eventTiming(offsets.get(index)?.offsetMs)] += 1;
    groups.set(key, group);
  });
  const cited = feedback && pattern.events[feedback.citations[0].eventIndex];
  const focus = (cited && groups.get(groupKey(cited))) ?? [...groups.values()]
    .sort((a, b) => b.missed - a.missed || (b.early + b.late) - (a.early + a.late))[0];
  return <section className="practice-advice" aria-label="下一步建議" aria-busy={status === 'loading'}>
    <h3>下一步建議</h3>
    {focus && <p className="practice-advice-message">原譜比對 · {focus.label}原有 {focus.total} 擊，實際命中 {focus.total - focus.missed} 擊，漏打 {focus.missed} 擊{focus.early > 0 && `，打早 ${focus.early} 擊`}{focus.late > 0 && `，打晚 ${focus.late} 擊`}。</p>}
    {status === 'loading' && <p role="status">已完成評分，正在準備下一次練習建議…</p>}
    {status === 'error' && error && <ErrorPanel error={error} message="成績已保存。要再試一次取得建議嗎？" retry={onRetry} label="重試取得建議" />}
    {feedback && <>
      <h4>實際評分拍點</h4>
      <ul className="practice-evidence" aria-label="實際評分拍點">
        {feedback.citations.map(({ eventIndex }) => {
          const { beat, instrumentId } = pattern.events[eventIndex];
          const match = offsets.get(eventIndex);
          return <li key={eventIndex}>
            {describeBeat(beat)} · {INSTRUMENT_LABELS[instrumentId]} · {match ? offsetLabel(match.offsetMs) : '漏打'}
          </li>;
        })}
      </ul>
      <h4>{feedback.method ? 'AI 練習建議' : '練習建議'}</h4>
      <p className="practice-advice-message">{feedback.tip}</p>
    </>}
    {exercise && (!feedback || changed) && <>
      <p className="practice-advice-title"><strong>{adviceTitle(exercise)}</strong>
        <span className="practice-badge">{source === 'score_focused' ? '依評分產生' : fallback ? '依評分原速重練' : fixture ? '人工範例規則' : '已通過查證'}</span></p>
      {!feedback && <p className="practice-advice-message">{exercise.message}</p>}
      {changed && <button type="button" className="practice-primary" onClick={() => onUse(exercise)}>套用建議</button>}
      {fallback && <button type="button" className="practice-secondary" onClick={onRetry}>重試 AI 建議</button>}
    </>}
    {exercise && (
      <details className="practice-details"><summary>建議依據</summary>
        <ul className="practice-evidence" aria-label="引用證據">
          {!feedback && exercise.drill?.citations.map(({ eventIndex }) => {
            const event = pattern.events[eventIndex];
            const match = offsets.get(eventIndex);
            return <li key={eventIndex}>
              {describeBeat(event.beat)} · {INSTRUMENT_LABELS[event.instrumentId]} · {match ? offsetLabel(match.offsetMs) : '漏打'}
            </li>;
          })}
          {exercise?.evidence.map((item) => <li key={item.metric}>{evidenceText(item.metric, item.value)}</li>)}
        </ul>
      </details>
    )}
  </section>;
}

export default function FollowResult({ scored, adviceStatus, advice, adviceError, onRetryAdvice, onUseAdvice, onGenerateFromAdvice,
  onRepeat, fixture, progressionDrums, onStartProgression, stage }: {
  scored: ScoredTake; adviceStatus: 'idle' | 'loading' | 'ready' | 'error'; advice: PracticeAdviceSuccess | null; adviceError: Error | null;
  onRetryAdvice: () => void; onUseAdvice: (advice: Advice) => void; onRepeat?: () => void; fixture: boolean;
  onGenerateFromAdvice?: (feedback: PracticeFeedback) => void;
  progressionDrums?: InstrumentId[];
  onStartProgression?: (instrument: InstrumentId) => void;
  stage?: { result: { onTime: number; passed: boolean } | null; hasNext: boolean; onAdvance: () => void };
}) {
  const { request, success, source, inputName, clock } = scored;
  const feedback = advice?.feedback;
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
    </section> : <AdviceView status={adviceStatus} advice={advice} error={adviceError} onRetry={onRetryAdvice} onUse={onUseAdvice} fixture={fixture}
      pattern={request.pattern} offsets={byPattern} />}
    {!stage && onGenerateFromAdvice && feedback && <button type="button" className="practice-secondary"
      onClick={() => onGenerateFromAdvice(feedback)}>根據這則建議產生練習</button>}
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
      <button type="button" className="practice-secondary" onClick={onRepeat}>{stage ? '再練這一級' : '用原譜再練'}</button>}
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
