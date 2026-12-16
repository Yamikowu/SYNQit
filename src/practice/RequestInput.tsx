import type { OptionsResponse } from '../../contracts';
import type { usePractice } from './usePractice';
export default function RequestInput({ flow, options, locked }: {
  flow: ReturnType<typeof usePractice>; options: OptionsResponse | null; locked: boolean;
}) {
  const busy = flow.generationStatus === 'loading';
  const canSubmit = !locked && !busy && !!options && !!flow.inputText.trim() && flow.chatTurns.length < 50;
  return <form className="practice-request" aria-label="自然語言需求" onSubmit={event => {
    event.preventDefault();
    if (canSubmit) void flow.sendChat();
  }}>
    <label htmlFor="practice-input-text">你的練習需求</label>
    <textarea id="practice-input-text" value={flow.inputText} maxLength={2000} rows={4} disabled={locked}
      placeholder="幫我做四小節、80 BPM 的初學 Funk，練反拍 Hi-Hat，只用大鼓、小鼓和 Hi-Hat。"
      onChange={event => { if (!locked) flow.changeText(event.target.value); }} aria-describedby="practice-text-help" />
    <p id="practice-text-help">{locked ? '跟打結束後即可修改或送出文字需求。' : '直接送給模型回覆與生成，文字優先，缺項參考左側預設。支援四小節 4/4 直拍鼓譜；可接著說「降到 70 BPM」或「小鼓少一點」，沿用目前對話與譜面。'}</p>
    <p className="practice-context-note">送給模型：最近 {flow.contextInfo.history.length} 組對話{flow.contextInfo.currentPractice ? flow.contextInfo.scoreOmitted ? '＋目前條件（譜面過大，未附原譜）' : '＋目前譜面' : ''}。較早訊息仍保留在本機；單段對話最多 50 組。</p>
    <button type="submit" className="practice-primary" disabled={!canSubmit}>{busy?'正在回覆…':'送出'}</button>
    {busy && <button type="button" className="practice-secondary" onClick={flow.cancel}>取消</button>}
  </form>;
}
