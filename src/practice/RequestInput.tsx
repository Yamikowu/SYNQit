import type { ConditionField, OptionsResponse } from '../../contracts';
import type { usePractice } from './usePractice';

type Flow = ReturnType<typeof usePractice>;
const fields: [ConditionField, string][] = [['style', '曲風'], ['difficulty', '程度'], ['targetBpm', 'BPM'], ['focus', '重點'], ['allowedInstruments', '鼓聲']];
const normalize = (value: unknown) => JSON.stringify(Array.isArray(value) ? [...value].sort() : value);

export default function RequestInput({ flow, options }: { flow: Flow; options: OptionsResponse | null }) {
  const ready = flow.interpretation?.interpretation;
  const busy = flow.interpretationStatus === 'loading' || flow.generationStatus === 'loading';
  const current = { ...flow.draft, targetBpm: Number(flow.draft.targetBpm) };
  function valueLabel(field: ConditionField): string {
    if (field === 'style') return options?.styles.find(item => item.id === current.style)?.label ?? current.style;
    if (field === 'difficulty') return options?.difficulties.find(item => item.id === current.difficulty)?.label ?? current.difficulty;
    if (field === 'focus') return options?.focuses.find(item => item.id === current.focus)?.label ?? current.focus;
    if (field === 'targetBpm') return String(current.targetBpm);
    return current.allowedInstruments.map(id => ({ kick: '大鼓', snare: '小鼓', hihat: 'Hi-Hat' })[id]).join('、');
  }
  return <section className="practice-request" aria-label="自然語言需求">
    <h2>用一句話開始</h2>
    <p>支援四小節、4/4、直拍量化鼓組練習；不支援完整歌曲、旋律、其他樂器或 swing。</p>
    <label htmlFor="practice-input-text">你的練習需求</label>
    <textarea id="practice-input-text" value={flow.inputText} maxLength={2000} rows={5}
      placeholder="幫我做四小節、80 BPM 的初學 Funk，練反拍 Hi-Hat，只用大鼓、小鼓和 Hi-Hat。"
      onChange={event => flow.changeText(event.target.value)} aria-describedby="practice-text-help" />
    <p id="practice-text-help">文字明確要求優先；缺少的條件使用下方預設，理解後請逐項確認。</p>
    <button type="button" className="practice-primary" onClick={() => void flow.interpret()}
      disabled={busy || !options || !flow.inputText.trim()}>{flow.interpretationStatus === 'loading' ? '正在理解…' : '理解需求'}</button>
    {flow.interpretationStatus === 'loading' && <button type="button" className="practice-secondary" onClick={flow.cancel}>取消理解</button>}
    {ready?.status === 'ready' && <section className="practice-review" aria-label="系統理解的條件">
      <h3>請確認系統理解</h3><p>以下是模型解讀與缺項預設，並非需求理解已獲獨立驗證。可在下方修正後生成。</p>
      <dl>{fields.map(([field, label]) => {
        const changed = normalize(current[field]) !== normalize(ready.resolvedRequest[field]);
        const source = changed ? '已手動修改' : ready.defaultedFields.includes(field) ? '使用預設' : '來自文字';
        return <div key={field}><dt>{label}</dt><dd>{valueLabel(field)} <small>（{source}）</small></dd></div>;
      })}</dl>
    </section>}
    {ready?.status === 'needs_revision' && <section className="practice-error" role="alert">
      <h3>需求需要修正</h3><ul>{ready.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>
      <p>請修改文字或下方預設條件，再按「理解需求」。目前不會生成鼓譜。</p>
    </section>}
  </section>;
}
