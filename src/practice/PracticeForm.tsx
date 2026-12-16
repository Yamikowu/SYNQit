import type { Difficulty, Focus, OptionsResponse, Style } from '../../contracts';
import type { PracticeDraft } from './usePractice';
import { INSTRUMENT_LABELS, sameConditions, validateRequest } from './validation';
import { FIXTURE_REQUEST } from './fixture-api';

export function formError(draft: PracticeDraft): string {
  try { validateRequest({ ...draft, targetBpm: Number(draft.targetBpm), clientRequestId: 'form-check' }); return ''; }
  catch (error) { return error instanceof Error ? error.message : '請檢查練習條件。'; }
}

export default function PracticeForm({ draft, options, fixture, loading, onChange, onGenerate, onCancel, hideSubmit = false, submitLabel, generateDisabled = false, title, busyLabel, hideCancel = false }: {
  hideCancel?: boolean; hideSubmit?: boolean; submitLabel?: string; generateDisabled?: boolean; title?: string; busyLabel?: string;
  draft: PracticeDraft; options: OptionsResponse; fixture: boolean; loading: boolean;
  onChange: (value: PracticeDraft) => void; onGenerate: () => void; onCancel: () => void;
}) {
  const required = options.focuses.find((item) => item.id === draft.focus)?.requiredInstrument;
  const error = formError(draft);
  const fixtureMismatch = fixture && !sameConditions({ ...draft, clientRequestId: '', targetBpm: Number(draft.targetBpm) }, FIXTURE_REQUEST);
  return <form className="practice-form" onSubmit={(event) => { event.preventDefault(); if (!generateDisabled) onGenerate(); }}>
    <div className="practice-section-label">01 / CREATE</div>
    <h2>{title ?? '設定你的練習'}</h2>
    <p className="practice-muted">從律動、程度與重點開始。</p>
    <fieldset disabled={loading || fixture || generateDisabled}>
      <legend className="practice-sr-only">練習條件</legend>
      <label htmlFor="practice-style">曲風</label>
      <select id="practice-style" value={draft.style} onChange={(event) => onChange({ ...draft, style: event.target.value as Style })}>
        {options.styles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <label htmlFor="practice-difficulty">程度</label>
      <select id="practice-difficulty" value={draft.difficulty} onChange={(event) => onChange({ ...draft, difficulty: event.target.value as Difficulty })}>
        {options.difficulties.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <p className="practice-field-help">{options.difficulties.find((item) => item.id === draft.difficulty)?.description}</p>
      <label htmlFor="practice-bpm">速度 <span>BPM</span></label>
      <input id="practice-bpm" type="number" inputMode="numeric" min={options.minBpm} max={options.maxBpm} step="1"
        value={draft.targetBpm} aria-invalid={!!error} aria-describedby="practice-form-hint"
        onChange={(event) => onChange({ ...draft, targetBpm: event.target.value })} />
      <label htmlFor="practice-focus">練習重點</label>
      <select id="practice-focus" value={draft.focus} aria-describedby="practice-focus-help" onChange={(event) => {
        const focus = event.target.value as Focus;
        const instrument = options.focuses.find((item) => item.id === focus)!.requiredInstrument;
        onChange({ ...draft, focus, allowedInstruments: [...new Set([...draft.allowedInstruments, instrument])] });
      }}>
        {options.focuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <p className="practice-field-help" id="practice-focus-help">{options.focuses.find((item) => item.id === draft.focus)?.description}</p>
      <fieldset className="practice-instruments">
        <legend>可用鼓聲</legend>
        {options.allowedInstruments.map((instrument) => <label key={instrument} className={`practice-instrument instrument-${instrument}`}>
          <input type="checkbox" checked={draft.allowedInstruments.includes(instrument)} disabled={required === instrument}
            onChange={(event) => onChange({ ...draft, allowedInstruments: event.target.checked
              ? [...draft.allowedInstruments, instrument] : draft.allowedInstruments.filter((id) => id !== instrument) })} />
          <span className="practice-dot" aria-hidden="true" />{INSTRUMENT_LABELS[instrument]}
          {required === instrument && <small>必要</small>}
        </label>)}
      </fieldset>
    </fieldset>
    <p id="practice-form-hint" className={error ? 'practice-error-text' : 'practice-field-help'}>
      {error || (fixture ? '人工範例的條件已固定；切換至真實服務模式後可調整。' : `${options.minBpm}–${options.maxBpm} BPM・${options.bars} 小節・${options.timeSignature.join('/')} 拍`)}
    </p>
    {!hideSubmit && <button className="practice-primary" type="submit" disabled={loading || !!error || fixtureMismatch || generateDisabled}>
      {loading ? busyLabel ?? '正在生成…' : submitLabel ?? (fixture ? '載入人工範例' : '生成練習')}<span aria-hidden="true"> ↗</span>
    </button>}
    {loading && !hideSubmit && !hideCancel && <button className="practice-secondary" type="button" onClick={onCancel}>取消生成</button>}
  </form>;
}
