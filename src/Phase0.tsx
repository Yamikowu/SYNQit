import { useEffect, useRef, useState } from 'react';
import { SamplePlayer, type AudioObservation } from './audio';
import { FIRST_PAD_NOTE, PAD_COUNT, padIndex, parseNoteMessage, type NoteEvent } from './midi';

type LoggedEvent = NoteEvent & {
  id: number;
  enteredAt: number;
  pad: number | null;
  audio: AudioObservation | null;
};

type PadActivity = { deadline: number; timer: number };

const SAMPLE_URL = '/samples/phase0-kick.wav';
const PAD_NOTES = Array.from({ length: PAD_COUNT }, (_, index) => FIRST_PAD_NOTE + index);

function formatClock(time: number): string {
  return new Date(performance.timeOrigin + time).toLocaleTimeString('zh-TW', {
    hour12: false, fractionalSecondDigits: 3,
  });
}

function milliseconds(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(2)} ms`;
}

export default function Phase0() {
  const supported = typeof navigator.requestMIDIAccess === 'function';
  const secure = window.isSecureContext;
  const player = useRef(new SamplePlayer());
  const activities = useRef(new Map<string, PadActivity>());
  const sequence = useRef(0);
  const [sampleStatus, setSampleStatus] = useState('Sample 載入中…');
  const [audioStatus, setAudioStatus] = useState('尚未啟用');
  const [midiStatus, setMidiStatus] = useState('尚未連線');
  const [access, setAccess] = useState<MIDIAccess | null>(null);
  const [inputs, setInputs] = useState<MIDIInput[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [activeKeys, setActiveKeys] = useState<string[]>([]);
  const [history, setHistory] = useState<LoggedEvent[]>([]);

  useEffect(() => {
    let cancelled = false;
    player.current.load(SAMPLE_URL)
      .then(() => { if (!cancelled) setSampleStatus('Sample 已預載並解碼'); })
      .catch((error: unknown) => {
        if (!cancelled) setSampleStatus(`Sample 無法使用：${String(error)}`);
      });
    return () => {
      cancelled = true;
      void player.current.close();
    };
  }, []);

  useEffect(() => {
    if (!access) return;
    const refresh = () => setInputs(Array.from(access.inputs.values()));
    refresh();
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access]);

  const selectedInput = inputs.find((input) => input.id === selectedId);
  const connected = selectedInput?.state === 'connected';

  useEffect(() => {
    const publish = () => setActiveKeys(Array.from(activities.current.keys()));
    const release = (key: string) => {
      const activity = activities.current.get(key);
      if (!activity) return;
      window.clearTimeout(activity.timer);
      const delay = Math.max(0, activity.deadline - performance.now());
      if (delay > 0) {
        activity.timer = window.setTimeout(() => release(key), delay);
      } else {
        activities.current.delete(key);
        publish();
      }
    };
    const onMessage = (message: MIDIMessageEvent) => {
      const enteredAt = performance.now();
      if (!message.data) return;
      const noteEvent = parseNoteMessage(message.data, message.timeStamp);
      if (!noteEvent) return;
      const pad = padIndex(noteEvent.note);
      const key = `${noteEvent.channel}:${noteEvent.note}`;
      let audio: AudioObservation | null = null;

      if (noteEvent.kind === 'on' && pad !== null) {
        try {
          audio = player.current.play(noteEvent.velocity);
          if (!audio) setAudioStatus('音訊未啟用或已暫停，請按「啟用聲音」');
        } catch (error) {
          setAudioStatus(`音訊播放失敗：${String(error)}`);
        }
        const previous = activities.current.get(key);
        if (previous) window.clearTimeout(previous.timer);
        const timer = window.setTimeout(() => release(key), 240);
        activities.current.set(key, { deadline: performance.now() + 120, timer });
        publish();
      } else if (noteEvent.kind === 'off') {
        release(key);
      }

      const entry: LoggedEvent = {
        ...noteEvent, id: ++sequence.current, enteredAt, pad, audio,
      };
      setHistory((current) => [entry, ...current].slice(0, 20));
    };

    if (connected && selectedInput) {
      selectedInput.addEventListener('midimessage', onMessage);
      setMidiStatus(`接收中：${selectedInput.name ?? '未命名設備'}`);
    } else if (selectedId) {
      setMidiStatus(`「${selectedName || selectedId}」已斷線；重新插入後可重選設備`);
    } else if (access) {
      setMidiStatus(inputs.some((input) => input.state === 'connected')
        ? '請選擇 MIDI Input'
        : '已授權，但目前沒有 MIDI Input；請接上設備');
    }
    return () => {
      selectedInput?.removeEventListener('midimessage', onMessage);
      for (const activity of activities.current.values()) window.clearTimeout(activity.timer);
      activities.current.clear();
      setActiveKeys([]);
    };
  }, [access, inputs, selectedInput, connected, selectedId, selectedName]);

  async function connectMidi() {
    if (!supported || !secure) return;
    setMidiStatus('請求 MIDI 權限中…');
    try {
      const result = await navigator.requestMIDIAccess({ sysex: false });
      setAccess(result);
      const available = Array.from(result.inputs.values()).filter((input) => input.state === 'connected');
      setMidiStatus(available.length ? '請選擇 MIDI Input' : '已授權，但目前沒有 MIDI Input；請接上設備');
    } catch (error) {
      setAccess(null);
      setInputs([]);
      setSelectedId('');
      setSelectedName('');
      setMidiStatus(`無法取得 MIDI 權限：${String(error)}。請檢查瀏覽器權限後重試`);
    }
  }

  async function enableAudio() {
    setAudioStatus('正在啟用音訊…');
    try {
      await player.current.enable();
      setAudioStatus('已啟用，可播放 Sample');
    } catch (error) {
      setAudioStatus(`音訊無法啟用：${String(error)}`);
    }
  }

  const latest = history[0];
  const availableInputs = inputs.filter((input) => input.state === 'connected');

  return (
    <main className="shell">
      <header className="header">
        <div className="brand">SYNQit <span>/ PHASE 0</span></div>
        <h1>敲下去，看見訊號，聽見聲音。</h1>
        <p>Web MIDI → 固定 4×4 Pad → 預載 Sample。此畫面用來驗證輸入與聲音路徑。</p>
      </header>

      <section className="setup" aria-label="連線設定">
        <div className="setup-block">
          <div className="section-kicker">01 / INPUT</div>
          <h2>MIDI 設備</h2>
          {!secure && <p className="warning">目前不是安全情境；請使用 localhost 或 HTTPS。</p>}
          {!supported && <p className="warning">此瀏覽器不支援 Web MIDI。請改用支援 Web MIDI 的桌面瀏覽器。</p>}
          <button onClick={connectMidi} disabled={!supported || !secure}>連接 MIDI</button>
          <label htmlFor="midi-input">選擇 Input</label>
          <select id="midi-input" value={connected ? selectedId : ''} disabled={!access || !availableInputs.length}
            onChange={(event) => {
              const id = event.target.value;
              setSelectedId(id);
              setSelectedName(inputs.find((input) => input.id === id)?.name ?? '');
            }}>
            <option value="">{availableInputs.length ? '請選擇設備' : '沒有可用設備'}</option>
            {availableInputs.map((input) => <option key={input.id} value={input.id}>{input.name || input.id}</option>)}
          </select>
          <p className="status" role="status">{midiStatus}</p>
        </div>
        <div className="setup-block">
          <div className="section-kicker">02 / AUDIO</div>
          <h2>Sample 播放</h2>
          <p className="sample-line">{sampleStatus}</p>
          <button onClick={enableAudio} disabled={!player.current.ready}>啟用聲音</button>
          <p className="status" role="status">{audioStatus}</p>
          <small>聲音需手動啟用；Pad 的視覺回饋可獨立運作。</small>
        </div>
      </section>

      <section className="performance" aria-label="固定 Pad 與事件觀察">
        <div className="pad-panel">
          <div className="panel-heading"><div><div className="section-kicker">03 / PLAY</div><h2>固定 4×4 Pad</h2></div><span>NOTE {FIRST_PAD_NOTE}–{FIRST_PAD_NOTE + PAD_COUNT - 1}</span></div>
          <div className="pad-grid">
            {PAD_NOTES.map((note, index) => {
              const active = activeKeys.some((key) => key.endsWith(`:${note}`));
              return <div key={note} className={`pad ${active ? 'pad-active' : ''}`} aria-label={`Pad ${index + 1}, Note ${note}${active ? ', 觸發中' : ''}`}>
                <span className="pad-number">{String(index + 1).padStart(2, '0')}</span>
                <strong>{note}</strong>
                <span className="pad-caption">MIDI NOTE</span>
              </div>;
            })}
          </div>
          <p className="panel-note">此映射是 Phase 0 測試常數。實機 Note 不同時，修改 <code>src/midi.ts</code> 的 <code>FIRST_PAD_NOTE</code>，並記錄實際值。</p>
        </div>

        <div className="monitor-panel">
          <div className="section-kicker">04 / MONITOR</div>
          <h2>最近一次 Note</h2>
          {latest ? <div className="last-event">
            <div className="last-type">NOTE {latest.kind.toUpperCase()} <span>{latest.pad === null ? '未映射' : `PAD ${String(latest.pad + 1).padStart(2, '0')}`}</span></div>
            <div className="last-note">{latest.note}</div>
            <dl>
              <div><dt>Velocity</dt><dd>{latest.velocity} / 127</dd></div>
              <div><dt>Channel</dt><dd>{latest.channel}</dd></div>
              <div><dt>事件時間</dt><dd>{formatClock(latest.eventTime)}</dd></div>
              <div><dt>程式內差值</dt><dd>{latest.audio ? milliseconds(latest.audio.startCallAt - latest.eventTime) : '—'}</dd></div>
            </dl>
          </div> : <p className="empty">選好 Input 並敲擊 Controller 後，這裡會顯示原始 Note 與 Velocity。</p>}
          <p className="monitor-hint">「程式內差值」是 MIDI 事件時間到呼叫 <code>start()</code> 前的差，並非敲擊到實際出聲的延遲。</p>
        </div>
      </section>

      <section className="log-panel" aria-label="事件紀錄">
        <div className="panel-heading"><div><div className="section-kicker">05 / TRACE</div><h2>事件紀錄</h2></div><span>最近 20 筆 Note 訊息</span></div>
        <div className="table-scroll"><table>
          <thead><tr><th>事件</th><th>Note</th><th>Ch</th><th>Velocity</th><th>Pad</th><th>MIDI 時間</th><th>進入處理</th><th>start() 呼叫</th><th>程式內差值</th><th>AudioContext 時間</th><th>base / output latency</th></tr></thead>
          <tbody>{history.length ? history.map((entry) => <tr key={entry.id}>
            <td>{entry.kind === 'on' ? 'On' : 'Off'}</td><td>{entry.note}</td><td>{entry.channel}</td><td>{entry.velocity}</td>
            <td>{entry.pad === null ? '—' : entry.pad + 1}</td>
            <td>{entry.eventTime.toFixed(2)} ms</td><td>{entry.enteredAt.toFixed(2)} ms</td>
            <td>{entry.audio ? `${entry.audio.startCallAt.toFixed(2)} ms` : '—'}</td>
            <td>{entry.audio ? milliseconds(entry.audio.startCallAt - entry.eventTime) : '—'}</td>
            <td>{entry.audio ? `${entry.audio.contextTime.toFixed(3)} s` : '—'}</td>
            <td>{entry.audio ? `${milliseconds(entry.audio.baseLatency === null ? null : entry.audio.baseLatency * 1000)} / ${milliseconds(entry.audio.outputLatency === null ? null : entry.audio.outputLatency * 1000)}` : '—'}</td>
          </tr>) : <tr><td colSpan={11} className="empty-row">尚無 Note 事件。非 Note 訊息會被忽略。</td></tr>}</tbody>
        </table></div>
        <p className="panel-note">所有時間戳以瀏覽器 performance 時鐘的毫秒表示。AudioContext 的 latency 是瀏覽器提供的估計值；端到端延遲仍須外部量測。</p>
      </section>
    </main>
  );
}
