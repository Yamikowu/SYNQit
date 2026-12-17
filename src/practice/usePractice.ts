import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatPracticeRequest, ChatPracticeSuccess, ExperimentalGenerationSuccess, InterpretationRequest, InterpretationSuccess, GenerationSuccess, OptionsResponse, PracticePattern, PracticeRequest } from '../../contracts';
import { validatePattern } from './pattern';
import type { PracticeApi } from './api';
import { PracticeApiError, messageOf } from './errors';
import { FIXTURE_REQUEST } from './fixture-api';
import { chatContext, readConversation, saveConversation, MAX_TURNS, type ChatTurn } from './conversation';
import { PracticePlayer, type PracticeAudio } from './player';
import { validateChat, validateChatRequest, validateExperiment, validateInterpretation, validateInterpretationRequest, validateGeneration, validateOptions, validateRequest } from './validation';

export type PracticeDraft = Omit<PracticeRequest, 'clientRequestId' | 'targetBpm'> & { targetBpm: string };
export type ChatReference = Pick<ChatPracticeRequest, 'referencePattern' | 'referenceDifficulty' | 'practiceTargetIndices'>;
type Status = 'idle' | 'loading' | 'ready' | 'error';
export type PlayerFactory = (onState: (running: boolean) => void) => PracticeAudio;
export const defaultPlayerFactory: PlayerFactory = (onState) => new PracticePlayer(onState);
const initialDraft = (): PracticeDraft => {
  const { clientRequestId: _, targetBpm, ...rest } = structuredClone(FIXTURE_REQUEST);
  return { ...rest, targetBpm: String(targetBpm) };
};

function playableChat(value: ChatPracticeSuccess | undefined): GenerationSuccess | null {
  if (!value || value.verification !== 'passed' || !value.request || !value.candidateJson) return null;
  try {
    const candidate = JSON.parse(value.candidateJson);
    const result = validateGeneration({ version:2, ok:true, requestId:value.requestId,clientRequestId:value.clientRequestId,
      request:value.request, pattern:candidate.pattern, explanation:candidate.explanation,generation:value.generation,
      validation:value.validation, ...(value.repair && { repair: value.repair }) },value.request);
    return result.ok ? result : null;
  } catch { return null; }
}

export function usePractice(api: PracticeApi, active: boolean, createPlayer: PlayerFactory = defaultPlayerFactory, textFirst = false) {
  const [restored] = useState(() => textFirst ? readConversation() : {conversation:{version:1 as const,turns:[] as ChatTurn[],draftText:''},warning:''});
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>(restored.conversation.turns);
  const [storageWarning, setStorageWarning] = useState(restored.warning);
  const [canPersist, setCanPersist] = useState(!restored.warning);
  const [conversationOwner, setConversationOwner] = useState(api);
  const [draft, setDraft] = useState(initialDraft);
  const [verificationEnabled, setVerificationEnabled] = useState(true);
  const [experimentResult, setExperimentResult] = useState<ExperimentalGenerationSuccess | null>(null);
  const [inputMode, setInputMode] = useState<'text' | 'options'>(textFirst ? 'text' : 'options');
  const [inputText, setInputText] = useState(restored.conversation.draftText);
  const [chatResult, setChatResult] = useState<ChatPracticeSuccess | null>(restored.conversation.turns.at(-1)?.response ?? null);
  const [chatDefaults, setChatDefaults] = useState<PracticeRequest | null>(restored.conversation.turns.at(-1)?.defaults ?? null);
  const [interpretation, setInterpretation] = useState<InterpretationSuccess | null>(null);
  const [interpretationStatus, setInterpretationStatus] = useState<Status>('idle');
  const [interpretationError, setInterpretationError] = useState<Error | null>(null);
  const [textChanged, setTextChanged] = useState(false);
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
    setInterpretationStatus((status) => status === 'loading' ? 'idle' : status);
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
    const saved = textFirst ? readConversation() : {conversation:{version:1 as const,turns:[] as ChatTurn[],draftText:''},warning:''};
    const last = saved.conversation.turns.at(-1);
    setChatTurns(saved.conversation.turns); setStorageWarning(saved.warning); setCanPersist(!saved.warning); setInputText(saved.conversation.draftText);
    setConversationOwner(api);
    const previous = [...saved.conversation.turns].reverse().find(turn => turn.response.verification === 'passed');
    setResult(playableChat(previous?.response)); setExperimentResult(null);
    setChatResult(last?.response ?? null); setChatDefaults(last?.defaults ?? null);
    setGenerationStatus(last ? 'ready' : 'idle');
    setGenerationError(null);
    if (last) { const {clientRequestId:_,targetBpm,...rest}=last.defaults;setDraft({...rest,targetBpm:String(targetBpm)}); } else setDraft(initialDraft());
    if (last) setNotice(`已恢復 ${saved.conversation.turns.length} 組對話；尚未自動播放。`);
    setInputMode(textFirst ? 'text' : 'options');
    setTextChanged(false);
    setVerificationEnabled(true);
    setInterpretation(null);
    setInterpretationError(null);
    setInterpretationStatus('idle');
    return () => { cancel(); optionsEpoch.current += 1; optionsController.current?.abort(); };
  }, [api, cancel, stop, textFirst]);

  useEffect(() => {
    if (!textFirst || conversationOwner !== api || !canPersist) return;
    if (!saveConversation({version:1,turns:chatTurns,draftText:inputText}))
      setStorageWarning('本機儲存失敗，重新整理可能遺失對話；目前仍可繼續操作。');
  }, [chatTurns,inputText,textFirst,api,conversationOwner,canPersist]);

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

  function changeVerification(enabled: boolean) {
    cancel(); stop(); setVerificationEnabled(enabled); setResult(null); setExperimentResult(null);
    setGenerationError(null); setGenerationStatus('idle');
    setNotice(enabled ? 'D 已開啟，生成後必須通過確定性檢查才可播放。' : 'D 已關閉：只觀察模型原始輸出，未驗證結果不播放。');
  }

  function changeMode(mode: 'text' | 'options') {
    cancel(); stop(); setChatResult(null); setInputMode(mode); setGenerationError(null);
    setInterpretation(null); setInterpretationError(null); setInterpretationStatus('idle');
  }

  function changeText(text: string) {
    cancel(); stop(); setInputText(text); setInterpretation(null); setInterpretationError(null);
    setGenerationError(null); setInterpretationStatus('idle'); setTextChanged(true);
  }

  async function interpret() {
    if (!activeRef.current || generating.current || !options || optionsStatus !== 'ready') return;
    let request: InterpretationRequest;
    try {
      const id = crypto.randomUUID();
      request = validateInterpretationRequest({ version: 2, clientRequestId: id, inputText: inputText.trim(),
        defaults: { ...draft, targetBpm: Number(draft.targetBpm), clientRequestId: id } });
      if (!api.interpret) throw new Error('目前服務不支援文字需求理解，請使用直接選條件。');
    } catch (error) { setInterpretationError(new Error(messageOf(error))); setInterpretationStatus('error'); return; }
    cancel(); stop();
    const serial = ++epoch.current;
    const controller = new AbortController(); requestController.current = controller; generating.current = true;
    setInterpretation(null); setInterpretationError(null); setGenerationError(null); setInterpretationStatus('loading');
    setResult(null); setExperimentResult(null); setNotice('正在理解需求，尚未生成鼓譜…');
    try {
      const raw = await api.interpret!(request, controller.signal);
      if (serial !== epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      const value = validateInterpretation(raw, request);
      if (!value.ok) throw new PracticeApiError(value);
      setInterpretation(value); setInterpretationStatus('ready');
      if (value.interpretation.status === 'ready') {
        const { clientRequestId: _, targetBpm, ...rest } = value.interpretation.resolvedRequest;
        setDraft({ ...rest, targetBpm: String(targetBpm) });
        setNotice('請檢查系統理解的條件與預設，確認後再生成。');
      } else setNotice('需求需要修正，請修改文字或預設條件後重送。');
    } catch (error) {
      if (serial !== epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      setInterpretationError(error instanceof Error ? error : new Error(messageOf(error))); setInterpretationStatus('error');
      setNotice('需求理解失敗，請手動重試理解。');
    } finally {
      if (serial === epoch.current) { generating.current = false; requestController.current = null; }
    }
  }

  function newConversation() {
    cancel();stop();setChatTurns([]);setChatResult(null);setChatDefaults(null);setInputText('');
    setResult(null);setExperimentResult(null);setInterpretation(null);setInterpretationError(null);setInterpretationStatus('idle');
    setGenerationError(null);setGenerationStatus('idle');setTextChanged(false);setStorageWarning('');setCanPersist(true);
    setNotice('已開始新對話，先前上下文不會再送給模型。');
  }

  function selectChatTurn(index: number) {
    const turn=chatTurns[index];if(!turn)return;
    cancel();stop();setChatResult(turn.response);setChatDefaults(turn.defaults);setExperimentResult(null);
    setResult(playableChat(turn.response));setGenerationError(null);setGenerationStatus('ready');setTextChanged(false);
    setNotice(`正在查看第 ${index+1} 段回覆的律動；下一次修改以這段譜面為參考。`);
  }

  async function sendChat(reference?: ChatReference, previousPattern?: PracticePattern) {
    if (!activeRef.current || generating.current || !options || optionsStatus !== 'ready') return;
    if (chatTurns.length >= MAX_TURNS) {setGenerationError(new Error('此對話已達 50 組，請開始新對話。'));return;}
    let request;
    try {
      const clientRequestId=crypto.randomUUID();
      const {scoreOmitted:_,...context}=chatContext(chatTurns,chatResult);
      request=validateChatRequest({version:2,clientRequestId,inputText:inputText.trim(),
        defaults:{...draft,difficulty:reference?.referenceDifficulty ?? draft.difficulty,
          targetBpm:reference?.referencePattern?.bpm ?? Number(draft.targetBpm),clientRequestId},
        verify:!!reference || verificationEnabled, ...(reference ?? context),
        ...(!reference && !context.currentPractice && previousPattern ? { previousPattern } : {})});
      if (!api.chat) throw new Error('目前服務不支援直接對話生成，請更新後端。');
    } catch(error) {setGenerationError(new Error(messageOf(error)));setGenerationStatus('error');return;}
    cancel();stop();const serial=++epoch.current;const controller=new AbortController();requestController.current=controller;generating.current=true;
    setChatResult(null);setResult(null);setExperimentResult(null);setGenerationError(null);setInterpretation(null);setInterpretationError(null);setGenerationStatus('loading');
    setNotice('正在回覆並編排律動…');
    try {
      const raw=await api.chat!(request,controller.signal);
      if(serial!==epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current!==api)return;
      const value=validateChat(raw,request);
      if(!value.ok)throw new PracticeApiError(value);
      if(value.verification==='passed' && value.request && value.candidateJson) {
        const candidate=JSON.parse(value.candidateJson);
        const accepted=validateGeneration({version:2,ok:true,requestId:value.requestId,clientRequestId:value.clientRequestId,request:value.request,
          pattern:candidate.pattern,explanation:candidate.explanation,generation:value.generation,validation:value.validation,
          ...(value.repair && { repair: value.repair })},value.request);
        if(!accepted.ok)throw new PracticeApiError(accepted);
        setResult(accepted);
      }
      setChatResult(value);setChatDefaults(request.defaults);setChatTurns(turns=>[...turns,{response:value,defaults:request.defaults}]);
      if (value.verification !== 'rejected') setInputText('');
      setGenerationStatus('ready');setTextChanged(false);
      setNotice(value.verification==='passed'?'律動已通過 D，可啟用聲音播放。':value.verification==='skipped'?'D 未執行，僅預覽、不播放。':value.verification==='rejected'?'D 未通過；保留模型回覆與譜面預覽，不播放。':'已收到回覆；這次沒有生成鼓譜。');
    } catch(error) {
      if(serial!==epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current!==api)return;
      setGenerationError(error instanceof Error?error:new Error(messageOf(error)));setGenerationStatus('error');setNotice('回覆失敗，可手動重試。');
    } finally {if(serial===epoch.current){generating.current=false;requestController.current=null;}}
  }

  async function generate() {
    if (!activeRef.current || generating.current || !options || optionsStatus !== 'ready') return;
    if (inputMode === 'text' && interpretation?.interpretation.status !== 'ready') return;
    let request: PracticeRequest;
    try { request = validateRequest({ ...draft, targetBpm: Number(draft.targetBpm), clientRequestId: crypto.randomUUID() }); }
    catch (error) { setGenerationError(new Error(messageOf(error))); setGenerationStatus('error'); return; }
    cancel();
    stop();
    const serial = ++epoch.current;
    const controller = new AbortController();
    requestController.current = controller;
    generating.current = true;
    setResult(null); setExperimentResult(null);
    setGenerationError(null);
    setGenerationStatus('loading');
    setNotice('正在建立練習，請稍候…');
    try {
      const sourceId = inputMode === 'text' ? interpretation?.requestId : undefined;
      if (!verificationEnabled && !api.generateExperiment) throw new Error('目前服務不支援實驗模式，請重新開啟 D。');
      const raw = verificationEnabled
        ? await api.generate(request, controller.signal, sourceId)
        : await api.generateExperiment!(request, controller.signal, sourceId);
      if (serial !== epoch.current || controller.signal.aborted || !activeRef.current || currentApi.current !== api) return;
      if (!verificationEnabled) {
        const experiment = validateExperiment(raw, request);
        if (!experiment.ok) throw new PracticeApiError(experiment);
        setExperimentResult(experiment); setTextChanged(false); setGenerationStatus('ready');
        setNotice('已取得模型原始輸出；D 未執行，這是實驗觀察，不是驗證通過，播放保持停用。');
        return;
      }
      const value = validateGeneration(raw, request);
      if (!value.ok) throw new PracticeApiError(value);
      setResult(value);
      setTextChanged(false);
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

  const getPlayer = useCallback(() => playerRef.current, []);

  /** Demo playback. Without an argument plays the verified generation; an imported/advice pattern is checked against the base rules. */
  function play(pattern?: PracticePattern) {
    const player = playerRef.current;
    if ((!pattern && (!verificationEnabled || !result)) || !player || !activeRef.current || !player.ready || !player.running) return;
    try {
      let target: PracticePattern;
      if (pattern) target = validatePattern(pattern);
      else { validateGeneration(result!, result!.request); target = result!.pattern; }
      player.play(target, () => { if (playerRef.current === player) setPlaying(false); });
      setPlaying(true);
      setAudioError('');
    } catch (error) { setPlaying(false); setAudioError(messageOf(error)); }
  }

  return { chatTurns, storageWarning, newConversation, selectChatTurn, contextInfo:chatContext(chatTurns,chatResult), chatResult, chatDefaults, sendChat, verificationEnabled, changeVerification, experimentResult, inputMode, changeMode, inputText, changeText, interpretation, interpretationStatus, interpretationError, interpret,
    textChanged, draft, setDraft, options, optionsStatus, optionsError, loadOptions, generationStatus, generationError,
    result, notice, generate, cancel, samplesStatus, audioEnabled, audioBusy, audioError, prepareAudio, enableAudio, playing, play, stop, getPlayer };
}
