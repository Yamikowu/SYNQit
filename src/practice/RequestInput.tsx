import type { OptionsResponse } from '../../contracts';
import type { usePractice } from './usePractice';
export default function RequestInput({flow,options}:{flow:ReturnType<typeof usePractice>;options:OptionsResponse|null}) {
  const busy=flow.generationStatus==='loading';
  return <form className="practice-request" aria-label="自然語言需求" onSubmit={event=>{event.preventDefault();void flow.sendChat();}}>
    <label htmlFor="practice-input-text">你的練習需求</label>
    <textarea id="practice-input-text" value={flow.inputText} maxLength={2000} rows={4}
      placeholder="幫我做四小節、80 BPM 的初學 Funk，練反拍 Hi-Hat，只用大鼓、小鼓和 Hi-Hat。"
      onChange={event=>flow.changeText(event.target.value)} aria-describedby="practice-text-help" />
    <p id="practice-text-help">直接送給模型回覆與生成，文字優先，缺項參考左側預設。支援四小節 4/4 直拍鼓譜；每次送出為獨立需求。</p>
    <button type="submit" className="practice-primary" disabled={busy || !options || !flow.inputText.trim()}>{busy?'正在回覆…':'送出'}</button>
    {busy && <button type="button" className="practice-secondary" onClick={flow.cancel}>取消</button>}
  </form>;
}
