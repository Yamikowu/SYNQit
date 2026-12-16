import { useRef } from 'react';
import type { OptionsResponse } from '../../contracts';
import type { usePractice } from './usePractice';
export default function RequestInput({ flow, options, locked, onEdit, onSend, onNewConversation, referenceBpm }: {
  flow: ReturnType<typeof usePractice>; options: OptionsResponse | null; locked: boolean;
  onEdit: () => void; onSend: () => void;
  onNewConversation: () => void;
  referenceBpm?: number;
}) {
  const busy = flow.generationStatus === 'loading';
  const input = useRef<HTMLTextAreaElement>(null);
  const canSubmit = !locked && !busy && !!options && !!flow.inputText.trim() && flow.chatTurns.length < 50;
  return <form className="practice-request" aria-label="自然語言需求" onSubmit={event => {
    event.preventDefault();
    if (canSubmit) onSend();
  }}>
    <label htmlFor="practice-input-text">你的練習需求</label>
    <textarea ref={input} id="practice-input-text" value={flow.inputText} maxLength={2000} rows={3} disabled={locked}
      placeholder="例如：我想用 80 BPM 練反拍 Hi-Hat。"
      onChange={event => {
        if (locked) return;
        onEdit();
        flow.changeText(event.target.value);
      }} aria-describedby="practice-text-help" />
    <p id="practice-text-help">{flow.chatTurns.length >= 50 ? '這段對話已滿。按「新對話」繼續。'
      : referenceBpm !== undefined ? `以 ${referenceBpm} BPM 的參考譜為基準。送出前可以修改練習需求。`
      : flow.contextInfo.currentPractice ? '也可以接著描述修改，例如「降到 70 BPM」。' : '描述一個練習目標，AI 會試著產生四小節鼓譜。'}</p>
    <div className="practice-action-row">
      <button type="submit" className="practice-primary" disabled={!canSubmit}>{busy ? '正在建立節奏…' : '送出練習需求'}</button>
      <button type="button" className="practice-secondary" disabled={locked || busy} onClick={() => {
        onNewConversation();
        input.current?.focus();
      }}>新對話</button>
      {busy && <button type="button" className="practice-secondary" onClick={flow.cancel}>取消生成</button>}
    </div>
  </form>;
}
