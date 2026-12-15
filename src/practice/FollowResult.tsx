import type { Advice, EvidenceMetric, PracticeAdviceSuccess, ScoreResult } from '../../contracts';
import ErrorPanel from './ErrorPanel';
import { scoreEvidence } from './follow-contract';
import { describeBeat } from './pattern';
import type { EventMark } from './PatternGrid';
import type { ScoredTake } from './useFollow';
import { INSTRUMENT_LABELS } from './validation';

const ms = (value: number) => `${Number(Math.abs(value).toFixed(1))} ms`;
export function offsetLabel(offset: number): string { return offset > 0 ? `晚 ${ms(offset)}` : offset < 0 ? `早 ${ms(offset)}` : '準時'; }
export const percent = (value: number) => `${Number((value * 100).toFixed(1))}%`;
export const METRIC_LABELS: Record<EvidenceMetric, string> = {
  hitCount: '命中', missCount: '漏打', extraCount: '多打', lateCount: '晚拍', earlyCount: '早拍', meanAbsoluteOffsetMs: '平均絕對偏差',
};
export function evidenceText(metric: EvidenceMetric, value: number): string {
  return `${METRIC_LABELS[metric]} ${metric === 'meanAbsoluteOffsetMs' ? ms(value) : `${value} 次`}`;
}
export function adviceTitle(advice: Advice): string {
  return advice.action === 'slow_down' ? `降速到 ${advice.targetBpm} BPM 再練一次` : `維持 ${advice.targetBpm} BPM 再練一次`;
}

/** Marks keyed by original pattern event index, for the main groove grid. */
export function resultMarks(result: ScoreResult): Map<number, EventMark> {
  const marks = new Map<number, EventMark>();
  for (const match of result.matches) {
    marks.set(match.patternEventIndex, { kind: match.offsetMs > 0 ? 'late' : match.offsetMs < 0 ? 'early' : 'ontime', label: `命中，${offsetLabel(match.offsetMs)}` });
  }
  for (const index of result.missedPatternEventIndices) marks.set(index, { kind: 'miss', label: '漏打' });
  return marks;
}

function AdviceView({ status, advice, error, onRetry, onUse, fixture }: {
  status: 'idle' | 'loading' | 'ready' | 'error'; advice: PracticeAdviceSuccess | null; error: Error | null;
  onRetry: () => void; onUse: (advice: Advice) => void; fixture: boolean;
}) {
  return <section className="practice-advice" aria-label="下一步建議" aria-busy={status === 'loading'}>
    <h3>下一步建議</h3>
    {status === 'loading' && <p role="status">{fixture ? '正在依人工範例規則整理建議…' : 'Tutor 正在依證據安排下一步，Verifier 透過 MCP 工具查證中…'}</p>}
    {status === 'error' && error && <ErrorPanel error={error} retry={onRetry} label="重新取得建議" />}
    {status === 'ready' && advice && <>
      <p className="practice-advice-title"><strong>{adviceTitle(advice.advice)}</strong>
        <span className="practice-badge">{fixture ? '人工範例規則' : '已通過查證'}</span></p>
      <p className="practice-advice-message">{advice.advice.message}</p>
      <ul className="practice-evidence" aria-label="引用證據">
        {advice.advice.evidence.map((item) => <li key={item.metric}>{evidenceText(item.metric, item.value)}</li>)}
      </ul>
      <button type="button" className="practice-primary" onClick={() => onUse(advice.advice)}>用此建議再練一次</button>
    </>}
    {status === 'idle' && <p className="practice-field-help">評分成功後會自動請求建議。</p>}
  </section>;
}

export default function FollowResult({ scored, adviceStatus, advice, adviceError, onRetryAdvice, onUseAdvice, fixture }: {
  scored: ScoredTake; adviceStatus: 'idle' | 'loading' | 'ready' | 'error'; advice: PracticeAdviceSuccess | null; adviceError: Error | null;
  onRetryAdvice: () => void; onUseAdvice: (advice: Advice) => void; fixture: boolean;
}) {
  const { request, success, source, inputName, clock } = scored;
  const result = success.result;
  const facts = scoreEvidence(result);
  const ontime = result.hitCount - (facts.lateCount ?? 0) - (facts.earlyCount ?? 0);
  const byPattern = new Map(result.matches.map((match) => [match.patternEventIndex, match]));
  return <section className="practice-result-panel" aria-label="跟打結果">
    <div className="practice-section-label">05 / RESULT</div>
    <h2>這次的跟打結果</h2>
    {(fixture || source === 'keyboard') && <p className="practice-provenance">
      {fixture ? '人工範例：評分與建議由瀏覽器內的範例規則模擬，非後端、非 AI。' : ''}{source === 'keyboard' ? ' 本次以鍵盤模擬 Pad，不是實機紀錄。' : ''}</p>}
    <dl className="practice-stats">
      <div className="is-primary"><dt>命中率</dt><dd>{percent(result.accuracy)}</dd></div>
      <div><dt>命中</dt><dd>{result.hitCount}<small> / {result.expectedCount}</small></dd></div>
      <div><dt>漏打</dt><dd>{result.missCount}</dd></div>
      <div><dt>多打</dt><dd>{result.extraCount}</dd></div>
      <div><dt>平均絕對偏差</dt><dd>{result.meanAbsoluteOffsetMs === null ? <span className="practice-stat-empty">無命中資料</span> : ms(result.meanAbsoluteOffsetMs)}</dd></div>
    </dl>
    <p className="practice-timing-summary">命中裡：早 {facts.earlyCount} 次 · 準時 {ontime} 次 · 晚 {facts.lateCount} 次（正偏差為晚、負偏差為早，容許 ±{request.options.hitWindowMs} ms）</p>
    <div className="practice-mark-legend" aria-hidden="true">
      <span className="practice-mark-ontime">準時</span><span className="practice-mark-early">早</span>
      <span className="practice-mark-late">晚</span><span className="practice-mark-miss">漏打</span>
      <span>上方節奏格已標示每一擊的結果</span>
    </div>
    <AdviceView status={adviceStatus} advice={advice} error={adviceError} onRetry={onRetryAdvice} onUse={onUseAdvice} fixture={fixture} />
    <details className="practice-details">
      <summary>逐拍明細（原譜 {result.expectedCount} 擊、實際 {result.performedCount} 擊）</summary>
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
        <div><dt>輸入</dt><dd>{source === 'keyboard' ? '鍵盤模擬（開發用）' : `MIDI：${inputName}`}</dd></div>
        <div><dt>速度</dt><dd>{request.pattern.bpm} BPM · {ms(clock.durationMs)}</dd></div>
        <div><dt>時鐘對應</dt><dd>{clock.clockSource === 'outputTimestamp' ? 'AudioContext.getOutputTimestamp()' : 'currentTime ↔ performance.now()'}；未做手動延遲校準</dd></div>
      </dl>
    </details>
  </section>;
}
