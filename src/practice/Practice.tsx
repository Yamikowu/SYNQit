import { useState } from 'react';
import type { OptionsResponse, PracticeRequest } from '../../contracts';
import type { PracticeApi } from './api';
import { PracticeApiError, messageOf } from './errors';
import ModelResponses from './ModelResponses';
import ExperimentResult from './ExperimentResult';
import RequestInput from './RequestInput';
import PracticeForm from './PracticeForm';
import PatternGrid from './PatternGrid';
import { experimentPreview } from './validation';
import { createSettings, type PracticeMode, type PracticeSettings } from './settings';
import { sameConditions } from './validation';
import { usePractice, type PlayerFactory } from './usePractice';
import './practice.css';

function ErrorPanel({ error, retry, label = '重試' }: { error: Error; retry: () => void; label?: string }) {
  const failure = error instanceof PracticeApiError ? error.failure : null;
  return <div className="practice-error" role="alert">
    <strong>{error.message}</strong>
    {failure && <>
      <small>{failure.error.code} · 請求 {failure.requestId}</small>
      {failure.error.validation && <ul>{failure.error.validation.errors.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>}
    </>}
    <button type="button" className="practice-secondary" onClick={retry}>{label}</button>
  </div>;
}

function ResultConditions({ request, options }: { request: PracticeRequest; options: OptionsResponse }) {
  return <div className="practice-result-conditions" aria-label="生成條件">
    <span>{options.styles.find((item) => item.id === request.style)?.label}</span>
    <span>{options.difficulties.find((item) => item.id === request.difficulty)?.label}</span>
    <span>{options.focuses.find((item) => item.id === request.focus)?.label}</span>
    <span>{request.allowedInstruments.map((id) => id === 'hihat' ? 'Hi-Hat' : id === 'kick' ? 'Kick' : 'Snare').join(' / ')}</span>
  </div>;
}

function PracticeWorkspace({ active, api, mode, createPlayer }: {
  active: boolean; api: PracticeApi; mode: PracticeMode; createPlayer?: PlayerFactory;
}) {
  const flow = usePractice(api, active, createPlayer, mode === 'http');
  const { result, options, experimentResult } = flow;
  const displayed = result ?? experimentResult;
  const currentDefaults = { ...flow.draft, targetBpm: Number(flow.draft.targetBpm), clientRequestId: '' };
  const previous = flow.chatResult ? flow.textChanged || (!!flow.chatDefaults && !sameConditions(flow.chatDefaults,currentDefaults)) : displayed && (flow.textChanged || !sameConditions(displayed.request,currentDefaults));
  const textMode = mode === 'http' && flow.inputMode === 'text';
  const chatPreview = flow.chatResult?.candidateJson ? experimentPreview(flow.chatResult.candidateJson) : null;
  const canPlay = active && flow.verificationEnabled && !!result && flow.samplesStatus === 'ready' && flow.audioEnabled;
  const audioStatus = flow.samplesStatus === 'loading' ? '音檔預載中…' : flow.samplesStatus === 'error' ? '音檔載入失敗'
    : flow.audioBusy ? '正在啟用音訊…' : !flow.audioEnabled ? '音檔已就緒，請啟用聲音' : flow.playing ? '正在播放四小節練習' : '聲音已啟用';
  return <main className="practice-page">
    <div className="practice-workspace">
      <header className="practice-header">
        <div><div className="practice-section-label">SYNQit / PRACTICE STUDIO</div>
          <h1>找到你的節奏<span aria-hidden="true">.</span></h1><p>選擇一個重點，從四小節開始。</p></div>
        <div className={`practice-mode ${mode === 'fixture' ? 'practice-mode-fixture' : ''}`}>
          <span className="practice-mode-light" aria-hidden="true" />{mode === 'fixture' ? '人工範例，非 AI 生成' : 'AI 生成模式'}
        </div>
      </header>
      <div className="practice-layout">
        <aside className="practice-sidebar" aria-label="練習設定">
          {mode === 'http' && <section className="practice-verification-switch" aria-label="D 驗證模式">
            <label><input type="checkbox" checked={flow.verificationEnabled} onChange={event => flow.changeVerification(event.target.checked)} /> D 確定性檢查</label>
            <p>{flow.verificationEnabled ? '開啟：通過 D 才可播放。' : '實驗模式：D 未執行，僅觀察原始輸出與格式預覽，不播放。'}</p>
          </section>}
          {mode === 'http' && <div className="practice-input-modes" role="group" aria-label="需求輸入方式">
            <button type="button" className="practice-secondary" aria-pressed={textMode} onClick={() => flow.changeMode('text')}>文字需求</button>
            <button type="button" className="practice-secondary" aria-pressed={!textMode} onClick={() => flow.changeMode('options')}>直接選條件</button>
          </div>}
          {options ? <PracticeForm draft={flow.draft} options={options} fixture={mode === 'fixture'}
            loading={flow.generationStatus === 'loading' || flow.interpretationStatus === 'loading'}
            hideCancel={flow.interpretationStatus === 'loading'}
            busyLabel={flow.interpretationStatus === 'loading' ? '正在理解…' : undefined}
            title={textMode ? '缺項預設條件' : undefined}
            hideSubmit={textMode}
            submitLabel={undefined}
            generateDisabled={false} onChange={flow.setDraft} onGenerate={() => void flow.generate()} onCancel={flow.cancel} />
            : <div className="practice-form"><div className="practice-section-label">01 / CREATE</div><h2>設定你的練習</h2>
              {flow.optionsStatus !== 'error' && <p role="status">正在載入練習選項…</p>}</div>}
          {flow.optionsError && <ErrorPanel error={flow.optionsError} retry={() => void flow.loadOptions()} label="重新載入選項" />}
        </aside>
        <div className="practice-content">
          <ModelResponses flow={flow} api={api} active={active} fixture={mode === 'fixture'} previous={!!previous}>
            {textMode && <RequestInput flow={flow} options={options} />}
            {textMode && flow.interpretationError && <ErrorPanel error={flow.interpretationError} retry={() => void flow.interpret()} label="重試理解" />}
            {flow.generationError && <ErrorPanel error={flow.generationError} retry={() => void (textMode ? flow.sendChat() : flow.generate())} label="重新生成" />}
          </ModelResponses>
          <section className="practice-score-panel" aria-label="練習譜">
            <div className="practice-score-header"><div><div className="practice-section-label">02 / YOUR GROOVE</div>
              <h2>{flow.chatResult && !result ? '你的律動預覽' : experimentResult ? previous ? '上次未驗證結果' : '未驗證模型輸出' : result ? previous ? '上次生成結果' : '你的四小節練習' : '準備好下一段律動'}</h2></div>
              <div className="practice-tempo"><strong>{result?.pattern.bpm ?? chatPreview?.pattern.bpm ?? '—'}</strong><span>BPM</span></div>
            </div>
            <p className="practice-live-status" role="status" aria-live="polite">{flow.notice}</p>
            {flow.chatResult && !result ? <section aria-label="對話律動預覽">{flow.chatResult.request && options && <ResultConditions request={flow.chatResult.request} options={options} />}<p>模型聲明條件：{flow.chatResult.request?.targetBpm ?? '—'} BPM；{flow.notice}</p>{chatPreview ? <PatternGrid pattern={chatPreview.pattern} /> : <p>{flow.chatResult.candidateJson ? '模型輸出無法顯示為譜面；原文可在對話詳情查看，沒有自動修補。' : '這次是文字回覆，沒有鼓譜。'}</p>}{flow.chatResult.validation && !flow.chatResult.validation.passed && <ul>{flow.chatResult.validation.errors.map((error,index)=><li key={index}>{error.message}</li>)}</ul>}</section> : experimentResult ? <ExperimentResult result={experimentResult} /> : result && options ? <>
              <ResultConditions request={result.request} options={options} />
              <PatternGrid pattern={result.pattern} />
              <div className="practice-legend"><span>格線：十六分音符</span><span>色塊深淺表示力度</span></div>
              {!flow.chatResult && <section className="practice-explanation" aria-label="生成說明"><h3>這次練什麼</h3><p>{result.explanation}</p></section>}
              <details className="practice-details"><summary>生成紀錄</summary><dl>
                <div><dt>Request ID</dt><dd>{result.requestId}</dd></div>
                <div><dt>模型</dt><dd>{result.generation.provider} / {result.generation.model}</dd></div>
                <div><dt>Prompt</dt><dd>{result.generation.promptVersion}</dd></div>
              </dl></details>
            </> : <div className={`practice-empty ${flow.generationStatus === 'loading' ? 'is-loading' : ''}`}>
              <div className="practice-empty-steps" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <span key={i} className={[0, 4, 6, 8, 12, 14].includes(i) ? 'lit' : ''} />)}</div>
              <h3>{flow.generationStatus === 'loading' ? '正在編排你的練習…' : '每一格，都是開始'}</h3>
              <p>{mode === 'fixture' ? '載入人工範例，預覽 Rock 入門節奏與播放功能。' : textMode ? '在上方送出需求，鼓譜會直接顯示在這裡。' : '在左側設定條件並生成練習，這裡會顯示鼓聲與拍點。'}</p>
              <div className="practice-empty-meta">4 小節 <span>／</span> 3 種鼓聲 <span>／</span> 你的步調</div>
            </div>}
          </section>
          <section className="practice-transport" aria-label="音訊播放控制">
            <div className="practice-transport-heading"><div className="practice-section-label">03 / LISTEN</div><p role="status" aria-live="polite">{audioStatus}</p></div>
            <div className="practice-transport-buttons">
              <button type="button" className="practice-secondary" onClick={() => void flow.enableAudio()} disabled={flow.audioEnabled || flow.audioBusy || flow.samplesStatus !== 'ready'}>啟用聲音</button>
              <button type="button" className="practice-primary" onClick={flow.play} disabled={!canPlay || flow.playing}><span aria-hidden="true">▶ </span>播放</button>
              <button type="button" className="practice-secondary" onClick={flow.stop} disabled={!flow.playing}>停止</button>
              <button type="button" className="practice-secondary" onClick={flow.play} disabled={!canPlay}>從頭重播</button>
            </div>
            {experimentResult ? <p className="practice-field-help">實驗結果未經 D 驗證，播放停用。</p> : !result && <p className="practice-field-help">先建立練習，再播放你的節奏。</p>}
            {flow.audioError && <div className="practice-error" role="alert"><p>{flow.audioError}</p>
              <button type="button" className="practice-secondary" onClick={() => void (flow.samplesStatus === 'error' ? flow.prepareAudio() : flow.enableAudio())}>
                {flow.samplesStatus === 'error' ? '重新載入音檔' : '重新啟用聲音'}</button></div>}
          </section>
          <p className="practice-footer">先聽一遍，感受拍點。用自己的速度，練出穩定的律動。</p>
        </div>
      </div>
    </div>
  </main>;
}

export default function Practice({ active, settings, createPlayer }: { active: boolean; settings?: PracticeSettings; createPlayer?: PlayerFactory }) {
  const [initial] = useState(() => {
    try { return { settings: createSettings(), error: '' }; }
    catch (error) { return { settings: null, error: messageOf(error) }; }
  });
  const value = settings ?? initial.settings;
  if (!value) return <main className="practice-page"><div className="practice-workspace"><h1>Practice 設定錯誤</h1><p role="alert">{initial.error}</p></div></main>;
  return <PracticeWorkspace active={active} api={value.api} mode={value.mode} createPlayer={createPlayer} />;
}
