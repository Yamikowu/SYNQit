import type { ExperimentalGenerationSuccess } from '../../contracts';
import PatternGrid from './PatternGrid';
import { experimentPreview } from './validation';

export default function ExperimentResult({ result }: { result: ExperimentalGenerationSuccess }) {
  const candidate = experimentPreview(result.candidateJson);
  return <section className="practice-experiment" aria-label="未經 D 驗證的模型輸出">
    <h4>未驗證模型輸出</h4>
    <p>這份候選只供預覽。開啟 D 確定性檢查，再建立一段可跟打的節奏。</p>
    {candidate ? <>
      <p>模型回傳速度：{candidate.pattern.bpm} BPM；請求速度：{result.request.targetBpm} BPM</p>
      <PatternGrid pattern={candidate.pattern} />
      <p>{candidate.explanation}</p>
    </> : <p role="status">候選不符合譜面基本格式，無法預覽。可在「AI 對話與技術詳情」查看原始輸出。</p>}
    <details className="practice-details"><summary>實驗紀錄</summary><dl>
      <dt>Request ID</dt><dd>{result.requestId}</dd>
      <dt>模型</dt><dd>{result.generation.provider} / {result.generation.model}</dd>
      <dt>Prompt</dt><dd>{result.generation.promptVersion}</dd>
    </dl>
    <p>重跑同一筆結果的規則檢查</p>
    <code>python -m evaluation.verify_record {result.requestId}</code></details>
  </section>;
}
