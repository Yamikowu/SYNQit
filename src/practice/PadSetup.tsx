import type { InstrumentId, PracticePattern } from '../../contracts';
import { KEYBOARD_LABELS, requiredInstruments } from './pads';
import type { usePads } from './usePads';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

type Pads = ReturnType<typeof usePads>;

export default function PadSetup({ pads, pattern, locked, keyboard, onKeyboardChange, fixture, lastHit }: {
  pads: Pads; pattern: PracticePattern | null; locked: boolean; keyboard: boolean;
  onKeyboardChange: (value: boolean) => void; fixture: boolean; lastHit: InstrumentId | null;
}) {
  const needed = new Set(pattern ? requiredInstruments(pattern) : []);
  const own = pads.bindings.filter((item) => item.inputId === pads.inputId);
  return <section className="practice-pads" aria-label="Pad 設定">
    <div className="practice-section-label">PADS / 輸入</div>
    <h2>連接你的 Pad</h2>
    <p className="practice-field-help" role="status" aria-live="polite">{pads.message}</p>
    {pads.status !== 'unsupported' && <button type="button" className="practice-secondary practice-block"
      onClick={() => void pads.connect()} disabled={locked || pads.status === 'connecting'}>
      {pads.status === 'ready' || pads.status === 'denied' ? '重新連接 MIDI' : '連接 MIDI'}</button>}
    {pads.status === 'ready' && <label className="practice-pads-input">輸入裝置
      <select value={pads.inputId} disabled={locked} onChange={(event) => pads.selectInput(event.target.value)}>
        <option value="">請選擇</option>
        {pads.inputs.map((input) => <option key={input.id} value={input.id} disabled={!input.connected}>{input.name}{input.connected ? '' : '（已斷線）'}</option>)}
      </select>
    </label>}
    {pads.inputId && !pads.inputConnected && pads.status === 'ready' && <p className="practice-error-text" role="alert">所選裝置已斷線，請重新插上後按「重新連接 MIDI」。</p>}
    {pads.inputConnected && <ul className="practice-pad-list" aria-label="鼓件綁定">
      {INSTRUMENTS.map((instrument) => {
        const bound = own.filter((item) => item.instrumentId === instrument);
        const learning = pads.learning === instrument;
        return <li key={instrument} className={`instrument-${instrument} ${lastHit === instrument ? 'is-hit' : ''}`}>
          <div className="practice-pad-name"><span className="practice-dot" aria-hidden="true" />{INSTRUMENT_LABELS[instrument]}
            {needed.has(instrument) && !bound.length && <small className="practice-pad-missing">此譜需要</small>}</div>
          <div className="practice-pad-binding">{bound.length ? bound.map((item) => `Ch ${item.channel} · Note ${item.note}`).join('、') : '未綁定'}</div>
          <div className="practice-pad-actions">
            {learning ? <button type="button" className="practice-secondary" onClick={pads.cancelLearn}>取消</button>
              : <button type="button" className="practice-secondary" disabled={locked} onClick={() => pads.startLearn(instrument)}
                aria-label={`綁定 ${INSTRUMENT_LABELS[instrument]}`}>{bound.length ? '加綁' : '綁定'}</button>}
            {bound.length > 0 && !learning && <button type="button" className="practice-secondary" disabled={locked}
              onClick={() => pads.clearInstrument(instrument)} aria-label={`清除 ${INSTRUMENT_LABELS[instrument]} 綁定`}>清除</button>}
          </div>
          {learning && <p className="practice-pad-learning" role="status">敲擊要當作 {INSTRUMENT_LABELS[instrument]} 的 Pad…</p>}
        </li>;
      })}
    </ul>}
    {fixture && <label className="practice-keyboard-toggle">
      <input type="checkbox" checked={keyboard} disabled={locked} onChange={(event) => onKeyboardChange(event.target.checked)} />
      <span>開發測試：用鍵盤模擬 Pad<small>{INSTRUMENTS.map((id) => `${KEYBOARD_LABELS[id]} = ${INSTRUMENT_LABELS[id]}`).join('　')}。非實機紀錄，僅人工範例模式可用。</small></span>
    </label>}
  </section>;
}
