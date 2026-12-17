import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Advice, Difficulty, GenerationSuccess, InstrumentId, PracticePattern } from '../../contracts';
import type { MidiBinding, MidiOutSetup } from '../phase2/core';
import type { PracticeKeys } from '../phase2/practice-keyboard';
import type { WorkspaceOutput } from '../output/useWorkspaceOutput';
import type { PracticeApi } from './api';
import ErrorPanel from './ErrorPanel';
import { FIXTURE_PATTERN } from './fixture-api';
import ExperimentResult from './ExperimentResult';
import FollowResult, { resultMarks } from './FollowResult';
import HistoryPanel from './HistoryPanel';
import MidiImport from './MidiImport';
import type { DrumPreset, Selection } from './midi-import';
import ModelResponses from './ModelResponses';
import PadSetup from './PadSetup';
import PatternGrid from './PatternGrid';
import PracticeForm from './PracticeForm';
import RequestInput from './RequestInput';
import { drillLabel } from './score-focus';
import { sameEvents, validatePattern } from './pattern';
import { buildPracticeStages, measurePracticeStage, type PracticeStage } from './progression';
import { drumTarget, originalMidiHits, practiceMidiHits } from './rhythm-output';
import { KEYBOARD_PADS, keysForDrum, requiredInstruments } from './pads';
import { createSettings, type PracticeMode, type PracticeSettings } from './settings';
import { experimentPreview, INSTRUMENT_LABELS } from './validation';
import { followBlocker, useFollow, type FollowReview, type TakeSource } from './useFollow';
import { usePads } from './usePads';
import { usePractice, type ChatReference, type PlayerFactory } from './usePractice';
import './practice.css';

type Source = 'midi' | 'ai';
type Rhythm = {
  pattern: PracticePattern; label: string; generation?: GenerationSuccess; preset?: DrumPreset; example?: boolean;
  origin?: PracticeOrigin;
  difficulty?: Difficulty;
  progression?: { stages: PracticeStage[]; index: number };
};
type PracticeOrigin = { rhythm: Rhythm; review: FollowReview };
type Audition = 'practice' | 'original' | 'generated' | 'score';
type PlaybackProps = {
  output?: WorkspaceOutput;
  getDrumOutput?: (drum: InstrumentId) => MidiOutSetup | undefined;
  playBoundHit?: (input: string | MidiBinding, velocity: number) => boolean;
  enableBoundSamples?: () => Promise<void> | undefined;
  stopBoundSamples?: () => void;
};
const NO_KEYS: PracticeKeys = {};

function PracticeWorkspace({ active, api, mode, createPlayer, keyboardBindings, onOpenBindings,
  output, getDrumOutput, playBoundHit, enableBoundSamples, stopBoundSamples }: {
  active: boolean; api: PracticeApi; mode: PracticeMode; createPlayer?: PlayerFactory;
  keyboardBindings: PracticeKeys; onOpenBindings?: () => void;
} & PlaybackProps) {
  const fixture = mode === 'fixture';
  const flow = usePractice(api, active, createPlayer, !fixture);
  const { result, options, experimentResult } = flow;
  const [rhythm, setRhythm] = useState<(Rhythm & { api: PracticeApi }) | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState<Source | null>(null);
  const [adviceEditor, setAdviceEditor] = useState<{
    reference: ChatReference & { referencePattern: PracticePattern }; origin: PracticeOrigin;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [padSetupOpen, setPadSetupOpen] = useState(false);
  const [inputPreference, setInputPreference] = useState<TakeSource | null>(null);
  const [takeSource, setTakeSource] = useState<TakeSource>('midi');
  const [rhythmError, setRhythmError] = useState(false);
  const [audition, setAudition] = useState<Audition | null>(null);
  const auditionRef = useRef<Audition | null>(null);
  const auditionRevision = useRef(0);
  const auditionFocus = useRef<HTMLButtonElement>(null);
  const chooserHeading = useRef<HTMLHeadingElement>(null);
  const sourceHeading = useRef<HTMLHeadingElement>(null);
  const scoreHeading = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const resultRegion = useRef<HTMLDivElement>(null);
  const padRegion = useRef<HTMLDivElement>(null);
  const historyRegion = useRef<HTMLDivElement>(null);
  const focusScore = useRef(false);
  const focusSource = useRef(false);
  const focusPads = useRef(false);
  const lastGeneration = useRef<GenerationSuccess | null>(null);
  const focusedAttempt = useRef<string | null>(null);

  const hasBoundKeys = Object.keys(keyboardBindings).length > 0;
  const sampleKeys = !hasBoundKeys;
  const keys = sampleKeys ? KEYBOARD_PADS : keyboardBindings;
  const source = inputPreference ?? (hasBoundKeys || rhythm?.example ? 'keyboard' : 'midi');
  const current = rhythm?.api === api ? rhythm : null;
  const pattern = current?.pattern ?? null;
  const midiMode = output?.mode === 'midi';
  const midiReady = !!output?.selected;
  const stopMidi = output?.stop;
  const follow = useFollow({ api, active, getPlayer: flow.getPlayer, onHit: (drum, velocity, input) => {
    if (playBoundHit?.(input, velocity)) return true;
    if (!midiMode) return false;
    output.pulse(drumTarget(drum, current?.preset ?? 'ad2', getDrumOutput?.(drum)), velocity);
    return true;
  } });
  const pads = usePads({ active, sharedMidi: output, keyboard: source === 'keyboard' && !!pattern, locked: follow.running,
    onNote: note => { if (!midiMode || !output.previewing) follow.handleNote(note, pads.bindings); },
    onKey: (code, time) => follow.handleKey(code, time, keys) });
  const chooseOpen = !pattern || choosing;
  const generating = flow.generationStatus === 'loading' || flow.interpretationStatus === 'loading';
  const textMode = flow.inputMode === 'text';
  const audioReady = flow.audioEnabled && (midiMode || flow.samplesStatus === 'ready');
  const inputName = source === 'keyboard' ? (sampleKeys ? '預設鍵位' : '綁定頁鍵位') : pads.selected?.name ?? '';
  const startInput = { pattern, source, inputId: pads.inputId, inputName,
    inputConnected: pads.inputConnected, bindings: pads.bindings, keys, audioReady, skipAdvice: !!current?.progression };
  const blocker = midiMode && !midiReady ? '請先在頁首選擇 MIDI Output。' : followBlocker(startInput);
  const showPads = !!pattern && !follow.running && padSetupOpen;
  const keyboardHint = source === 'keyboard' && pattern && !blocker ? requiredInstruments(pattern)
    .map(drum => `${INSTRUMENT_LABELS[drum]} ${keysForDrum(keys, drum).join('/')}`).join(' · ') : '';
  const previewReady = midiMode ? midiReady : flow.samplesStatus === 'ready';
  const canPlay = active && previewReady && !follow.running;
  const previewPlaying = (midiMode ? output.previewing : flow.playing) ? audition : null;
  const scoring = follow.phase === 'scoring';
  const visibleFeedback = follow.advice?.feedback?.rulesVersion ? follow.advice.feedback : follow.scored?.success.coaching;
  const marks = useMemo(() => follow.scored ? resultMarks(follow.scored.success.result, visibleFeedback?.citations) : undefined,
    [follow.scored, visibleFeedback]);
  const progression = current?.progression;
  const scoredPattern = follow.scored?.request.pattern;
  const stageResult = progression && pattern && follow.scored && scoredPattern?.bpm === pattern.bpm && sameEvents(scoredPattern, pattern)
    ? measurePracticeStage(follow.scored.success.result) : null;

  const stopAudition = useCallback(() => {
    auditionRevision.current += 1;
    if (auditionRef.current) {
      flow.stop();
      stopMidi?.();
    }
    auditionRef.current = null;
    setAudition(null);
  }, [flow.stop, stopMidi]);
  const stopImportAudition = useCallback(() => {
    if (auditionRef.current === 'practice' || auditionRef.current === 'original') stopAudition();
  }, [stopAudition]);

  const { clearResult } = follow;
  const acceptRhythm = useCallback((next: Rhythm, keepEditor = false) => {
    clearResult();
    setRhythm({ ...next, api });
    setChoosing(keepEditor);
    if (!keepEditor) setChoice(null);
    setRhythmError(false);
  }, [api, clearResult]);

  // Only a verified generation replaces the current practice. Editing the source or a failed request keeps it.
  useEffect(() => {
    if (result && result !== lastGeneration.current) {
      lastGeneration.current = result;
      acceptRhythm(adviceEditor ? {
        pattern: result.pattern, label: '依建議生成', generation: result, origin: adviceEditor.origin,
        preset: adviceEditor.origin.rhythm.preset, example: adviceEditor.origin.rhythm.example,
      } : { pattern: result.pattern, label: fixture ? '人工範例' : 'AI 建立', generation: result }, choice === 'ai');
      if (adviceEditor) setAdviceEditor({ ...adviceEditor, reference: {
        referencePattern: result.pattern, referenceDifficulty: result.request.difficulty,
      } });
    }
  }, [result, fixture, choice, adviceEditor, acceptRhythm]);
  useEffect(() => { clearResult(); }, [api, clearResult]);
  useEffect(() => {
    if (follow.running && takeSource === 'midi' && !pads.inputConnected) follow.cancel('Pad 已斷線。重新連接後再開始跟打。');
    if (follow.running && !flow.audioEnabled) follow.cancel('聲音已中斷。重新啟用聲音後再開始跟打。');
  }, [follow.running, follow.cancel, takeSource, pads.inputConnected, flow.audioEnabled]);
  useEffect(() => {
    stopAudition();
    stopBoundSamples?.();
    follow.cancel('聲音輸出已變更。確認輸出後再開始跟打。');
  }, [midiMode, output?.selected, follow.cancel, stopAudition, stopBoundSamples]);
  useEffect(() => {
    if (!active) stopAudition();
  }, [active, stopAudition]);
  useEffect(() => {
    if (active && follow.running) return;
    stopBoundSamples?.();
    if (!auditionRef.current) stopMidi?.();
  }, [active, follow.running, stopBoundSamples, stopMidi]);
  useEffect(() => {
    if (active && current && focusScore.current) {
      focusScore.current = false;
      (chooseOpen && choice === 'ai' ? auditionFocus : scoreHeading).current?.focus();
    }
  }, [active, current, chooseOpen, choice]);
  useEffect(() => {
    if (active && chooseOpen && focusSource.current) {
      focusSource.current = false;
      (choice ? sourceHeading : chooserHeading).current?.focus();
    }
  }, [active, choice, chooseOpen, adviceEditor]);
  useEffect(() => {
    if (active && follow.running) grid.current?.focus();
  }, [active, follow.running]);
  useEffect(() => {
    const id = follow.scored?.takeId;
    if (active && id && id !== focusedAttempt.current) {
      focusedAttempt.current = id;
      if (!historyOpen && !chooseOpen) resultRegion.current?.focus();
    }
  }, [active, follow.scored, historyOpen, chooseOpen]);
  useEffect(() => {
    if (active && historyOpen) historyRegion.current?.focus();
  }, [active, historyOpen]);
  useEffect(() => {
    if (active && showPads && focusPads.current) {
      focusPads.current = false;
      padRegion.current?.focus();
    }
  }, [active, showPads]);

  function selectSource(next: Source | null) {
    stopAudition();
    if (generating) flow.cancel();
    setAdviceEditor(null);
    focusScore.current = false;
    focusSource.current = true;
    setChoice(next);
    setChoosing(true);
  }

  function closeChooser() {
    stopAudition();
    if (generating) flow.cancel();
    setAdviceEditor(null);
    focusScore.current = true;
    setChoosing(false);
    setChoice(null);
  }

  function generate() {
    stopAudition();
    focusScore.current = true;
    void flow.generate();
  }

  function useImported(next: PracticePattern, label: string, preset: DrumPreset) {
    stopAudition();
    flow.stop();
    focusScore.current = true;
    acceptRhythm({ pattern: next, label, preset });
  }

  function practiceOrigin(): PracticeOrigin | null {
    const { scored, advice, adviceStatus, adviceError } = follow;
    if (!current || !scored || generating) return null;
    return current.origin ?? { rhythm: current, review: { scored, advice, adviceStatus, adviceError } };
  }

  function openAdviceEditor(text: string, targetIndices: number[]) {
    const origin = practiceOrigin();
    if (!origin || !current || !follow.scored) return;
    stopAudition();
    flow.changeMode('text');
    flow.changeText(`請根據這則建議編一段練習。\n${text}`);
    const difficulty = current.generation?.request.difficulty ?? current.difficulty;
    setAdviceEditor({ reference: {
      referencePattern: follow.scored.request.pattern,
      ...(difficulty ? { referenceDifficulty: difficulty } : {}),
      ...(targetIndices.length ? { practiceTargetIndices: targetIndices } : {}),
    }, origin });
    focusSource.current = true;
    setChoice('ai');
    setChoosing(true);
  }

  function sendText() {
    stopAudition();
    focusScore.current = true;
    void flow.sendChat(adviceEditor?.reference, pattern ?? undefined);
  }

  function useAdvice(advice: Advice) {
    const origin = practiceOrigin();
    if (!current || !origin) return;
    try {
      const next = validatePattern(structuredClone(advice.nextPattern));
      stopAudition();
      flow.stop();
      focusScore.current = true;
      setAdviceEditor(null);
      acceptRhythm({
        pattern: next, label: advice.drill?.instrumentId ? drillLabel(advice.drill.startBeat, advice.drill.instrumentId) : '依上次建議', preset: current.preset, example: current.example,
        difficulty: current.generation?.request.difficulty ?? current.difficulty,
        origin,
      });
    } catch { setRhythmError(true); }
  }

  function applyPracticeStage(origin: PracticeOrigin, stages: PracticeStage[], index: number) {
    const stage = stages[index];
    if (!stage) return;
    stopAudition();
    flow.stop();
    setAdviceEditor(null);
    focusScore.current = true;
    acceptRhythm({
      ...stage, preset: origin.rhythm.preset, example: origin.rhythm.example,
      origin, progression: { stages, index },
    });
  }

  function startProgression(instrument: InstrumentId) {
    const origin = practiceOrigin();
    if (!origin || follow.running || scoring) return;
    applyPracticeStage(origin, buildPracticeStages(origin.rhythm.pattern, instrument), 0);
  }

  function advanceProgression() {
    if (!current?.origin || !progression || !stageResult?.passed || follow.running || generating || scoring) return;
    applyPracticeStage(current.origin, progression.stages, progression.index + 1);
  }

  function returnToOriginal() {
    if (!current?.origin || follow.running) return;
    stopAudition();
    flow.stop();
    if (generating) flow.cancel();
    setAdviceEditor(null);
    focusedAttempt.current = null;
    const { rhythm: original, review } = current.origin;
    acceptRhythm(original);
    follow.restoreReview(review);
  }

  function startFollow() {
    if (blocker || generating || scoring) return;
    if (!midiMode) void enableBoundSamples?.()?.catch(() => { /* The Practice player can supply built-in hit sounds. */ });
    stopAudition();
    flow.stop();
    setPadSetupOpen(false);
    setChoosing(false);
    setChoice(null);
    setHistoryOpen(false);
    setTakeSource(source);
    follow.start(startInput);
  }

  async function enableFollowAudio() {
    if (midiMode) { await flow.enableAudio(); return; }
    await Promise.allSettled([flow.enableAudio(), enableBoundSamples?.()]);
  }

  async function previewPattern(next: PracticePattern, owner: Audition, preset: DrumPreset = 'ad2') {
    if (!canPlay || generating) return;
    stopAudition();
    const revision = ++auditionRevision.current;
    auditionRef.current = owner;
    setAudition(owner);
    if (midiMode) {
      output.play(practiceMidiHits(next, preset, getDrumOutput), next.bars * next.timeSignature[0] * 60000 / next.bpm);
    } else {
      if (!flow.audioEnabled) await flow.enableAudio();
      if (revision === auditionRevision.current) flow.play(next);
    }
  }

  function previewOriginal(selection: Selection, bpm: number) {
    if (!canPlay || !midiMode || generating) return;
    stopAudition();
    auditionRef.current = 'original';
    setAudition('original');
    output.play(originalMidiHits(selection, bpm), (selection.endBeat - selection.startBeat) * 60000 / bpm);
  }

  const editorResult = adviceEditor && adviceEditor.reference.referencePattern !== result?.pattern ? null : result;
  const candidate = flow.chatResult?.candidateJson && !editorResult ? experimentPreview(flow.chatResult.candidateJson) : null;
  const chatRuleErrors = flow.chatResult?.verification === 'rejected' ? flow.chatResult.validation?.errors ?? [] : [];
  const showModelDetails = choice === 'ai' || !!flow.chatTurns.length || !!current?.generation || !!flow.generationError || !!experimentResult;
  const optionsForm = options && <PracticeForm draft={flow.draft} options={options} loading={generating}
    hideSubmit={textMode} title={textMode ? '文字未指定時的預設條件' : '練習條件'} generateDisabled={follow.running}
    onChange={values => { stopAudition(); flow.setDraft(values); }} onGenerate={generate} onCancel={flow.cancel} />;
  const takeStatus = follow.phase === 'countdown' ? '準備，倒數四拍'
    : follow.phase === 'recording' ? `跟打中，已收到 ${follow.hitCount} 擊`
    : scoring ? '正在計算這次成績…' : '';

  return <main className="practice-page">
    <div className="practice-workspace">
      <header className="practice-header">
        <div>
          <h1>節奏練習</h1>
          <p>選一段節奏，跟著節拍器打四小節，再看哪裡打早、打晚或漏打。</p>
        </div>
        <button type="button" className="practice-secondary" aria-controls="practice-history" aria-expanded={historyOpen}
          disabled={follow.running} onClick={() => setHistoryOpen(!historyOpen)}>{historyOpen ? '收起練習歷程' : '練習歷程'}</button>
      </header>
      {fixture && <p className="practice-fixture-notice">人工範例，非 AI 生成。可用 Pad 或鍵盤試跟打。</p>}
      <div id="practice-history" ref={historyRegion} tabIndex={-1} aria-label="練習歷程" hidden={!historyOpen}>
        {historyOpen && <HistoryPanel attempts={follow.attempts} status={follow.historyStatus} error={follow.historyError}
          onReload={() => void follow.loadHistory()} fixture={fixture} />}
      </div>

      <div className="practice-stack">
        <section className="practice-panel practice-source" aria-labelledby="practice-choose-title" hidden={!chooseOpen}>
          <div className="practice-row-heading">
            <h2 id="practice-choose-title" ref={chooserHeading} tabIndex={-1}>選一段節奏</h2>
            {current && <button type="button" className="practice-secondary" onClick={closeChooser}>回到目前節奏</button>}
          </div>
          {!choice && <div className="practice-source-options">
            <button type="button" className="practice-source-option" disabled={follow.running} onClick={() => selectSource('midi')}>
              <strong>匯入 MIDI</strong><span>從 .mid 或 .midi 檔案選四小節。</span>
            </button>
            {fixture ? <button type="button" className="practice-source-option" onClick={generate} disabled={!options || generating || follow.running}>
              <strong>載入人工範例</strong><span>用 80 BPM 的四小節試跟打。</span>
            </button> : <button type="button" className="practice-source-option" disabled={follow.running} onClick={() => selectSource('ai')}>
              <strong>用 AI 建立節奏</strong><span>說出你想練的曲風、速度或鼓件。</span>
            </button>}
            {!fixture && FIXTURE_PATTERN.ok && <button type="button" className="practice-source-option" disabled={follow.running || generating}
              onClick={() => {
                if (!FIXTURE_PATTERN.ok) return;
                stopAudition();
                focusScore.current = true;
                acceptRhythm({ pattern: FIXTURE_PATTERN.pattern, label: '人工範例', example: true });
              }}>
              <strong>載入人工範例</strong><span>用 80 BPM 的四小節試跟打。</span>
            </button>}
          </div>}
          {fixture && !choice && <>
            {!options && flow.optionsError && <ErrorPanel error={flow.optionsError} retry={() => void flow.loadOptions()} label="重試載入範例" />}
            {generating && <p role="status">正在載入範例…</p>}
            {flow.generationError && <ErrorPanel error={flow.generationError} retry={generate} label="重試載入範例" />}
          </>}
          {choice && <div className="practice-row-heading practice-source-heading">
            <h3 ref={sourceHeading} tabIndex={-1}>{choice === 'midi' ? '匯入 MIDI' : adviceEditor ? '根據建議建立練習' : '用 AI 建立節奏'}</h3>
            <button type="button" className="practice-secondary" onClick={() => selectSource(null)}>選其他來源</button>
          </div>}
          {choice && !midiMode && flow.audioError && <p className="practice-error" role="alert">{flow.audioError}</p>}
          {choice && !midiMode && flow.samplesStatus === 'error' && <button type="button" className="practice-secondary"
            onClick={() => void flow.prepareAudio()}>重新載入試聽音檔</button>}
          <div hidden={choice !== 'midi'}><MidiImport disabled={follow.running || generating} onConfirm={useImported}
            midiMode={midiMode} previewReady={previewReady} previewBusy={flow.audioBusy}
            playing={previewPlaying === 'practice' || previewPlaying === 'original' ? previewPlaying : null}
            onPreview={(draft, preset) => void previewPattern(draft, 'practice', preset)} onPreviewOriginal={previewOriginal} onStop={stopImportAudition} /></div>
          {!fixture && <div hidden={choice !== 'ai'}>
            {!options && (flow.optionsError ? <ErrorPanel error={flow.optionsError} retry={() => void flow.loadOptions()} label="重新載入 AI 設定" />
              : <p role="status">正在載入 AI 設定…</p>)}
            {textMode && <RequestInput flow={flow} options={options} locked={follow.running} onEdit={stopAudition}
              onSend={sendText} referenceBpm={adviceEditor?.reference.referencePattern.bpm} onNewConversation={() => {
                stopAudition();
                clearResult();
                setRhythm(null);
                setRhythmError(false);
                lastGeneration.current = null;
                setAdviceEditor(null);
                flow.newConversation();
              }} />}
            {!adviceEditor && <details className="practice-disclosure">
              <summary>進階設定</summary>
              <div className="practice-input-modes" role="group" aria-label="建立節奏的方式">
                <button type="button" className="practice-secondary" aria-pressed={textMode} disabled={follow.running} onClick={() => { stopAudition(); flow.changeMode('text'); }}>文字需求</button>
                <button type="button" className="practice-secondary" aria-pressed={!textMode} disabled={follow.running} onClick={() => { stopAudition(); flow.changeMode('options'); }}>直接選條件</button>
              </div>
              {textMode && optionsForm}
              <label className="practice-check"><input type="checkbox" checked={flow.verificationEnabled} disabled={follow.running}
                onChange={event => { stopAudition(); flow.changeVerification(event.target.checked); }} /> D 確定性檢查</label>
              <p className="practice-field-help">開啟時，AI 建立的節奏通過規則檢查後才能用來練習。</p>
            </details>}
            {!textMode && optionsForm}
            {flow.generationError && <ErrorPanel error={flow.generationError}
              retry={textMode ? sendText : generate} label="重新生成" disabled={follow.running || generating} />}
            {editorResult && <div className="practice-action-row practice-import-listen">
              {editorResult.repair && <p role="status">已補上 {editorResult.repair.addedEventCount} 個鼓點，譜面已通過驗證。</p>}
              <button type="button" className="practice-secondary" ref={auditionFocus}
                disabled={!canPlay || generating || flow.audioBusy}
                onClick={() => previewPlaying === 'generated' ? stopAudition() : void previewPattern(editorResult.pattern, 'generated')}>
                {previewPlaying === 'generated' ? '停止試聽 AI 節奏' : '試聽 AI 節奏'}
              </button>
              {midiMode && !midiReady && <p className="practice-field-help">請先在頁首選擇 MIDI Output。</p>}
            </div>}
            {flow.chatResult && !editorResult && <div className="practice-ai-preview" role="status">
              <p>{flow.chatResult.reply}</p>
              {flow.chatResult.verification === 'none' && flow.chatResult.generation.provider !== 'synqit' &&
                <p>這次只收到文字回覆。可補充需求或直接指定練習條件。</p>}
              {flow.chatResult.verification === 'skipped' &&
                <p>本次跳過 D 規則檢查，鼓譜僅供預覽。開啟檢查後再送出，即可取得可跟打的節奏。</p>}
              {flow.chatResult.verification === 'rejected' && <p>這份鼓譜未通過規則檢查，目前僅供預覽。</p>}
              {chatRuleErrors.length > 0 && <>
                <ul aria-label="鼓譜未通過的規則">{chatRuleErrors.map(error => <li key={`${error.code}:${error.path}`}>{error.message}</li>)}</ul>
                {textMode && !adviceEditor && <button type="button" className="practice-secondary" disabled={generating || follow.running}
                  onClick={() => {
                    stopAudition();
                    flow.changeMode('options');
                  }}>改用表單生成</button>}
              </>}
              {candidate && <details className="practice-disclosure"><summary>查看候選鼓譜</summary><PatternGrid pattern={candidate.pattern} /></details>}
            </div>}
            {experimentResult && <ExperimentResult result={experimentResult} />}
          </div>}
        </section>

        {current && pattern && <section className="practice-panel practice-score-panel" aria-labelledby="practice-score-title">
          <div className="practice-score-header">
            <div className="practice-score-heading">
              <h2 id="practice-score-title" ref={scoreHeading} tabIndex={-1}>跟著打</h2>
              <p>{current.label} <span aria-hidden="true">·</span> 四小節
                {progression && <> <span aria-hidden="true">·</span> 分級練習第 {progression.index + 1}／{progression.stages.length} 級</>}
                {current.generation?.request.difficulty === 'advanced' && <> <span aria-hidden="true">·</span> 進階</>}
              </p>
            </div>
            <div className="practice-tempo"><strong>{pattern.bpm}</strong><span>BPM</span></div>
          </div>
          <div className="practice-transport" aria-label="播放與跟打控制">
            {!follow.running && !scoring && <div className="practice-transport-buttons">
              {!audioReady ? <button type="button" className="practice-primary"
                disabled={flow.audioBusy || (!midiMode && flow.samplesStatus === 'loading') || (midiMode && !midiReady)}
                onClick={() => void (!midiMode && flow.samplesStatus === 'error' ? flow.prepareAudio() : enableFollowAudio())}>
                {flow.audioBusy ? '正在啟用聲音…' : midiMode ? '啟用節拍器' : flow.samplesStatus === 'error' ? '重新載入音檔'
                  : flow.samplesStatus === 'loading' ? '正在載入鼓聲…' : '啟用聲音'}
              </button> : <>
                {!blocker ? <button type="button" className="practice-primary" onClick={startFollow} disabled={generating || !active}>開始跟打</button>
                  : !showPads && <button type="button" className="practice-primary" onClick={() => {
                    focusPads.current = true;
                    setPadSetupOpen(true);
                  }}>選擇輸入</button>}
                {!blocker && !showPads && <button type="button" className="practice-secondary" onClick={() => {
                  focusPads.current = true;
                  setPadSetupOpen(true);
                }}>輸入設定</button>}
              </>}
              {(audioReady || midiMode) && <button type="button" className="practice-secondary" disabled={!canPlay || generating || flow.audioBusy}
                onClick={() => previewPlaying === 'score' ? stopAudition() : void previewPattern(pattern, 'score', current.preset)}>
                {previewPlaying === 'score' ? '停止示範' : '聽示範'}
              </button>}
              {previewPlaying === 'score' && <button type="button" className="practice-secondary" onClick={() => void previewPattern(pattern, 'score', current.preset)}>從頭重播</button>}
              {!chooseOpen && <button type="button" className="practice-secondary" onClick={() => selectSource(null)}>更換節奏</button>}
              {current.origin && <button type="button" className="practice-secondary" onClick={returnToOriginal}>返回最初原譜與成績</button>}
            </div>}
            {takeStatus && <div className="practice-take-status">
              <p role="status">{takeStatus}</p>
              {follow.running && <button type="button" className="practice-secondary" onClick={() => {
                follow.cancel();
                stopMidi?.();
                scoreHeading.current?.focus();
              }}>取消跟打</button>}
            </div>}
            {!takeStatus && !follow.scoreError && !showPads && <p className="practice-field-help" role="status">
              {generating ? '等新節奏建立完成後即可跟打。' : follow.phase === 'idle' && follow.notice ? follow.notice
                : midiMode && !midiReady ? blocker : !audioReady ? (midiMode ? '開啟節拍器後即可跟打。' : '開啟聲音後就能聽示範。')
                  : blocker ? (source === 'keyboard' ? blocker : '選擇鍵盤或 MIDI Pad 後即可跟打。')
                  : keyboardHint ? `鍵盤：${keyboardHint}` : '倒數四拍後，依照鼓譜跟著節拍器打。'}
            </p>}
            {flow.audioError && (!midiMode || flow.samplesStatus !== 'error') && <p className="practice-error" role="alert">{flow.audioError}</p>}
            {follow.phase === 'scoreError' && follow.scoreError && <ErrorPanel error={follow.scoreError}
              message="評分未送達。可以重送這次的紀錄。" retry={follow.retryScore} label="重送這次評分" />}
          </div>
          {showPads && <div ref={padRegion} tabIndex={-1} aria-label="練習輸入設定">
            <PadSetup pads={pads} pattern={pattern} locked={scoring} source={source} onSourceChange={setInputPreference}
              keys={keys} sampleKeys={sampleKeys} lastHit={follow.lastHit} onOpenBindings={onOpenBindings} onClose={() => {
                setPadSetupOpen(false);
                scoreHeading.current?.focus();
              }} />
          </div>}
          <div className="practice-grid-stage" ref={grid} tabIndex={-1} aria-label="四小節節奏格">
            <PatternGrid pattern={pattern} cursorStep={follow.cursorStep} marks={follow.running ? undefined : marks} />
            {follow.countdown !== null && <div className="practice-countdown" aria-hidden="true"><span>{follow.countdown}</span><small>預備</small></div>}
          </div>
          {current.generation && <details className="practice-details"><summary>生成紀錄</summary>
            <p className="practice-generation-description">{current.generation.explanation}</p>
            <dl><div><dt>Request ID</dt><dd>{current.generation.requestId}</dd></div>
              <div><dt>模型</dt><dd>{current.generation.generation.model}</dd></div>
              <div><dt>Prompt</dt><dd>{current.generation.generation.promptVersion}</dd></div></dl>
          </details>}
        </section>}
        {follow.scored && <div ref={resultRegion} tabIndex={-1}>
          <FollowResult scored={follow.scored} adviceStatus={follow.adviceStatus} advice={follow.advice} adviceError={follow.adviceError}
            onRetryAdvice={() => void follow.requestAdvice()} onUseAdvice={useAdvice} fixture={fixture}
            onGenerateFromAdvice={api.chat && !generating ? openAdviceEditor : undefined}
            progressionDrums={current && !progression ? requiredInstruments((current.origin?.rhythm ?? current).pattern) : undefined}
            onStages={stages => {
              const origin = practiceOrigin();
              if (origin && !follow.running && !scoring) applyPracticeStage(origin, stages, 0);
            }}
            onStartProgression={generating ? undefined : startProgression}
            stage={progression ? {
              result: stageResult, hasNext: progression.index + 1 < progression.stages.length, onAdvance: advanceProgression,
            } : undefined}
            onRepeat={() => {
              if (!current) return;
              stopAudition();
              follow.clearResult();
              scoreHeading.current?.focus();
            }} />
          {rhythmError && <p role="alert" className="practice-error">這份建議的鼓譜無法使用。你可以用目前節奏再練一次。</p>}
        </div>}
        {showModelDetails && <ModelResponses flow={flow} api={api} active={active} fixture={fixture} locked={follow.running || generating}
          onSelectTurn={index => {
            stopAudition();
            setAdviceEditor(null);
            focusScore.current = flow.chatTurns[index].response.verification === 'passed';
            flow.selectChatTurn(index);
          }} />}
      </div>
    </div>
  </main>;
}

export default function Practice({ active, settings, createPlayer, keyboardBindings = NO_KEYS, onOpenBindings, ...playback }: {
  active: boolean; settings?: PracticeSettings; createPlayer?: PlayerFactory; keyboardBindings?: PracticeKeys; onOpenBindings?: () => void;
} & PlaybackProps) {
  const [initial] = useState(() => {
    try { return { settings: createSettings(), error: '' }; }
    catch (error) { return { settings: null, error: error instanceof Error ? error.message : String(error) }; }
  });
  const value = settings ?? initial.settings;
  if (!value) return <main className="practice-page"><div className="practice-workspace"><h1>Practice 設定錯誤</h1><p role="alert">{initial.error}</p></div></main>;
  return <PracticeWorkspace key={value.mode} active={active} api={value.api} mode={value.mode} createPlayer={createPlayer}
    keyboardBindings={keyboardBindings} onOpenBindings={onOpenBindings} {...playback} />;
}
