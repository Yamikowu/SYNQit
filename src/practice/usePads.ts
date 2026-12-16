import { useCallback, useEffect, useRef, useState } from 'react';
import type { InstrumentId } from '../../contracts';
import { parseNoteMessage } from '../midi';
import { isPlayableKey } from '../phase2/core';
import { bindPad, loadBindings, saveBindings, type PadBinding, type PadNote } from './pads';
import { INSTRUMENT_LABELS } from './validation';

export type PadStatus = 'unsupported' | 'idle' | 'connecting' | 'ready' | 'denied';
export type PadInput = { id: string; name: string; connected: boolean };
type Options = {
  active: boolean;
  /** Bound or unbound positive Note On from the selected input (learn mode consumes notes instead). */
  onNote: (note: PadNote) => void;
  onKey: (code: string, timeStamp: number) => boolean;
  keyboard: boolean;
  sharedMidi?: { access: MIDIAccess | null; connect: () => Promise<MIDIAccess | null> };
  /** Freeze bindings while a take is running. */
  locked: boolean;
};

function isField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select, button, summary, a[href]'));
}

export function usePads({ active, onNote, onKey, keyboard, locked, sharedMidi }: Options) {
  const supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function' && window.isSecureContext;
  const [status, setStatus] = useState<PadStatus>(supported ? 'idle' : 'unsupported');
  const [message, setMessage] = useState(supported ? '按「連接 Pad」並允許瀏覽器使用 MIDI。' : '請用桌機版 Chrome 或 Edge，在 HTTPS 或 localhost 開啟練習頁後連接 Pad。');
  const [localAccess, setAccess] = useState<MIDIAccess | null>(null);
  const access = sharedMidi?.access ?? localAccess;
  const connectShared = sharedMidi?.connect;
  const [inputs, setInputs] = useState<PadInput[]>([]);
  const [inputId, setInputId] = useState('');
  const [bindings, setBindings] = useState<PadBinding[]>(() => loadBindings());
  const [learning, setLearning] = useState<InstrumentId | null>(null);
  const handlers = useRef({ onNote, onKey });
  handlers.current = { onNote, onKey };
  const learningRef = useRef(learning);
  learningRef.current = learning;
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;

  useEffect(() => { if (!saveBindings(bindings)) setMessage('綁定無法存到瀏覽器，重新整理後需重新綁定。'); }, [bindings]);
  useEffect(() => { if (locked || !active) setLearning(null); }, [locked, active]);

  useEffect(() => {
    if (!access) return;
    const refresh = () => {
      const list = Array.from(access.inputs.values()).map((input) => ({ id: input.id, name: input.name || input.id, connected: input.state === 'connected' }));
      setInputs(list);
      setStatus('ready');
      setInputId((current) => current || (list.filter((item) => item.connected).length === 1 ? list.find((item) => item.connected)!.id : ''));
    };
    refresh();
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access]);

  const selected = inputs.find((item) => item.id === inputId);
  const inputConnected = !!selected?.connected;

  useEffect(() => {
    if (!access || !inputId || !inputConnected || !active) return;
    const input = access.inputs.get(inputId);
    if (!input) return;
    const name = input.name || input.id;
    const listener = (event: MIDIMessageEvent) => {
      if (!event.data) return;
      const parsed = parseNoteMessage(event.data, event.timeStamp);
      if (!parsed || parsed.kind !== 'on' || parsed.velocity <= 0) return;
      const target = learningRef.current;
      if (target) {
        const { bindings: next, movedFrom } = bindPad(bindingsRef.current, { inputId, inputName: name, channel: parsed.channel, note: parsed.note, instrumentId: target });
        bindingsRef.current = next;
        setBindings(next);
        setMessage(`${INSTRUMENT_LABELS[target]} 已綁定 Ch ${parsed.channel} / Note ${parsed.note}${movedFrom ? `（原本屬於 ${INSTRUMENT_LABELS[movedFrom]}，已改綁）` : ''}。`);
        learningRef.current = null;
        setLearning(null);
        return;
      }
      handlers.current.onNote({ inputId, channel: parsed.channel, note: parsed.note, velocity: parsed.velocity, timeStamp: parsed.eventTime });
    };
    input.addEventListener('midimessage', listener);
    return () => input.removeEventListener('midimessage', listener);
  }, [access, inputId, inputConnected, active]);

  useEffect(() => {
    if (!keyboard || !active) return;
    const listener = (event: KeyboardEvent) => {
      if (isField(event.target) || !isPlayableKey(event)) return;
      if (handlers.current.onKey(event.code, event.timeStamp)) event.preventDefault();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [keyboard, active]);

  const connect = useCallback(async () => {
    if (!supported) return;
    setStatus('connecting');
    setMessage('正在請求 MIDI 權限…');
    try {
      const next = connectShared ? await connectShared() : await navigator.requestMIDIAccess({ sysex: false });
      if (!next) throw new Error('MIDI 無法連線');
      if (!connectShared) setAccess(next);
      setStatus('ready');
      setMessage(next.inputs.size ? '選擇你的 Pad，再綁定這份譜需要的鼓件。' : '請插上 Pad，再按「重新連接 Pad」。');
    } catch {
      setStatus('denied');
      setMessage('在瀏覽器網址列允許 MIDI，確認 Pad 已插上，再按「重新連接 Pad」。');
    }
  }, [supported, connectShared]);

  function selectInput(id: string) { if (!locked) { setInputId(id); setLearning(null); } }
  function startLearn(instrument: InstrumentId) {
    if (locked || !inputConnected) return;
    setLearning(instrument);
    setMessage(`請敲擊要作為 ${INSTRUMENT_LABELS[instrument]} 的 Pad…`);
  }
  function cancelLearn() { setLearning(null); setMessage('已取消綁定。'); }
  function clearInstrument(instrument: InstrumentId) {
    if (locked) return;
    setBindings((current) => current.filter((item) => !(item.inputId === inputId && item.instrumentId === instrument)));
    setMessage(`已清除 ${INSTRUMENT_LABELS[instrument]} 在此裝置的綁定。`);
  }

  return { supported, status, message, inputs, inputId, selected, inputConnected, selectInput, connect, bindings, learning, startLearn, cancelLearn, clearInstrument };
}
