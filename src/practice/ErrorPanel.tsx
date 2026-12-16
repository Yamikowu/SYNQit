import { PracticeApiError } from './errors';

export default function ErrorPanel({ error, message = error.message, retry, label = '重試', disabled = false }: {
  error: Error; message?: string; retry?: () => void; label?: string; disabled?: boolean;
}) {
  const failure = error instanceof PracticeApiError ? error.failure : null;
  return <div className="practice-error" role="alert">
    <strong>{message}</strong>
    {(failure || message !== error.message) && <details className="practice-details">
      <summary>查看錯誤詳情</summary>
      {message !== error.message && <p>{error.message}</p>}
      {failure && <small>{failure.error.code} · 請求 {failure.requestId}</small>}
      {failure?.error.validation && <ul>{failure.error.validation.errors.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>}
    </details>}
    {retry && <button type="button" className="practice-secondary" onClick={retry} disabled={disabled}>{label}</button>}
  </div>;
}
