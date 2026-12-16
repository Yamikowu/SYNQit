import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import type { InstrumentId } from '../../contracts';
import type { WorkspaceOutput } from '../output/useWorkspaceOutput';
import type { LayoutV1 } from '../layout/core';
import { parseNoteMessage } from '../midi';
import {
  bindKeyboard, bindMidi, createProfile, isPlayableKey, keyboardOwner, midiOwner,
  reconcileProfile, setupFor, updateSetup, profileOutputMode, type ControllerProfileV2, type MidiBinding, type MidiOutSetup, type TriggerSetup,
} from './core';
import { loadProfile, saveWorkspace as saveWorkspaceData } from './storage';
import {
  BUILTIN_SAMPLES, MAX_SAMPLE_BYTES, decodeSample, listSamples, putSample, removeSample,
  type SampleAsset,
} from './samples';
import { PerformancePlayer, type PlaybackVoice } from './player';
import { assignBuiltInDrumKit, getPracticeKeys, practiceDrumFor, type PracticeKeys } from './practice-keyboard';
import './phase2.css';

type Conflict = { kind: 'midi'; binding: MidiBinding; targetId: string; ownerId: string } |
  { kind: 'keyboard'; code: string; targetId: string; ownerId: string };
type Recording = { recorder: MediaRecorder; stream: MediaStream; timer: number };
type HeldVoice = { triggerId: string; voice: PlaybackVoice | null };

function initialProfile(layout: LayoutV1): { profile: ControllerProfileV2; error: string } {
  try { return { profile: loadProfile(window.localStorage, layout) ?? createProfile(layout.id), error: '' }; }
  catch (error) { return { profile: createProfile(layout.id), error: error instanceof Error ? error.message : String(error) }; }
}

function fieldTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !!target.closest('input, textarea, select, [contenteditable="true"]');
}

export type Phase2Handle = { saveWorkspace: () => boolean; loadWorkspace: (layout: LayoutV1) => void; isDirty: () => boolean; getPracticeKeys: () => PracticeKeys;
  getDrumOutput: (drum: InstrumentId) => MidiOutSetup | undefined;
  playPracticeHit: (input: string | MidiBinding, velocity: number) => boolean;
  enablePracticeSamples: () => Promise<void>;
  stopPracticeSamples: () => void;
};

const Phase2 = forwardRef<Phase2Handle, {
  layout: LayoutV1; mode: 'bind' | 'play' | null; output: WorkspaceOutput; onSaved: () => void;
}>(function Phase2({ layout, mode, output, onSaved }, ref) {
  const [initial] = useState(() => initialProfile(layout));
  const [profile, setProfile] = useState(initial.profile);
  const [message, setMessage] = useState(initial.error || '選擇 Trigger 後即可綁定輸入與指派 Sample。');
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState(layout.triggers[0]?.id ?? '');
  const [learning, setLearning] = useState<'midi' | 'keyboard' | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const { access, release } = output;
  const [inputs, setInputs] = useState<MIDIInput[]>([]);
  const [inputId, setInputId] = useState('');
  const [audioStatus, setAudioStatus] = useState('尚未啟用聲音');
  const [customSamples, setCustomSamples] = useState<SampleAsset[]>([]);
  const [activeIds, setActiveIds] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [trimStart, setTrimStart] = useState('0');
  const [trimEnd, setTrimEnd] = useState('0');
  const [preparedVersion, setPreparedVersion] = useState(0);
  const player = useRef(new PerformancePlayer());
  const flashTimers = useRef(new Map<string, number>());
  const heldVoices = useRef(new Map<string, HeldVoice>());
  const recordingRef = useRef<Recording | null>(null);
  const previewRevision = useRef(0);
  const shortNoteTimers = useRef(new Set<number>());
  const selected = layout.triggers.find((trigger) => trigger.id === selectedId);
  const setup = selected ? setupFor(profile, selected.id) : null;
  const practiceDrum = setup && selected ? practiceDrumFor(setup, selected.label, customSamples.find(sample => sample.id === setup.sampleId)?.name) : undefined;
  const selectedInput = inputs.find((input) => input.id === inputId && input.state === 'connected');
  const availableInputs = inputs.filter((input) => input.state === 'connected');
  const supported = output.supported;
  const outputDirty = profileOutputMode(profile) !== output.mode;

  function changeProfile(next: ControllerProfileV2, status = '設定已修改，尚未儲存。') {
    setProfile(next);
    setDirty(true);
    setMessage(status);
  }

  useEffect(() => {
    if (profile.layoutId !== layout.id) {
      const loaded = initialProfile(layout);
      setProfile(loaded.profile);
      setDirty(false);
      setSelectedId(layout.triggers[0]?.id ?? '');
      setLearning(null);
      setConflict(null);
      setMessage(loaded.error || '已切換 Layout；請檢查對應 Profile。');
      return;
    }
    const next = reconcileProfile(profile, layout);
    if (next.triggers.length !== profile.triggers.length) {
      setProfile(next);
      setDirty(true);
      setMessage('已移除被刪除 Trigger 的綁定；請儲存工作空間。');
    }
    if (selectedId && !layout.triggers.some((trigger) => trigger.id === selectedId)) {
      setSelectedId(layout.triggers[0]?.id ?? '');
    }
  }, [layout, profile, selectedId]);

  useEffect(() => {
    let cancelled = false;
    listSamples().then((assets) => { if (!cancelled) setCustomSamples(assets); })
      .catch((error: unknown) => { if (!cancelled) setMessage(`自訂 Sample 無法載入：${String(error)}`); });
    void Promise.all(BUILTIN_SAMPLES.map((item) => player.current.prepare(item.id))).then(() => {
      if (!cancelled) setPreparedVersion((value) => value + 1);
    })
      .catch((error: unknown) => { if (!cancelled) setMessage(`內建 Sample 無法載入：${String(error)}`); });
    const currentPlayer = player.current;
    const timers = flashTimers.current;
    return () => {
      cancelled = true;
      if (recordingRef.current?.recorder.state === 'recording') {
        recordingRef.current.recorder.onstop = null;
        recordingRef.current.recorder.stop();
      }
      recordingRef.current?.stream.getTracks().forEach((track) => track.stop());
      if (recordingRef.current) window.clearTimeout(recordingRef.current.timer);
      timers.forEach((timer) => window.clearTimeout(timer));
      heldVoices.current.forEach(({ voice }) => voice?.stop());
      heldVoices.current.clear();
      shortNoteTimers.current.forEach((timer) => window.clearTimeout(timer));
      shortNoteTimers.current.clear();
      previewRevision.current += 1;
      void currentPlayer.close();
    };
  }, []);

  useEffect(() => {
    const ids = new Set(profile.triggers.map((item) => item.sampleId).filter((id): id is string => !!id));
    for (const id of ids) void player.current.prepare(id)
      .then(() => setPreparedVersion((value) => value + 1))
      .catch((error: unknown) => setMessage(`Sample ${id} 無法使用：${String(error)}`));
  }, [profile]);

  useEffect(() => {
    if (!access) return;
    const refresh = () => {
      setInputs(Array.from(access.inputs.values()));
    };
    refresh();
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access]);

  useEffect(() => {
    if (selectedInput || !inputId) return;
    setLearning(null);
    release(`midi:${inputId}:`);
    setMessage('MIDI Input 已斷線。重新插入並選擇設備後可繼續。');
  }, [selectedInput, inputId, release]);

  useEffect(() => {
    if (!setup?.sampleId) { setTrimStart('0'); setTrimEnd('0'); return; }
    const duration = player.current.duration(setup.sampleId) ?? customSamples.find((item) => item.id === setup.sampleId)?.duration ?? 0;
    setTrimStart(String(setup.trim?.startSeconds ?? 0));
    setTrimEnd(String(setup.trim?.endSeconds ?? Number(duration.toFixed(3))));
  }, [selectedId, setup?.sampleId, setup?.trim?.startSeconds, setup?.trim?.endSeconds, customSamples, preparedVersion]);

  function flash(id: string) {
    const previous = flashTimers.current.get(id);
    if (previous) window.clearTimeout(previous);
    setActiveIds((current) => current.includes(id) ? current : [...current, id]);
    flashTimers.current.set(id, window.setTimeout(() => {
      flashTimers.current.delete(id);
      if (![...heldVoices.current.values()].some((item) => item.triggerId === id)) {
        setActiveIds((current) => current.filter((item) => item !== id));
      }
    }, 150));
  }

  function playSample(id: string, velocity: number): PlaybackVoice | null {
    const target = setupFor(profile, id);
    if (!target.sampleEnabled || !target.sampleId) return null;
    if (!player.current.running) { setAudioStatus('請先按「啟用聲音」'); return null; }
    const voice = player.current.play(target, velocity);
    if (!voice) setMessage('Sample 尚未載入或 Trim 無效，請檢查設定。');
    return voice;
  }

  function fire(id: string, velocity: number) {
    flash(id);
    playSample(id, velocity);
  }

  function beginHeld(source: string, id: string, velocity: number) {
    if (heldVoices.current.has(source)) return;
    const voice = playSample(id, velocity);
    heldVoices.current.set(source, { triggerId: id, voice });
    setActiveIds((current) => current.includes(id) ? current : [...current, id]);
  }

  function endHeld(source: string) {
    const held = heldVoices.current.get(source);
    if (!held) return;
    heldVoices.current.delete(source);
    held.voice?.stop();
    if (!flashTimers.current.has(held.triggerId) &&
        ![...heldVoices.current.values()].some((item) => item.triggerId === held.triggerId)) {
      setActiveIds((current) => current.filter((id) => id !== held.triggerId));
    }
  }

  function triggerInput(id: string, velocity: number, source: string) {
    const target = setupFor(profile, id);
    if (output.mode === 'midi') {
      output.begin(source, target.midiOut, velocity);
      flash(id);
    } else if (target.playbackMode === 'hold') beginHeld(source, id, velocity);
    else fire(id, velocity);
  }

  function releaseInput(source: string) {
    output.end(source);
    endHeld(source);
  }

  function shortTrigger(id: string) {
    const source = `click:${crypto.randomUUID()}`;
    triggerInput(id, 100, source);
    const timer = window.setTimeout(() => {
      releaseInput(source);
      shortNoteTimers.current.delete(timer);
    }, 100);
    shortNoteTimers.current.add(timer);
  }

  useEffect(() => {
    if (!mode || !selectedInput) return;
    const onMessage = (message: MIDIMessageEvent) => {
      if (!message.data) return;
      const note = parseNoteMessage(message.data, message.timeStamp);
      if (!note) return;
      const source = `midi:${selectedInput.id}:${note.channel}:${note.note}`;
      if (note.kind === 'off') { releaseInput(source); return; }
      if (mode === 'bind' && learning === 'midi' && selected) {
        const binding = { channel: note.channel, note: note.note };
        const owner = midiOwner(profile, binding);
        if (owner && owner !== selected.id) setConflict({ kind: 'midi', binding, targetId: selected.id, ownerId: owner });
        else changeProfile(bindMidi(profile, selected.id, binding), `已綁定 Ch ${note.channel} / Note ${note.note}；請儲存。`);
        setLearning(null);
      } else if (mode === 'play') {
        const owner = midiOwner(profile, { channel: note.channel, note: note.note });
        if (owner) triggerInput(owner, note.velocity, source);
      }
    };
    selectedInput.addEventListener('midimessage', onMessage);
    return () => {
      selectedInput.removeEventListener('midimessage', onMessage);
      release(`midi:${selectedInput.id}:`);
      for (const key of heldVoices.current.keys()) if (key.startsWith('midi:')) endHeld(key);
    };
  }, [mode, selectedInput, learning, selected, profile, output.mode, release]);

  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (fieldTarget(event.target) || !isPlayableKey(event)) return;
      if (mode === 'bind' && learning === 'keyboard' && selected) {
        event.preventDefault();
        const owner = keyboardOwner(profile, event.code);
        if (owner && owner !== selected.id) setConflict({ kind: 'keyboard', code: event.code, targetId: selected.id, ownerId: owner });
        else changeProfile(bindKeyboard(profile, selected.id, event.code), `已綁定 ${event.code}；請儲存。`);
        setLearning(null);
      } else if (mode === 'play') {
        const owner = keyboardOwner(profile, event.code);
        if (owner) { event.preventDefault(); triggerInput(owner, 100, `key:${event.code}`); }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => releaseInput(`key:${event.code}`);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode, learning, selected, profile, output.mode]);

  useEffect(() => {
    setLearning(null);
    setConflict(null);
    const releaseAll = () => {
      heldVoices.current.forEach(({ voice }) => voice?.stop());
      heldVoices.current.clear();
      setActiveIds([]);
      previewRevision.current += 1;
      shortNoteTimers.current.forEach(clearTimeout);
      shortNoteTimers.current.clear();
      player.current.stopAll();
      if (mode) output.stop();
    };
    const hide = () => { if (document.hidden) releaseAll(); };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', hide);
      releaseAll();
    };
  }, [mode, output.mode, output.stop]);

  async function connectMidi() {
    const next = await output.connect();
    setMessage(next ? 'MIDI 已授權，請選擇輸入裝置。' : '無法連線 MIDI，請檢查瀏覽器權限。');
  }

  async function enableAudio() {
    try {
      await player.current.enable();
      setAudioStatus('聲音已啟用');
    } catch (error) { setAudioStatus(`聲音無法啟用：${String(error)}`); }
  }

  function useBuiltInDrumKit() {
    changeProfile(builtInKit, '已指派內建鼓聲。可在「綁定與聲音」儲存工作空間。');
    void enableAudio();
  }

  useEffect(() => {
    previewRevision.current += 1;
    if (mode === 'bind') {
      player.current.stopAll();
      output.stop();
    }
  }, [mode, selectedId, profile, output.stop]);

  async function preview() {
    if (!setup || !selected) return;
    if (output.mode === 'midi') {
      output.pulse(setup.midiOut, 100);
      flash(selected.id);
      return;
    }
    if (!setup.sampleEnabled || !setup.sampleId) return;
    const attempt = ++previewRevision.current;
    try {
      await player.current.enable();
      await player.current.prepare(setup.sampleId);
      if (attempt !== previewRevision.current) return;
      player.current.stopAll();
      setAudioStatus('聲音已啟用');
      if (player.current.play(setup, 100)) flash(selected.id);
      else setMessage('目前的 Trim 範圍無法播放。');
    } catch (error) { if (attempt === previewRevision.current) setMessage(`無法試聽：${String(error)}`); }
  }

  function saveWorkspace(): boolean {
    try {
      const cleaned = { ...reconcileProfile(profile, layout), outputMode: output.mode };
      saveWorkspaceData(window.localStorage, layout, cleaned);
      setProfile(cleaned);
      setDirty(false);
      onSaved();
      setMessage('Layout 與 Profile 已儲存；自訂 Sample 已保存在此瀏覽器。');
      return true;
    } catch (error) { setMessage(`儲存失敗：${String(error)}`); return false; }
  }

  useImperativeHandle(ref, () => ({
    saveWorkspace,
    isDirty: () => dirty || outputDirty,
    getPracticeKeys: () => getPracticeKeys(layout, profile, customSamples),
    getDrumOutput: drum => {
      for (const trigger of layout.triggers) {
        const configured = setupFor(profile, trigger.id);
        const sampleName = customSamples.find(sample => sample.id === configured.sampleId)?.name;
        if (configured.midiOut?.enabled && practiceDrumFor(configured, trigger.label, sampleName) === drum) return configured.midiOut;
      }
    },
    playPracticeHit: (input, velocity) => {
      const id = typeof input === 'string' ? keyboardOwner(profile, input) : midiOwner(profile, input);
      if (!id) return false;
      const target = setupFor(profile, id);
      if (output.mode === 'midi') {
        output.pulse(target.midiOut, velocity);
        return true;
      }
      if (!target.sampleEnabled || target.volume === 0) return true;
      return playSample(id, velocity) !== null;
    },
    enablePracticeSamples: () => player.current.enable(),
    stopPracticeSamples: () => player.current.stopAll(),
    loadWorkspace: (loadedLayout) => {
      output.stop();
      player.current.stopAll();
      const loaded = initialProfile(loadedLayout);
      setProfile(loaded.profile);
      setDirty(false);
      setSelectedId(loadedLayout.triggers[0]?.id ?? '');
      setLearning(null);
      setConflict(null);
      setMessage(loaded.error || '已載入 Layout 與對應 Profile。');
    },
  }));

  function assignSample(id: string | undefined) {
    if (!selected) return;
    changeProfile(updateSetup(profile, selected.id, { sampleId: id, trim: undefined }));
    if (id) void player.current.prepare(id)
      .then(() => setPreparedVersion((value) => value + 1))
      .catch((error: unknown) => setMessage(`Sample 無法載入：${String(error)}`));
  }

  async function importBlob(blob: Blob, name: string, targetId: string) {
    const decoded = await decodeSample(blob);
    const asset: SampleAsset = { id: crypto.randomUUID(), name, blob, type: blob.type, duration: decoded.duration };
    await putSample(asset);
    player.current.forget(asset.id);
    setCustomSamples((current) => [...current, asset]);
    setProfile((current) => updateSetup(current, targetId, { sampleId: asset.id, trim: undefined }));
    setDirty(true);
    setMessage(`已加入「${name}」，請儲存 Profile。`);
    await player.current.prepare(asset.id);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selected) return;
    try { await importBlob(file, file.name, selected.id); }
    catch (error) { setMessage(`上傳失敗：${String(error)}`); }
  }

  async function startRecording() {
    if (!selected || recordingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessage('此瀏覽器無法錄音；請使用支援麥克風錄製的安全頁面。');
      return;
    }
    let stream: MediaStream | null = null;
    try {
      const targetId = selected.id;
      const openedStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream = openedStream;
      const recorder = new MediaRecorder(openedStream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => setMessage('錄音失敗，請檢查麥克風狀態。');
      recorder.onstop = () => {
        openedStream.getTracks().forEach((track) => track.stop());
        if (recordingRef.current) window.clearTimeout(recordingRef.current.timer);
        recordingRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (blob.size > MAX_SAMPLE_BYTES) { setMessage('錄音超過 10 MB，沒有儲存。'); return; }
        void importBlob(blob, `錄音 ${new Date().toLocaleString('zh-TW')}`, targetId)
          .catch((error: unknown) => setMessage(`錄音無法使用：${String(error)}`));
      };
      recorder.start();
      const timer = window.setTimeout(() => recorder.stop(), 30000);
      recordingRef.current = { recorder, stream: openedStream, timer };
      setRecording(true);
      setMessage('錄音中，最長 30 秒。');
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setMessage(`無法開始錄音：${String(error)}`);
    }
  }

  function stopRecording() {
    if (recordingRef.current?.recorder.state === 'recording') recordingRef.current.recorder.stop();
  }

  function commitTrim() {
    if (!selected || !setup?.sampleId) return;
    const startSeconds = Number(trimStart);
    const endSeconds = Number(trimEnd);
    const duration = player.current.duration(setup.sampleId);
    if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || startSeconds < 0 ||
        endSeconds <= startSeconds || (duration !== null && endSeconds > duration + 0.001)) {
      setMessage('Trim 範圍無效，請確認開始與結束秒數。');
      return;
    }
    changeProfile(updateSetup(profile, selected.id, { trim: { startSeconds, endSeconds } }));
  }

  async function deleteAsset(asset: SampleAsset) {
    if (profile.triggers.some((item) => item.sampleId === asset.id)) {
      setMessage('此 Sample 仍被 Trigger 使用；請先取消所有指派。');
      return;
    }
    try {
      await removeSample(asset.id);
      player.current.forget(asset.id);
      setCustomSamples((current) => current.filter((item) => item.id !== asset.id));
      setMessage(`已刪除「${asset.name}」。`);
    } catch (error) { setMessage(`刪除失敗：${String(error)}`); }
  }

  function replaceConflict() {
    if (!conflict) return;
    const next = conflict.kind === 'midi'
      ? bindMidi(profile, conflict.targetId, conflict.binding, true)
      : bindKeyboard(profile, conflict.targetId, conflict.code, true);
    changeProfile(next, '已取代原綁定；請儲存。');
    setConflict(null);
  }

  const sampleOptions = [...BUILTIN_SAMPLES.map((item) => ({ id: item.id, name: item.name })),
    ...customSamples.map((item) => ({ id: item.id, name: item.name }))];
  const builtInKit = mode === 'play' && output.mode === 'sample' && !profile.triggers.some(item => item.sampleId)
    ? assignBuiltInDrumKit(layout, profile) : profile;
  const offerDrumKit = builtInKit !== profile;

  return <main className="phase2-shell">
    <header className="phase2-header">
      <h1>{mode === 'play' ? '演奏你的 Layout' : '綁定輸入與聲音'}</h1>
      <p>{mode === 'play' ? '用 Controller、鍵盤或畫面上的 Pad 自由演奏。' : '選一個 Pad，設定輸入和輸出後直接試聽。'}</p>
    </header>
    <div className="phase2-toolbar">
      <button onClick={connectMidi} disabled={!supported}>連接 MIDI</button>
      <select aria-label="選擇 MIDI Input" value={selectedInput ? inputId : ''} disabled={!access || !availableInputs.length}
        onChange={(event) => { output.stop(); setInputId(event.target.value); setLearning(null); }}>
        <option value="">{availableInputs.length ? '選擇 MIDI Input' : '沒有可用 MIDI Input'}</option>
        {availableInputs.map((input) => <option key={input.id} value={input.id}>{input.name || input.id}</option>)}
      </select>
      {mode === 'play' && output.mode === 'sample' && <><button onClick={enableAudio}>啟用聲音</button><span>{audioStatus}</span></>}
      {offerDrumKit && <button onClick={useBuiltInDrumKit}>使用內建鼓組</button>}
      {mode === 'bind' && <button className="phase2-save" onClick={saveWorkspace}>儲存工作空間 {dirty || outputDirty ? '●' : ''}</button>}
    </div>
    {!supported && <p className="phase2-warning">此瀏覽器或頁面不支援 Web MIDI；鍵盤與畫面點按仍可使用。</p>}
    {output.mode === 'midi' && selectedInput?.name && selectedInput.name === output.selected?.name &&
      <p className="phase2-warning">目前的 MIDI Input 和 Output 名稱相同，請確認 DAW 沒有將輸出的 Note 回送到 SYNQit。</p>}
    <p className="phase2-message" role="status" aria-live="polite">{message}</p>
    {conflict && <div className="phase2-conflict" role="group" aria-label="綁定衝突">
      <span>此輸入已綁定「{layout.triggers.find((item) => item.id === conflict.ownerId)?.label ?? '其他 Trigger'}」。要移到目前 Trigger 嗎？</span>
      <button onClick={replaceConflict}>取代原綁定</button>
      <button onClick={() => { setConflict(null); setMessage('已取消綁定。'); }}>取消</button>
    </div>}
    <div className={`phase2-workspace ${mode === 'play' ? 'playing' : ''}`}>
      <section className="phase2-board" aria-label="Trigger 畫布">
        <div className="phase2-board-top"><span>{layout.name}</span><span>{layout.triggers.length} Triggers</span></div>
        <div className="phase2-stage">
          {layout.triggers.map((trigger, index) => {
            const item = setupFor(profile, trigger.id);
            return <button key={trigger.id} type="button"
              className={`phase2-trigger pad-face ${activeIds.includes(trigger.id) ? 'active' : ''} ${selectedId === trigger.id && mode === 'bind' ? 'selected' : ''}`}
              style={{ left: `${trigger.x / layout.canvas.width * 100}%`, top: `${trigger.y / layout.canvas.height * 100}%`, width: `${trigger.width / layout.canvas.width * 100}%`, height: `${trigger.height / layout.canvas.height * 100}%`, '--pad-color': trigger.color } as CSSProperties}
              aria-label={`${trigger.label}${output.mode === 'midi' ? (item.midiOut?.enabled ? '，MIDI Out' : '，未設定 MIDI Out') : (item.sampleId ? '' : '，未指派聲音')}`}
              onPointerDown={(event) => {
                if (mode !== 'play' || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                triggerInput(trigger.id, 100, `pointer:${event.pointerId}`);
              }}
              onPointerUp={(event) => releaseInput(`pointer:${event.pointerId}`)}
              onPointerCancel={(event) => releaseInput(`pointer:${event.pointerId}`)}
              onLostPointerCapture={(event) => releaseInput(`pointer:${event.pointerId}`)}
              onClick={(event) => {
                if (mode !== 'play') { setSelectedId(trigger.id); return; }
                if (event.detail === 0) shortTrigger(trigger.id);
              }}>
              <strong className="pad-label">{trigger.label !== `Pad ${String(index + 1).padStart(2, '0')}` ? trigger.label || '未命名' : ''}</strong>
              <span className="pad-number">{index + 1}</span>
            </button>;
          })}
        </div>
        {mode === 'play' && <p className="phase2-help">{offerDrumKit
          ? '這個 Layout 還沒指派 Sample。使用內建鼓組後就能點按有音色的 Pad。'
          : '點按 Pad，或用已綁定的鍵盤與 MIDI 裝置演奏。'}</p>}
      </section>
      {mode === 'bind' && <aside className="phase2-inspector" aria-label="Trigger 綁定與 Sample 設定">
        {selected && setup ? <>
          <div className="section-kicker">SELECTED TRIGGER</div>
          <h2>{selected.label || '未命名'}</h2>
          <section>
            <h3>輸入綁定</h3>
            <p>MIDI：{setup.midi ? `Ch ${setup.midi.channel} / Note ${setup.midi.note}` : '未綁定'}</p>
            <div className="phase2-actions"><button onClick={() => { setLearning('midi'); setConflict(null); setMessage('等待目前 Input 的下一個 Note On…'); }} disabled={!selectedInput}>{learning === 'midi' ? '等待 MIDI…' : 'MIDI Learn'}</button>
              <button onClick={() => changeProfile(updateSetup(profile, selected.id, { midi: undefined }))} disabled={!setup.midi}>清除 MIDI</button></div>
            <p>鍵盤：{setup.keyboard?.code ?? '未綁定'}</p>
            <div className="phase2-actions"><button onClick={() => { setLearning('keyboard'); setConflict(null); setMessage('請按下一個鍵位…'); }}>{learning === 'keyboard' ? '等待按鍵…' : '設定按鍵'}</button>
              <button onClick={() => changeProfile(updateSetup(profile, selected.id, { keyboard: undefined }))} disabled={!setup.keyboard}>清除按鍵</button></div>
            {setup.keyboard && <label>練習用鼓件
              <select value={setup.practiceInstrument ?? ''} onChange={event => changeProfile(updateSetup(profile, selected.id, {
                practiceInstrument: (event.target.value || undefined) as TriggerSetup['practiceInstrument'],
              }))}>
                <option value="">自動判斷{practiceDrum && !setup.practiceInstrument ? `（${{ kick: 'Kick', snare: 'Snare', hihat: 'Hi-Hat' }[practiceDrum]}）` : ''}</option>
                <option value="kick">Kick</option><option value="snare">Snare</option><option value="hihat">Hi-Hat</option>
                <option value="skip">略過</option>
              </select>
            </label>}
            {setup.keyboard && !setup.practiceInstrument && !practiceDrum && <small>若要用這個鍵跟打，請選擇它對應的鼓件。</small>}
            {learning && <button className="phase2-cancel" onClick={() => { setLearning(null); setMessage('已取消 Learn。'); }}>取消 Learn</button>}
          </section>
          {output.mode === 'sample' ? <section>
            <h3>Sample 音色</h3>
            <label className="phase2-checkbox"><input type="checkbox" checked={setup.sampleEnabled}
              onChange={(event) => changeProfile(updateSetup(profile, selected.id, { sampleEnabled: event.target.checked }))} /> 啟用 Sample 輸出</label>
            <label htmlFor="playback-mode">播放方式</label>
            <select id="playback-mode" value={setup.playbackMode ?? 'one-shot'}
              onChange={(event) => changeProfile(updateSetup(profile, selected.id, { playbackMode: event.target.value as 'one-shot' | 'hold' }))}>
              <option value="one-shot">單次播放</option>
              <option value="hold">按住播放，放開停止</option>
            </select>
            <label htmlFor="sample-choice">指派聲音</label>
            <select id="sample-choice" value={setup.sampleId ?? ''} onChange={(event) => assignSample(event.target.value || undefined)}>
              <option value="">無 Sample</option>
              {sampleOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <div className="phase2-actions">
              <label className="phase2-file">上傳／取代<input type="file" accept="audio/*" onChange={upload} /></label>
              <button onClick={recording ? stopRecording : startRecording}>{recording ? '停止錄音' : '錄製 Sample'}</button>
            </div>
            <small>音檔最多 10 MB／30 秒。錄音需要麥克風權限。</small>
            {setup.sampleId && <>
              <div className="phase2-trim"><label>開始秒數<input type="number" min="0" step="0.01" value={trimStart} onChange={(event) => setTrimStart(event.target.value)} onBlur={commitTrim} /></label>
                <label>結束秒數<input type="number" min="0" step="0.01" value={trimEnd} onChange={(event) => setTrimEnd(event.target.value)} onBlur={commitTrim} /></label></div>
              <label htmlFor="sample-volume">音量 {Math.round(setup.volume * 100)}%</label>
              <input id="sample-volume" type="range" min="0" max="1" step="0.01" value={setup.volume}
                onChange={(event) => changeProfile(updateSetup(profile, selected.id, { volume: Number(event.target.value) }))} />
            </>}
          </section> : <section>
            <h3>MIDI Out</h3>
            <label className="phase2-checkbox"><input type="checkbox" checked={setup.midiOut?.enabled ?? false}
              onChange={(event) => changeProfile(updateSetup(profile, selected.id, { midiOut: {
                channel: setup.midiOut?.channel ?? setup.midi?.channel ?? 1,
                note: setup.midiOut?.note ?? setup.midi?.note ?? 60,
                enabled: event.target.checked,
              } }))} /> 啟用此 Trigger 的 MIDI Out</label>
            <div className="phase2-trim">
              <label>輸出 Channel<input type="number" min="1" max="16" step="1" value={setup.midiOut?.channel ?? setup.midi?.channel ?? 1}
                onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1 && value <= 16) changeProfile(updateSetup(profile, selected.id, { midiOut: { channel: value, note: setup.midiOut?.note ?? setup.midi?.note ?? 60, enabled: true } })); }} /></label>
              <label>輸出 Note<input type="number" min="0" max="127" step="1" value={setup.midiOut?.note ?? setup.midi?.note ?? 60}
                onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0 && value <= 127) changeProfile(updateSetup(profile, selected.id, { midiOut: { channel: setup.midiOut?.channel ?? setup.midi?.channel ?? 1, note: value, enabled: true } })); }} /></label>
            </div>
            <small>調整通道或 Note 即可啟用此 Pad。從頁首選擇 MIDI Output。</small>
          </section>}
          <button type="button" onClick={() => void preview()}
            disabled={output.mode === 'sample' ? !setup.sampleEnabled || !setup.sampleId : !setup.midiOut?.enabled || !output.selected}>試聽此 Pad</button>
          {output.mode === 'sample' && <section>
            <h3>自訂音檔</h3>
            {customSamples.length ? <ul className="phase2-library">{customSamples.map((asset) => <li key={asset.id}>
              <span>{asset.name}</span>
              <button disabled={profile.triggers.some((item) => item.sampleId === asset.id)} onClick={() => void deleteAsset(asset)}>刪除</button>
            </li>)}</ul> : <p>尚無上傳或錄製的 Sample。</p>}
            <small>正在使用的 Sample 須先取消所有指派，才能刪除。</small>
          </section>}
        </> : <p>請先在 Layout 編輯器新增 Trigger。</p>}
      </aside>}
    </div>
  </main>;
});

export default Phase2;
