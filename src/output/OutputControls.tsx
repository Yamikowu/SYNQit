import type { WorkspaceOutput } from './useWorkspaceOutput';
import './output.css';

export default function OutputControls({ output }: { output: WorkspaceOutput }) {
  return <section className="workspace-output" aria-label="工作空間聲音輸出">
    <div className="workspace-output-field"><label htmlFor="workspace-output-mode">聲音輸出</label>
      <select id="workspace-output-mode" value={output.mode}
        onChange={event => output.changeMode(event.target.value === 'midi' ? 'midi' : 'sample')}>
        <option value="sample">Sample（網頁音色）</option>
        <option value="midi">MIDI Out（AD2／DAW）</option>
      </select>
    </div>
    {output.mode === 'midi' && <>
      {output.access ? <div className="workspace-output-field"><label htmlFor="workspace-output-port">MIDI Output</label>
        <select id="workspace-output-port" value={output.selected?.id ?? ''} disabled={output.busy}
          onChange={event => void output.selectPort(event.target.value)}>
          <option value="">{output.ports.length ? '選擇輸出裝置' : '找不到已連線的裝置'}</option>
          {output.ports.map(port => <option key={port.id} value={port.id}>{port.name || port.id}</option>)}
        </select>
      </div> : <button type="button" disabled={!output.supported || output.busy} onClick={() => void output.connect()}>連接 MIDI Output</button>}
      <span role="status">{output.supported ? output.status : '此環境無法使用 Web MIDI。請在桌面 Chrome 或 Edge 開啟此頁。'}</span>
      {output.selected && <button type="button" onClick={output.stop}>停止 MIDI 音符</button>}
    </>}
  </section>;
}
