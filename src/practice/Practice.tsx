import { useEffect, useMemo, useState } from 'react';
import type { Advice, OptionsResponse, PracticePattern, PracticeRequest } from '../../contracts';
import type { PracticeApi } from './api';
import { messageOf } from './errors';
import ErrorPanel from './ErrorPanel';
import ModelResponses from './ModelResponses';
import ExperimentResult from './ExperimentResult';
import FollowResult, { resultMarks } from './FollowResult';
import HistoryPanel from './HistoryPanel';
import MidiImport from './MidiImport';
import PadSetup from './PadSetup';
import RequestInput from './RequestInput';
import PracticeForm from './PracticeForm';
import PatternGrid from './PatternGrid';
import { validatePattern } from './pattern';
import { experimentPreview } from './validation';
import { createSettings, type PracticeMode, type PracticeSettings } from './settings';
import { sameConditions } from './validation';
import { followBlocker, useFollow, type TakeSource } from './useFollow';
import { usePads } from './usePads';
import { usePractice, type PlayerFactory } from './usePractice';
import './practice.css';

type Override = { pattern: PracticePattern; source: 'imported' | 'advice'; label: string };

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
  const fixture = mode === 'fixture';
  const [override, setOverride] = useState<Override | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const [takeSource, setTakeSource] = useState<TakeSource>('midi');
  const follow = useFollow({ api, active, getPlayer: flow.getPlayer });
  const pads = usePads({ active, keyboard: fixture && keyboard, locked: follow.running,
    onNote: (note) => follow.handleNote(note, pads.bindings), onKey: follow.handleKey });

  // A newer generation replaces an imported / advice pattern.
  useEffect(() => { setOverride(null); }, [result]);
  const currentPattern = override?.pattern ?? (flow.verificationEnabled && result ? result.pattern : null);
  // Results describe the pattern they were scored against; clear them when the practice pattern changes.
  useEffect(() => { follow.clearResult(); }, [currentPattern]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (follow.running && takeSource === 'midi' && !pads.inputConnected) follow.cancel('MIDI 裝置已斷線，這次跟打已停止並捨棄。請重新連接後再開始。');
  }, [pads.inputConnected]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (follow.running && !flow.audioEnabled) follow.cancel('聲音被停用，這次跟打已停止並捨棄。請重新啟用聲音。');
  }, [flow.audioEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayed = result ?? experimentResult;
  const currentDefaults = { ...flow.draft, targetBpm: Number(flow.draft.targetBpm), clientRequestId: '' };
  const previous = flow.chatResult ? flow.textChanged || (!!flow.chatDefaults && !sameConditions(flow.chatDefaults,currentDefaults)) : displayed && (flow.textChanged || !sameConditions(displayed.request,currentDefaults));
  const textMode = mode === 'http' && flow.inputMode === 'text';
  const chatPreview = flow.chatResult?.candidateJson ? experimentPreview(flow.chatResult.candidateJson) : null;
  const audioReady = flow.samplesStatus === 'ready' && flow.audioEnabled;
  const canPlay = active && !!currentPattern && audioReady && !follow.running;
  const audioStatus = flow.samplesStatus === 'loading' ? '音檔預載中…' : flow.samplesStatus === 'error' ? '音檔載入失敗'
    : flow.audioBusy ? '正在啟用音訊…' : !flow.audioEnabled ? '音檔已就緒，請啟用聲音' : flow.playing ? '正在播放四小節示範' : '聲音已啟用';
  const source: TakeSource = fixture && keyboard ? 'keyboard' : 'midi';
  const startInput = { pattern: currentPattern, source, inputId: pads.inputId, inputName: pads.selected?.name ?? '',
    inputConnected: pads.inputConnected, bindings: pads.bindings, audioReady };
  const generating = flow.generationStatus === 'loading' || flow.interpretationStatus === 'loading';
  const blocker = generating ? '請等練習生成完成，或取消後再開始跟打。' : followBlocker(startInput);
  const marks = useMemo(() => follow.scored ? resultMarks(follow.scored.success.result) : undefined, [follow.scored]);

  function startFollow() {
    if (blocker) return;
    flow.stop();
    setTakeSource(source);
    follow.start(startInput);
  }
  function useImported(pattern: PracticePattern, label: string) { flow.stop(); setOverride({ pattern, source: 'imported', label }); }
  function useAdvice(advice: Advice) {
    try {
      const pattern = validatePattern(structuredClone(advice.nextPattern), '建議的譜面無法使用。');
      flow.stop();
      setOverride({ pattern, source: 'advice', label: `依建議 ${advice.targetBpm} BPM` });
    } catch (error) { window.alert(messageOf(error)); }
  }

  const grid = (pattern: PracticePattern) => <div className="practice-grid-stage">
    <PatternGrid pattern={pattern} cursorStep={follow.cursorStep} marks={follow.running ? undefined : marks} />
    {follow.countdown !== null && <div className="practice-countdown" aria-live="assertive"><span>{follow.countdown}</span><small>預備</small></div>}
  </div>;

  return <main className="practice-page">
    <div className="practice-workspace">
      <header className="practice-header">
        <div><div className="practice-section-label">SYNQit / PRACTICE STUDIO</div>
          <h1>找到你的節奏<span aria-hidden="true">.</span></h1><p>選擇或匯入四小節節奏，先聽示範，再用 Pad 跟打。</p></div>
        <div className={`practice-mode ${fixture ? 'practice-mode-fixture' : ''}`}>
          <span className="practice-mode-light" aria-hidden="true" />{fixture ? '人工範例，非 AI 生成' : 'AI 生成模式'}
        </div>
      </header>
      <div className="practice-layout">
        <aside className="practice-sidebar" aria-label="練習設定">
          {mode === 'http' && <section className="practice-verification-switch" aria-label="D 驗證模式">
            <label><input type="checkbox" checked={flow.verificationEnabled} disabled={follow.running} onChange={event => flow.changeVerification(event.target.checked)} /> D 確定性檢查</label>
            <p>{flow.verificationEnabled ? '開啟：通過 D 才可播放。' : '實驗模式：D 未執行，僅觀察原始輸出與格式預覽，不播放。'}</p>
          </section>}
          {mode === 'http' && <div className="practice-input-modes" role="group" aria-label="需求輸入方式">
            <button type="button" className="practice-secondary" aria-pressed={textMode} disabled={follow.running} onClick={() => flow.changeMode('text')}>文字需求</button>
            <button type="button" className="practice-secondary" aria-pressed={!textMode} disabled={follow.running} onClick={() => flow.changeMode('options')}>直接選條件</button>
          </div>}
          {options ? <PracticeForm draft={flow.draft} options={options} fixture={fixture}
            loading={generating}
            hideCancel={flow.interpretationStatus === 'loading'}
            busyLabel={flow.interpretationStatus === 'loading' ? '正在理解…' : undefined}
            title={textMode ? '缺項預設條件' : undefined}
            hideSubmit={textMode}
            submitLabel={undefined}
            generateDisabled={follow.running} onChange={flow.setDraft} onGenerate={() => void flow.generate()} onCancel={flow.cancel} />
            : <div className="practice-form"><div className="practice-section-label">01 / CREATE</div><h2>設定你的練習</h2>
              {flow.optionsStatus !== 'error' && <p role="status">正在載入練習選項…</p>}</div>}
          {flow.optionsError && <ErrorPanel error={flow.optionsError} retry={() => void flow.loadOptions()} label="重新載入選項" />}
          <PadSetup pads={pads} pattern={currentPattern} locked={follow.running} keyboard={keyboard} onKeyboardChange={setKeyboard}
            fixture={fixture} lastHit={follow.lastHit} />
        </aside>
        <div className="practice-content">
          <ModelResponses flow={flow} api={api} active={active} fixture={fixture} previous={!!previous} locked={follow.running}>
            {textMode && <RequestInput flow={flow} options={options} locked={follow.running} />}
            {textMode && flow.interpretationError && <ErrorPanel error={flow.interpretationError} retry={() => void flow.interpret()} label="重試理解" disabled={follow.running} />}
            {flow.generationError && <ErrorPanel error={flow.generationError} retry={() => void (textMode ? flow.sendChat() : flow.generate())} label="重新生成" disabled={follow.running} />}
          </ModelResponses>
          <MidiImport disabled={follow.running} onConfirm={useImported} />
          <section className="practice-score-panel" aria-label="練習譜">
            <div className="practice-score-header"><div><div className="practice-section-label">02 / YOUR GROOVE</div>
              <h2>{override ? override.source === 'imported' ? '匯入的四小節節奏' : '建議的下一段練習' : flow.chatResult && !result ? '你的律動預覽' : experimentResult ? previous ? '上次未驗證結果' : '未驗證模型輸出' : result ? previous ? '上次生成結果' : '你的四小節練習' : '準備好下一段律動'}</h2></div>
              <div className="practice-tempo"><strong>{currentPattern?.bpm ?? chatPreview?.pattern.bpm ?? '—'}</strong><span>BPM</span></div>
            </div>
            <p className="practice-live-status" role="status" aria-live="polite">{override ? `${override.source === 'imported' ? '來源：MIDI 匯入' : '來源：已查證建議'}（${override.label}）。可示範播放或開始跟打。` : flow.notice}</p>
            {override ? <>
              {grid(override.pattern)}
              <div className="practice-legend"><span>格線：十六分音符</span><span>色塊深淺表示力度</span></div>
              <button type="button" className="practice-secondary" disabled={follow.running} onClick={() => setOverride(null)}>
                {result ? '改回生成的練習' : '移除這段節奏'}</button>
            </> : flow.chatResult && !result ? <section aria-label="對話律動預覽">{flow.chatResult.request && options && <ResultConditions request={flow.chatResult.request} options={options} />}<p>模型聲明條件：{flow.chatResult.request?.targetBpm ?? '—'} BPM；{flow.notice}</p>{chatPreview ? <PatternGrid pattern={chatPreview.pattern} /> : <p>{flow.chatResult.candidateJson ? '模型輸出無法顯示為譜面；原文可在對話詳情查看，沒有自動修補。' : '這次是文字回覆，沒有鼓譜。'}</p>}{flow.chatResult.validation && !flow.chatResult.validation.passed && <ul>{flow.chatResult.validation.errors.map((error,index)=><li key={index}>{error.message}</li>)}</ul>}</section> : experimentResult ? <ExperimentResult result={experimentResult} /> : result && options ? <>
              <ResultConditions request={result.request} options={options} />
              {grid(result.pattern)}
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
              <p>{fixture ? '載入人工範例或匯入 MIDI，預覽節奏、播放並跟打。' : textMode ? '在上方送出需求，或匯入 MIDI，鼓譜會直接顯示在這裡。' : '在左側設定條件並生成練習，或匯入 MIDI，這裡會顯示鼓聲與拍點。'}</p>
              <div className="practice-empty-meta">4 小節 <span>／</span> 3 種鼓聲 <span>／</span> 你的步調</div>
            </div>}
          </section>
          <section className="practice-transport" aria-label="播放與跟打控制">
            <div className="practice-transport-heading"><div className="practice-section-label">03 / LISTEN</div><p role="status" aria-live="polite">{audioStatus}</p></div>
            <div className="practice-transport-buttons">
              <button type="button" className="practice-secondary" onClick={() => void flow.enableAudio()} disabled={flow.audioEnabled || flow.audioBusy || flow.samplesStatus !== 'ready'}>啟用聲音</button>
              <button type="button" className="practice-primary" onClick={() => flow.play(override?.pattern)} disabled={!canPlay || flow.playing}><span aria-hidden="true">▶ </span>播放</button>
              <button type="button" className="practice-secondary" onClick={flow.stop} disabled={!flow.playing}>停止</button>
              <button type="button" className="practice-secondary" onClick={() => flow.play(override?.pattern)} disabled={!canPlay}>從頭重播</button>
            </div>
            {experimentResult && !override ? <p className="practice-field-help">實驗結果未經 D 驗證，播放停用。</p> : !currentPattern && <p className="practice-field-help">先建立或匯入練習，再播放你的節奏。</p>}
            {flow.audioError && <div className="practice-error" role="alert"><p>{flow.audioError}</p>
              <button type="button" className="practice-secondary" onClick={() => void (flow.samplesStatus === 'error' ? flow.prepareAudio() : flow.enableAudio())}>
                {flow.samplesStatus === 'error' ? '重新載入音檔' : '重新啟用聲音'}</button></div>}
          </section>
          <section className="practice-transport practice-follow" aria-label="Pad 跟打">
            <div className="practice-transport-heading"><div className="practice-section-label">04 / PLAY ALONG</div>
              <p role="status" aria-live="polite">{follow.phase === 'countdown' ? `倒數 ${follow.countdown ?? ''}` : follow.phase === 'recording' ? `跟打中 · 已收到 ${follow.hitCount} 擊` : follow.phase === 'scoring' ? '評分中…' : source === 'keyboard' ? '鍵盤模擬模式' : pads.inputConnected ? `輸入：${pads.selected?.name}` : '尚未選擇 MIDI 裝置'}</p></div>
            <p className="practice-field-help">「播放」是示範；「開始跟打」會固定這次的節奏、BPM 與綁定，先倒數 4 拍再開始，過程只有節拍器與你的 Pad 聲音。</p>
            <div className="practice-transport-buttons">
              {follow.running ? <button type="button" className="practice-secondary" onClick={() => follow.cancel()}>取消跟打</button>
                : <button type="button" className="practice-primary" onClick={startFollow} disabled={!!blocker || follow.phase === 'scoring' || !active}>開始跟打</button>}
            </div>
            {!follow.running && blocker && <p className="practice-field-help">開始前：{blocker}</p>}
            {follow.notice && <p className="practice-follow-notice" role="status">{follow.notice}</p>}
            {follow.phase === 'scoreError' && follow.scoreError && <ErrorPanel error={follow.scoreError} retry={follow.retryScore} label="重送評分（同一次紀錄）" />}
          </section>
          {follow.scored && <FollowResult scored={follow.scored} adviceStatus={follow.adviceStatus} advice={follow.advice} adviceError={follow.adviceError}
            onRetryAdvice={() => void follow.requestAdvice()} onUseAdvice={useAdvice} fixture={fixture} />}
          <HistoryPanel attempts={follow.attempts} status={follow.historyStatus} error={follow.historyError} onReload={() => void follow.loadHistory()} fixture={fixture} />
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
