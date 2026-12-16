import { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiOutSetup, OutputMode } from '../phase2/core';
import { MidiOutputRouter } from '../phase2/midi-output';

export type TimedMidiHit = Pick<MidiOutSetup, 'channel' | 'note'> & { timeMs: number; lengthMs: number; velocity: number };

export function useWorkspaceOutput(initial: OutputMode) {
  const [mode, setMode] = useState(initial);
  const modeRef = useRef(initial);
  const [access, setAccess] = useState<MIDIAccess | null>(null);
  const accessRef = useRef<MIDIAccess | null>(null);
  const connecting = useRef<Promise<MIDIAccess | null> | null>(null);
  const [ports, setPorts] = useState<MIDIOutput[]>([]);
  const [selected, setSelected] = useState<MIDIOutput | null>(null);
  const selectedRef = useRef<MIDIOutput | null>(null);
  const [status, setStatus] = useState('選擇 MIDI Output 後即可送出鼓聲。');
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const timed = useRef(new Set<ReturnType<typeof setTimeout>>());
  const revision = useRef(0);
  const serial = useRef(0);
  const supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function' && window.isSecureContext;

  const clearTimers = useCallback(() => {
    timed.current.forEach(clearTimeout);
    timed.current.clear();
  }, []);
  const [router] = useState(() => new MidiOutputRouter(message => {
    clearTimers();
    selectedRef.current = null;
    setSelected(null);
    setPreviewing(false);
    setStatus(`MIDI 輸出中斷。${message}。若 DAW 仍持音，請在 DAW 停止音符。`);
  }));

  const stop = useCallback(() => {
    clearTimers();
    const released = router.stopAll();
    setPreviewing(false);
    return released;
  }, [clearTimers, router]);

  const changeMode = useCallback((next: OutputMode) => {
    if (modeRef.current === next) return;
    stop();
    modeRef.current = next;
    setMode(next);
  }, [stop]);

  const connect = useCallback((): Promise<MIDIAccess | null> => {
    if (!supported) return Promise.resolve(null);
    if (accessRef.current) return Promise.resolve(accessRef.current);
    if (connecting.current) return connecting.current;
    setBusy(true);
    const request = navigator.requestMIDIAccess({ sysex: false }).then(value => {
      accessRef.current = value;
      setAccess(value);
      setStatus('選擇 AD2／DAW 使用的 MIDI Output。');
      return value;
    }).catch(() => {
      setStatus('請在瀏覽器允許 MIDI 存取，再試一次。');
      return null;
    }).finally(() => { connecting.current = null; setBusy(false); });
    connecting.current = request;
    return request;
  }, [supported]);

  const selectPort = useCallback(async (id: string) => {
    const attempt = ++revision.current;
    const port = accessRef.current?.outputs.get(id);
    const stopped = stop();
    const released = router.disarm() && stopped;
    selectedRef.current = null;
    setSelected(null);
    if (!released || !port || port.state !== 'connected') {
      if (released) setStatus('請選擇已連線的 MIDI Output。');
      setBusy(false);
      return;
    }
    setBusy(true);
    setStatus('正在連線 MIDI Output…');
    try {
      await port.open();
      if (attempt !== revision.current) return;
      router.arm(port);
      selectedRef.current = port;
      setSelected(port);
      setStatus(`MIDI Out：${port.name || port.id}`);
    } catch {
      if (attempt === revision.current) setStatus('MIDI Output 無法連線。請重新選擇輸出裝置。');
    } finally {
      if (attempt === revision.current) setBusy(false);
    }
  }, [router, stop]);

  useEffect(() => {
    if (!access) return;
    const refresh = () => {
      setPorts(Array.from(access.outputs.values()).filter(port => port.state === 'connected'));
      if (selectedRef.current?.state === 'disconnected') {
        revision.current += 1;
        stop();
        router.disarm();
        selectedRef.current = null;
        setSelected(null);
        setStatus('MIDI Output 已斷線。請重新選擇裝置，並確認 DAW 已停止殘留音符。');
        setBusy(false);
      }
    };
    refresh();
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access, router, stop]);

  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', hide);
      revision.current += 1;
      clearTimers();
      router.disarm();
    };
  }, [clearTimers, router, stop]);

  const begin = useCallback((source: string, target: MidiOutSetup | undefined, velocity: number) => {
    if (modeRef.current !== 'midi') return;
    if (!router.armed || !target?.enabled) {
      setStatus(router.armed ? '請先設定這個 Pad 的 MIDI Out 通道和 Note。' : '請先選擇 MIDI Output。');
      return;
    }
    router.begin(source, target, velocity);
    if (router.armed && selectedRef.current) setStatus(`MIDI Out：${selectedRef.current.name || selectedRef.current.id}`);
  }, [router]);
  const end = useCallback((source: string) => router.end(source), [router]);
  const release = useCallback((prefix: string) => router.releaseWhere(prefix), [router]);
  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = setTimeout(() => { timed.current.delete(timer); callback(); }, Math.max(0, delay));
    timed.current.add(timer);
  }, []);
  const pulse = useCallback((target: MidiOutSetup | undefined, velocity: number) => {
    const source = `pulse:${++serial.current}`;
    begin(source, target, velocity);
    if (router.armed) schedule(() => end(source), 90);
  }, [begin, end, router, schedule]);

  const play = useCallback((notes: readonly TimedMidiHit[], durationMs: number) => {
    if (modeRef.current !== 'midi' || !router.armed || !notes.length) return;
    stop();
    if (!router.armed) return;
    setPreviewing(true);
    notes.forEach((hit, index) => {
      const source = `preview:${index}`;
      schedule(() => begin(source, { channel: hit.channel, note: hit.note, enabled: true }, hit.velocity), hit.timeMs);
      schedule(() => end(source), Math.min(durationMs, hit.timeMs + hit.lengthMs));
    });
    schedule(stop, durationMs);
  }, [begin, end, router, schedule, stop]);

  return { mode, changeMode, access, connect, supported, ports, selected, selectPort, busy, status, stop, begin, end, release, pulse, play, previewing };
}

export type WorkspaceOutput = ReturnType<typeof useWorkspaceOutput>;
