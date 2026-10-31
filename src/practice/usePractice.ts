import { useCallback, useEffect, useRef, useState } from 'react';
import type { GenerationSuccess, OptionsResponse, PracticeRequest } from '../../contracts';
import type { PracticeApi } from './api';
import { PracticeApiError, messageOf } from './errors';
import { FIXTURE_REQUEST } from './fixture-api';
import { PracticePlayer, type PracticeAudio } from './player';
import { validateGeneration, validateOptions, validateRequest } from './validation';

export type PracticeDraft = Omit<PracticeRequest, 'clientRequestId' | 'targetBpm'> & { targetBpm: string };
type Status = 'idle' | 'loading' | 'ready' | 'error';
export type PlayerFactory = (onState: (running: boolean) => void) => PracticeAudio;
export const defaultPlayerFactory: PlayerFactory = (onState) => new PracticePlayer(onState);
const initialDraft = (): PracticeDraft => {
  const { clientRequestId: _, targetBpm, ...rest } = structuredClone(FIXTURE_REQUEST);
  return { ...rest, targetBpm: String(targetBpm) };
};

export function usePractice(api: PracticeApi, active: boolean, createPlayer: PlayerFactory = defaultPlayerFactory) {
  const [draft, setDraft] = useState(initialDraft);
  const [options, setOptions] = useState<OptionsResponse | null>(null);
  const [optionsStatus, setOptionsStatus] = useState<Status>('idle');
  const [optionsError, setOptionsError] = useState<Error | null>(null);
  const [generationStatus, setGenerationStatus] = useState<Status>('idle');
  const [generationError, setGenerationError] = useState<Error | null>(null);
  const [result, setResult] = useState<GenerationSuccess | null>(null);
  const [notice, setNotice] = useState('選擇條件，建立你的四小節練習。');
  const [samplesStatus, setSamplesStatus] = useState<Status>('loading');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<PracticeAudio | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const currentApi = useRef(api);
  currentApi.current = api;
  const epoch = useRef(0);
  const optionsEpoch = useRef(0);
  const audioEpoch = useRef(0);
  const generating = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const optionsController = useRef<AbortController | null>(null);
  const optionsRef = useRef<OptionsResponse | null>(null);

  const stop = useCallback(() => { playerRef.current?.stop(); setPlaying(false); }, []);
  const cancel = useCallback(() => {
    epoch.current += 1;
    requestController.current?.abort();
    requestController.current = null;
    if (generating.current) { setGenerationStatus('idle'); setNotice('生成已取消，可重新生成。'); }
    generating.current = false;
  }, []);

  const loadOptions = useCallback(async () => {
    if (!activeRef.current) return;
    optionsController.current?.abort();
    const controller = new AbortController();
    optionsController.current = controller;
    const serial = ++optionsEpoch.current;
    setOptionsStatus('loading');
    setOptionsError(null);
    try {
      const value = validateOptions(await api.getOptions(controller.signal));
      if (serial !== optionsEpoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      optionsRef.current = value;
      setOptions(value);
      setOptionsStatus('ready');
    } catch (error) {
      if (serial !== optionsEpoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      setOptionsStatus('error');
      setOptionsError(error instanceof Error ? error : new Error(messageOf(error)));
    }
  }, [api]);

  const prepareAudio = useCallback(async () => {
    const player = playerRef.current;
    if (!player) return;
    setSamplesStatus('loading');
    setAudioError('');
    try {
      await player.prepare();
      if (playerRef.current === player) setSamplesStatus('ready');
    } catch (error) {
      if (playerRef.current !== player) return;
      setSamplesStatus('error');
      setAudioError(messageOf(error));
    }
  }, []);

  useEffect(() => {
    const player = createPlayer((running) => {
      if (playerRef.current !== player) return;
      setAudioEnabled(running);
      if (!running) setPlaying(false);
    });
    playerRef.current = player;
    setAudioEnabled(false);
    setPlaying(false);
    void prepareAudio();
    return () => {
      audioEpoch.current += 1;
      if (playerRef.current === player) playerRef.current = null;
      void player.close().catch(() => {});
    };
  }, [createPlayer, prepareAudio]);

  useEffect(() => {
    cancel();
    stop();
    optionsEpoch.current += 1;
    optionsController.current?.abort();
    optionsRef.current = null;
    setOptions(null);
    setOptionsStatus('idle');
    setResult(null);
    setGenerationStatus('idle');
    setGenerationError(null);
    setDraft(initialDraft());
    return () => { cancel(); optionsEpoch.current += 1; optionsController.current?.abort(); };
  }, [api, cancel, stop]);

  useEffect(() => {
    if (active) { if (!optionsRef.current) void loadOptions(); }
    else {
      cancel();
      stop();
      audioEpoch.current += 1;
      setAudioBusy(false);
      optionsEpoch.current += 1;
      optionsController.current?.abort();
    }
  }, [active, api, loadOptions, cancel, stop]);

  useEffect(() => {
    const silence = () => {
      stop();
      audioEpoch.current += 1;
      setAudioBusy(false);
    };
    const visibility = () => { if (document.hidden) silence(); };
    window.addEventListener('blur', silence);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('blur', silence); document.removeEventListener('visibilitychange', visibility); };
  }, [stop]);

  async function generate() {
    if (!activeRef.current || generating.current || !options || optionsStatus !== 'ready') return;
    let request: PracticeRequest;
    try { request = validateRequest({ ...draft, targetBpm: Number(draft.targetBpm), clientRequestId: crypto.randomUUID() }); }
    catch (error) { setGenerationError(new Error(messageOf(error))); setGenerationStatus('error'); return; }
    cancel();
    stop();
    const serial = ++epoch.current;
    const controller = new AbortController();
    requestController.current = controller;
    generating.current = true;
    setResult(null);
    setGenerationError(null);
    setGenerationStatus('loading');
    setNotice('正在建立練習，請稍候…');
    try {
      const raw = await api.generate(request, controller.signal);
      if (serial !== epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      const value = validateGeneration(raw, request);
      if (!value.ok) throw new PracticeApiError(value);
      setResult(value);
      setGenerationStatus('ready');
      setNotice('練習已就緒。啟用聲音後即可播放。');
    } catch (error) {
      if (serial !== epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      setGenerationError(error instanceof Error ? error : new Error(messageOf(error)));
      setGenerationStatus('error');
      setNotice('生成失敗，請查看錯誤後手動重試。');
    } finally {
      if (serial === epoch.current) { generating.current = false; requestController.current = null; }
    }
  }

  async function enableAudio() {
    const player = playerRef.current;
    if (!player || !activeRef.current || audioBusy) return;
    const serial = ++audioEpoch.current;
    setAudioBusy(true);
    setAudioError('');
    try {
      await player.enable();
      if (serial === audioEpoch.current && playerRef.current === player && activeRef.current) setAudioEnabled(player.running);
    } catch (error) {
      if (serial === audioEpoch.current && playerRef.current === player && activeRef.current) setAudioError(messageOf(error));
    } finally { if (serial === audioEpoch.current && playerRef.current === player) setAudioBusy(false); }
  }

  function play() {
    const player = playerRef.current;
    if (!result || !player || !activeRef.current || !player.ready || !player.running) return;
    try {
      validateGeneration(result, result.request);
      player.play(result.pattern, () => { if (playerRef.current === player) setPlaying(false); });
      setPlaying(true);
      setAudioError('');
    } catch (error) { setPlaying(false); setAudioError(messageOf(error)); }
  }

  return { draft, setDraft, options, optionsStatus, optionsError, loadOptions, generationStatus, generationError,
    result, notice, generate, cancel, samplesStatus, audioEnabled, audioBusy, audioError, prepareAudio, enableAudio, playing, play, stop };
}
