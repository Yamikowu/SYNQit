import { PracticeApiError } from './errors';

export default function ErrorPanel({ error, retry, label = '重試', disabled = false }: { error: Error; retry?: () => void; label?: string; disabled?: boolean }) {
  const failure = error instanceof PracticeApiError ? error.failure : null;
  return <div className="practice-error" role="alert">
    <strong>{error.message}</strong>
    {failure && <>
      <small>{failure.error.code} · 請求 {failure.requestId}</small>
      {failure.error.validation && <ul>{failure.error.validation.errors.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>}
    </>}
    {retry && <button type="button" className="practice-secondary" onClick={retry} disabled={disabled}>{label}</button>}
  </div>;
}
