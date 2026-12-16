import type { OptionsResponse } from '../../contracts';
import type { usePractice } from './usePractice';
export default function RequestInput({ flow, options, locked, onEdit, onSend }: {
  flow: ReturnType<typeof usePractice>; options: OptionsResponse | null; locked: boolean;
  onEdit: () => void; onSend: () => void;
}) {
  const busy = flow.generationStatus === 'loading';
  const canSubmit = !locked && !busy && !!options && !!flow.inputText.trim() && flow.chatTurns.length < 50;
  return <form className="practice-request" aria-label="自然語言需求" onSubmit={event => {
    event.preventDefault();
    if (canSubmit) onSend();
  }}>
    <label htmlFor="practice-input-text">你的練習需求</label>
    <textarea id="practice-input-text" value={flow.inputText} maxLength={2000} rows={3} disabled={locked}
      placeholder="例如：我想用 80 BPM 練反拍 Hi-Hat。"
      onChange={event => {
        if (locked) return;
        onEdit();
        flow.changeText(event.target.value);
      }} aria-describedby="practice-text-help" />
    <p id="practice-text-help">{flow.chatTurns.length >= 50 ? '這段對話已滿。請在「AI 對話與技術詳情」開始新對話。'
      : flow.contextInfo.currentPractice ? '也可以接著描述修改，例如「降到 70 BPM」。' : '描述一個練習目標，AI 會試著產生四小節鼓譜。'}</p>
    <div className="practice-action-row">
      <button type="submit" className="practice-primary" disabled={!canSubmit}>{busy ? '正在建立節奏…' : '送出練習需求'}</button>
      {busy && <button type="button" className="practice-secondary" onClick={flow.cancel}>取消生成</button>}
    </div>
  </form>;
}
