import type { PracticeAttempt } from '../../contracts';
import ErrorPanel from './ErrorPanel';
import { adviceTitle, percent } from './FollowResult';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-TW', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function HistoryPanel({ attempts, status, error, onReload, fixture }: {
  attempts: PracticeAttempt[] | null; status: 'idle' | 'loading' | 'ready' | 'error'; error: Error | null; onReload: () => void; fixture: boolean;
}) {
  return <section className="practice-history" aria-label="練習歷程" aria-busy={status === 'loading'}>
    <div className="practice-history-heading">
      <h2>練習歷程</h2>
      <button type="button" className="practice-secondary" onClick={onReload} disabled={status === 'loading'}>重新整理</button>
    </div>
    <p className="practice-field-help">最近 20 筆{fixture ? '（人工範例：只存在這個分頁，重新整理後清空）' : ''}。</p>
    {status === 'loading' && !attempts && <p role="status">正在載入練習紀錄…</p>}
    {status === 'error' && error && <ErrorPanel error={error} retry={onReload} label="重新載入歷程" />}
    {attempts && attempts.length === 0 && <p className="practice-history-empty">尚無練習紀錄</p>}
    {attempts && attempts.length > 0 && <ol className="practice-history-list">
      {attempts.map((attempt) => <li key={attempt.attemptId}>
        <div className="practice-history-main">
          <time dateTime={attempt.createdAt}>{formatDate(attempt.createdAt)}</time>
          <span>{attempt.bpm} BPM</span>
          <span>{Number((attempt.durationMs / 1000).toFixed(1))} 秒</span>
        </div>
        <div className="practice-history-result">
          <strong>{percent(attempt.result.accuracy)}</strong>
          <span>命中 {attempt.result.hitCount}/{attempt.result.expectedCount} · 漏打 {attempt.result.missCount} · 多打 {attempt.result.extraCount}</span>
        </div>
        {attempt.coachingStatus?.feedback === 'legacy' && <p>舊版文字回饋，已核對拍點引用。</p>}
        {attempt.feedback?.rulesVersion && <p>已查證回饋 · {attempt.feedback.observation} {attempt.feedback.tip}</p>}
        <div className="practice-history-advice">{attempt.advice ? <>{fixture ? '人工範例' : '已查證建議'}：{adviceTitle(attempt.advice)}</> : '尚無已查證建議'}</div>
      </li>)}
    </ol>}
  </section>;
}
