import type { ExperimentalGenerationSuccess } from '../../contracts';
import PatternGrid from './PatternGrid';
import { experimentPreview } from './validation';

export default function ExperimentResult({ result }: { result: ExperimentalGenerationSuccess }) {
  const candidate = experimentPreview(result.candidateJson);
  return <section className="practice-experiment" aria-label="未經 D 驗證的模型輸出">
    <h3>D 未執行 · 僅供實驗觀察</h3>
    <p>這筆輸出沒有判定準確度或符合需求，也不是正式通過。播放停用；基本格式檢查只用於決定能否顯示譜面。</p>
    {candidate ? <>
      <p>模型回傳速度：{candidate.pattern.bpm} BPM；請求速度：{result.request.targetBpm} BPM</p>
      <PatternGrid pattern={candidate.pattern} />
      <p>譜面為格式預覽；重複拍點可能重疊，完整事件以原始 JSON 為準。</p>
      <h4>模型說明（未驗證）</h4><p>{candidate.explanation}</p>
    </> : <p role="status">候選不符合譜面基本格式，無法預覽；原始輸出保留如下，沒有修補。</p>}
    {result.rawModelText !== undefined && <>
      <h4>原始模型文字</h4>
      <pre className="practice-raw-output" tabIndex={0} aria-label="原始模型文字">{result.rawModelText}</pre>
    </>}
    <h4>解析後候選 JSON（未修補）</h4>
    <pre className="practice-raw-output" tabIndex={0} aria-label="原始候選 JSON">{result.candidateJson}</pre>
    <dl className="practice-details">
      <dt>Request ID</dt><dd>{result.requestId}</dd>
      <dt>模型</dt><dd>{result.generation.provider} / {result.generation.model}</dd>
      <dt>Prompt</dt><dd>{result.generation.promptVersion}</dd>
    </dl>
    <p>要對同一筆結果補跑 D、不再呼叫模型，可在專案根目錄執行：</p>
    <code>python -m evaluation.verify_record {result.requestId}</code>
  </section>;
}
