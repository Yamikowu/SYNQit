import type { InstrumentId, PracticePattern } from '../../contracts';
import type { PracticeKeys } from '../phase2/practice-keyboard';
import { keysForDrum, requiredInstruments } from './pads';
import type { TakeSource } from './useFollow';
import type { usePads } from './usePads';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

type Pads = ReturnType<typeof usePads>;

export default function PadSetup({ pads, pattern, locked, source, onSourceChange, keys, sampleKeys, lastHit, onClose, onOpenBindings }: {
  pads: Pads; pattern: PracticePattern; locked: boolean; source: TakeSource; onSourceChange: (value: TakeSource) => void;
  keys: PracticeKeys; sampleKeys: boolean; lastHit: InstrumentId | null; onClose: () => void; onOpenBindings?: () => void;
}) {
  const needed = new Set(requiredInstruments(pattern));
  const own = pads.bindings.filter((item) => item.inputId === pads.inputId);
  const keyboard = source === 'keyboard';
  return <section className="practice-pads" aria-label="練習輸入設定">
    <div className="practice-row-heading"><h3>選擇輸入</h3>
      <button type="button" className="practice-secondary" onClick={onClose}>收起輸入設定</button>
    </div>
    <div className="practice-input-modes practice-input-source" role="group" aria-label="練習輸入來源">
      <button type="button" className="practice-secondary" aria-pressed={keyboard} disabled={locked} onClick={() => onSourceChange('keyboard')}>鍵盤</button>
      <button type="button" className="practice-secondary" aria-pressed={!keyboard} disabled={locked} onClick={() => onSourceChange('midi')}>MIDI Pad</button>
    </div>
    {keyboard && <>
      <p className="practice-field-help">{sampleKeys ? '目前使用範例鍵位。' : '沿用「綁定與聲音」的鍵位。'}</p>
      <ul className="practice-key-list" aria-label="這段節奏的鍵位">
        {Array.from(needed, drum => {
          const labels = keysForDrum(keys, drum);
          return <li key={drum}><strong>{INSTRUMENT_LABELS[drum]}</strong> {labels.length ? labels.join(' / ') : '未設定鍵位'}</li>;
        })}
      </ul>
      {!sampleKeys && onOpenBindings && <button type="button" className="practice-secondary" disabled={locked} onClick={onOpenBindings}>前往綁定與聲音</button>}
    </>}
    {!keyboard && <p className="practice-field-help" role="status">{pads.message}</p>}
    {!keyboard && pads.status !== 'unsupported' && <button type="button" className={pads.inputConnected ? 'practice-secondary' : 'practice-primary'}
      onClick={() => void pads.connect()} disabled={locked || pads.status === 'connecting'}>
      {pads.status === 'ready' || pads.status === 'denied' ? '重新連接 Pad' : '連接 Pad'}</button>}
    {!keyboard && pads.status === 'ready' && <label className="practice-pads-input">選擇你的 Pad
      <select value={pads.inputId} disabled={locked} onChange={(event) => pads.selectInput(event.target.value)}>
        <option value="">請選擇</option>
        {pads.inputs.map((input) => <option key={input.id} value={input.id} disabled={!input.connected}>{input.name}{input.connected ? '' : '（已斷線）'}</option>)}
      </select>
    </label>}
    {!keyboard && pads.inputId && !pads.inputConnected && pads.status === 'ready' && <p className="practice-error-text" role="alert">Pad 已斷線。請重新插上後按「重新連接 Pad」。</p>}
    {!keyboard && pads.inputConnected && <ul className="practice-pad-list" aria-label="鼓件綁定">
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
  </section>;
}
