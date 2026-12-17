import { useCallback, useEffect, useRef, useState } from 'react';
import type { InstrumentId, PerformanceEvent, PracticeAdviceSuccess, PracticeAttempt, PracticePattern, ScoreRequest, ScoreSuccess } from '../../contracts';
import type { PracticeApi } from './api';
import type { PracticeKeys } from '../phase2/practice-keyboard';
import { PracticeApiError, PracticeClientError, isAbort, messageOf } from './errors';
import { adviceRequest, buildScoreRequest, checkAdvice, checkFeedback, newAttemptId } from './follow-contract';
import { capture, missingInstruments, requiredInstruments, resolvePad, type PadBinding, type PadNote } from './pads';
import type { FollowClock, PracticeAudio } from './player';
import { INSTRUMENT_LABELS } from './validation';

export const COUNT_IN_BEATS = 4;
/** Late MIDI deliveries can still carry a timeStamp inside the window; wait briefly before closing the take. */
const CLOSE_GRACE_MS = 120;

export type TakeSource = 'midi' | 'keyboard';
export type FollowPhase = 'idle' | 'countdown' | 'recording' | 'scoring' | 'scored' | 'scoreError';
type Take = {
  id: string; pattern: PracticePattern; bindings: PadBinding[]; inputId: string; inputName: string; source: TakeSource;
  keys: PracticeKeys; skipAdvice?: boolean;
  clock: FollowClock; performance: PerformanceEvent[]; request: ScoreRequest | null; closed: boolean;
};
export type ScoredTake = { takeId: string; request: ScoreRequest; success: ScoreSuccess; source: TakeSource; inputName: string; clock: FollowClock };
type Status = 'idle' | 'loading' | 'ready' | 'error';
export type FollowReview = {
  scored: ScoredTake;
  advice: PracticeAdviceSuccess | null;
  adviceStatus: Status;
  adviceError: Error | null;
};
type Options = { api: PracticeApi; active: boolean; getPlayer: () => PracticeAudio | null; now?: () => number;
  onHit?: (instrument: InstrumentId, velocity: number, input: string | PadNote) => boolean };
export type StartInput = { pattern: PracticePattern | null; source: TakeSource; inputId: string; inputName: string; inputConnected: boolean;
  bindings: PadBinding[]; keys: PracticeKeys; audioReady: boolean; skipAdvice?: boolean };

export function followBlocker({ pattern, source, inputId, inputConnected, bindings, keys, audioReady }: StartInput): string | null {
  if (!pattern) return '先載入、生成或匯入一段節奏。';
  if (!audioReady) return '請先啟用聲音（跟打需要節拍器）。';
  if (source === 'keyboard') {
    const mapped = new Set(Object.values(keys));
    const missing = requiredInstruments(pattern).filter(drum => !mapped.has(drum));
    return missing.length ? `這段節奏缺少鍵位：${missing.map(drum => INSTRUMENT_LABELS[drum]).join('、')}。` : null;
  }
  if (!inputId || !inputConnected) return '請先連接 MIDI 並選擇輸入裝置。';
  const missing = missingInstruments(bindings, inputId, pattern);
  return missing.length ? `尚未綁定：${missing.map((id) => INSTRUMENT_LABELS[id]).join('、')}。` : null;
}

export function useFollow({ api, active, getPlayer, onHit, now = () => performance.now() }: Options) {
  const [phase, setPhase] = useState<FollowPhase>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [cursorStep, setCursorStep] = useState<number | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const [lastHit, setLastHit] = useState<InstrumentId | null>(null);
  const [notice, setNotice] = useState('');
  const [scored, setScored] = useState<ScoredTake | null>(null);
  const [scoreError, setScoreError] = useState<Error | null>(null);
  const [advice, setAdvice] = useState<PracticeAdviceSuccess | null>(null);
  const [adviceStatus, setAdviceStatus] = useState<Status>('idle');
  const [adviceError, setAdviceError] = useState<Error | null>(null);
  const [attempts, setAttempts] = useState<PracticeAttempt[] | null>(null);
  const [historyStatus, setHistoryStatus] = useState<Status>('idle');
  const [historyError, setHistoryError] = useState<Error | null>(null);
  const take = useRef<Take | null>(null);
  const scoredRef = useRef<ScoredTake | null>(null);
  const frame = useRef<number | null>(null);
  const controllers = useRef<{ score?: AbortController; advice?: AbortController; history?: AbortController }>({});
  const clockNow = useRef(now);
  clockNow.current = now;
  const currentApi = useRef(api);
  currentApi.current = api;

  const stopLoop = useCallback(() => {
    if (frame.current !== null) { (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout)(frame.current); frame.current = null; }
  }, []);

  const cancel = useCallback((reason = '已取消這次跟打，紀錄已捨棄，可重新開始。') => {
    const current = take.current;
    if (!current || current.closed) return;
    current.closed = true;
    take.current = null;
    stopLoop();
    getPlayer()?.stop();
    setCountdown(null); setCursorStep(null); setPhase(scoredRef.current ? 'scored' : 'idle');
    setNotice(reason);
  }, [getPlayer, stopLoop]);

  const loadHistory = useCallback(async () => {
    const source = currentApi.current;
    if (!source.listAttempts) { setHistoryStatus('error'); setHistoryError(new PracticeClientError('configuration', '目前服務不支援練習歷程。')); return; }
    controllers.current.history?.abort();
    const controller = new AbortController();
    controllers.current.history = controller;
    setHistoryStatus('loading'); setHistoryError(null);
    try {
      const value = await source.listAttempts(controller.signal);
      if (controller.signal.aborted || currentApi.current !== source) return;
      if (!value.ok) throw new PracticeApiError(value);
      setAttempts(value.attempts); setHistoryStatus('ready');
    } catch (error) {
      if (controller.signal.aborted || isAbort(error) || currentApi.current !== source) return;
      setHistoryError(error instanceof Error ? error : new Error(messageOf(error))); setHistoryStatus('error');
    } finally { if (controllers.current.history === controller) delete controllers.current.history; }
  }, []);

  const requestAdvice = useCallback(async () => {
    const target = scoredRef.current;
    const source = currentApi.current;
    if (!target) return;
    if (!source.advise) { setAdviceStatus('error'); setAdviceError(new PracticeClientError('configuration', '目前服務不支援下一步建議。')); return; }
    controllers.current.advice?.abort();
    const controller = new AbortController();
    controllers.current.advice = controller;
    setAdviceStatus('loading'); setAdviceError(null); setAdvice(null);
    try {
      const value = await source.advise(adviceRequest(target.success.requestId), controller.signal);
      if (controller.signal.aborted || scoredRef.current !== target) return;
      if (!value.ok) throw new PracticeApiError(value);
      if (value.feedback) checkFeedback(value.feedback, target.request.pattern, target.success.result);
      let exercise = value.advice;
      if (exercise) {
        try {
          checkAdvice(exercise, target.request.pattern, target.success.result);
          if (value.feedback?.rulesVersion && (!exercise.drill ||
            JSON.stringify(exercise.drill.citations.map(c => [c.eventIndex, c.timing])) !==
            JSON.stringify(value.feedback.citations.map(c => [c.eventIndex, c.timing])))) {
            throw new PracticeClientError('contract', '下一輪譜和教練回饋引用了不同拍點。');
          }
        } catch (error) {
          if (!value.feedback) throw error;
          exercise = undefined;
        }
      }
      setAdvice({ ...value, advice: exercise }); setAdviceStatus('ready');
      void loadHistory();
    } catch (error) {
      if (controller.signal.aborted || isAbort(error) || scoredRef.current !== target) return;
      setAdviceError(error instanceof Error ? error : new Error(messageOf(error))); setAdviceStatus('error');
    } finally { if (controllers.current.advice === controller) delete controllers.current.advice; }
  }, [loadHistory]);

  const submitScore = useCallback(async (current: Take) => {
    const source = currentApi.current;
    if (!current.request) return;
    controllers.current.score?.abort();
    const controller = new AbortController();
    controllers.current.score = controller;
    setPhase('scoring'); setScoreError(null);
    setNotice('正在評分…');
    try {
      if (!source.score) throw new PracticeClientError('configuration', '目前服務不支援評分 API。');
      const value = await source.score(current.request, current.id, controller.signal);
      if (controller.signal.aborted || take.current !== current) return;
      if (!value.ok) throw new PracticeApiError(value);
      const result: ScoredTake = { takeId: current.id, request: current.request, success: value, source: current.source, inputName: current.inputName, clock: current.clock };
      scoredRef.current = result;
      setScored(result); setPhase('scored');
      setNotice('評分完成。');
      if (!current.skipAdvice) void requestAdvice();
      void loadHistory();
    } catch (error) {
      if (controller.signal.aborted || isAbort(error) || take.current !== current) return;
      setScoreError(error instanceof Error ? error : new Error(messageOf(error))); setPhase('scoreError');
      setNotice('評分失敗；可用同一次紀錄重送。');
    } finally { if (controllers.current.score === controller) delete controllers.current.score; }
  }, [loadHistory, requestAdvice]);

  const close = useCallback((current: Take) => {
    if (current.closed) return;
    current.closed = true;
    stopLoop();
    setCountdown(null); setCursorStep(null);
    try { current.request = buildScoreRequest(current.pattern, current.performance); }
    catch (error) { take.current = null; setPhase(scoredRef.current ? 'scored' : 'idle'); setNotice(messageOf(error)); return; }
    void submitScore(current);
  }, [stopLoop, submitScore]);

  const loop = useCallback((current: Take) => {
    const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (callback: () => void) => setTimeout(callback, 16) as unknown as number;
    const tick = () => {
      if (take.current !== current || current.closed) return;
      const elapsed = clockNow.current() - current.clock.startPerfMs;
      if (elapsed < 0) {
        setPhase('countdown');
        setCountdown(Math.min(current.clock.countInBeats, Math.ceil(-elapsed / current.clock.beatMs)));
      } else if (elapsed < current.clock.durationMs) {
        setPhase('recording'); setCountdown(null);
        setCursorStep(Math.min(63, Math.floor(elapsed / (current.clock.beatMs / 4))));
      } else if (elapsed >= current.clock.durationMs + CLOSE_GRACE_MS) { close(current); return; }
      else setCursorStep(null);
      frame.current = schedule(tick);
    };
    tick();
  }, [close]);

  function start(input: StartInput) {
    const blocker = followBlocker(input);
    const player = getPlayer();
    if (blocker || !input.pattern) { setNotice(blocker ?? ''); return; }
    if (take.current && !take.current.closed) return;
    if (!player?.startFollow) { setNotice('目前的播放器不支援跟打。'); return; }
    controllers.current.score?.abort(); controllers.current.advice?.abort();
    let clock: FollowClock;
    const pattern = structuredClone(input.pattern);
    try { clock = player.startFollow(pattern, COUNT_IN_BEATS); }
    catch (error) { setNotice(messageOf(error)); return; }
    const current: Take = { id: newAttemptId(), pattern, bindings: input.bindings.filter((item) => item.inputId === input.inputId).map((item) => ({ ...item })),
      inputId: input.inputId, inputName: input.inputName, source: input.source, keys: { ...input.keys },
      skipAdvice: input.skipAdvice, clock, performance: [], request: null, closed: false };
    take.current = current;
    scoredRef.current = null;
    setScored(null); setScoreError(null); setAdvice(null); setAdviceStatus('idle'); setAdviceError(null);
    setHitCount(0); setLastHit(null);
    setPhase('countdown'); setCountdown(COUNT_IN_BEATS);
    setNotice(`倒數 ${COUNT_IN_BEATS} 拍後開始，請跟著節拍器敲擊。`);
    loop(current);
  }

  function record(instrument: InstrumentId | null, velocity: number, timeStamp: number, input: string | PadNote) {
    const current = take.current;
    if (instrument) {
      if (!onHit?.(instrument, velocity, input)) getPlayer()?.hit?.(instrument, velocity);
      setLastHit(instrument);
    }
    if (!current || current.closed) return;
    if (capture(current.performance, instrument, velocity, timeStamp, current.clock.startPerfMs, current.clock.durationMs)) setHitCount(current.performance.length);
  }

  /** MIDI Note On from the selected input. During a take only the frozen bindings count. */
  function handleNote(note: PadNote, liveBindings: PadBinding[]) {
    const current = take.current && !take.current.closed ? take.current : null;
    if (current?.source === 'keyboard') return;
    if (current && note.inputId !== current.inputId) return;
    record(resolvePad(current ? current.bindings : liveBindings, note), note.velocity, note.timeStamp, note);
  }

  function handleKey(code: string, timeStamp: number, liveKeys: PracticeKeys) {
    const current = take.current && !take.current.closed ? take.current : null;
    if (current && current.source !== 'keyboard') return false;
    const instrument = (current?.keys ?? liveKeys)[code];
    if (!instrument) return false;
    record(instrument, 100, timeStamp, code);
    return true;
  }

  /** Network or server failure: resend the identical body with the same attempt ID. */
  function retryScore() {
    const current = take.current;
    if (!current?.request || phase === 'scoring') return;
    void submitScore(current);
  }

  /** Drop finished results when the practice pattern changes; history stays. */
  const clearResult = useCallback(() => {
    if (take.current && !take.current.closed) return;
    controllers.current.score?.abort(); controllers.current.advice?.abort();
    take.current = null; scoredRef.current = null;
    setScored(null); setScoreError(null); setAdvice(null); setAdviceStatus('idle'); setAdviceError(null); setPhase('idle'); setNotice('');
  }, []);

  function restoreReview(review: FollowReview) {
    clearResult();
    scoredRef.current = review.scored;
    setScored(review.scored);
    setAdvice(review.advice);
    setAdviceStatus(review.adviceStatus);
    setAdviceError(review.adviceError);
    setPhase('scored');
  }

  useEffect(() => {
    const blur = () => cancel('視窗失焦，這次跟打已停止並捨棄，可重新開始。');
    const visibility = () => { if (document.hidden) cancel('頁面被切到背景，這次跟打已停止並捨棄，可重新開始。'); };
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); };
  }, [cancel]);

  useEffect(() => {
    if (active) { if (historyStatus === 'idle') void loadHistory(); return; }
    cancel('已離開 Practice，這次跟打已停止並捨棄。');
    const { score, advice: adviceController, history } = controllers.current;
    controllers.current = {};
    if (score) {
      score.abort();
      setPhase('scoreError'); setScoreError(new PracticeClientError('network', '離開頁面時評分尚未完成，可按「重送評分」以同一次紀錄重送。'));
    }
    if (adviceController) {
      adviceController.abort();
      setAdviceStatus('error'); setAdviceError(new PracticeClientError('network', '離開頁面時建議尚未完成，請重新取得。'));
    }
    if (history) { history.abort(); setHistoryStatus('idle'); }
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { stopLoop(); const all = controllers.current; all.score?.abort(); all.advice?.abort(); all.history?.abort(); }, [stopLoop]);

  const running = phase === 'countdown' || phase === 'recording';
  return { phase, running, countdown, cursorStep, hitCount, lastHit, notice, scored, scoreError, advice, adviceStatus, adviceError,
    attempts, historyStatus, historyError, start, cancel, handleNote, handleKey, retryScore, requestAdvice, loadHistory, clearResult, restoreReview };
}
