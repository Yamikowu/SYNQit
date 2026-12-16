import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatPracticeSuccess, ApiFailure, ExperimentalGenerationSuccess, GenerationSuccess, InterpretationSuccess, ResponseInspectionSuccess } from '../../contracts';
import type { PracticeApi } from './api';
import { PracticeApiError } from './errors';
import { experimentPreview } from './validation';
import type { usePractice } from './usePractice';

type Envelope = ChatPracticeSuccess | ApiFailure | ExperimentalGenerationSuccess | GenerationSuccess | InterpretationSuccess;
type Flow = ReturnType<typeof usePractice>;
type Stage = 'interpretation' | 'generation';
const failureOf = (error: Error | null) => error instanceof PracticeApiError ? error.failure : null;

function ResponseCard({ title, stage, status, data, error, api, active, fixture, previous = false, lookupId }: {
  title: string; stage?: Stage; lookupId?: string; status: string; data: Envelope | null; error: Error | null;
  api: PracticeApi; active: boolean; fixture: boolean; previous?: boolean;
}) {
  const [inspection, setInspection] = useState<ResponseInspectionSuccess | null>(null);
  const [inspectionState, setInspectionState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [reload, setReload] = useState(0);
  const requestId = data?.requestId ?? lookupId;
  useEffect(() => {
    setInspection(null); setInspectionState('idle');
    if (!active || fixture || !requestId || !api.getResponse) return;
    let stale = false;
    const controller = new AbortController();
    setInspectionState('loading');
    api.getResponse(requestId, controller.signal).then(value => {
      if (stale || controller.signal.aborted) return;
      if (value.requestId !== requestId || (stage !== undefined && value.stage !== stage)) throw new Error('保存回應不一致');
      setInspection(value); setInspectionState('ready');
    }).catch(() => {
      if (!stale && !controller.signal.aborted) setInspectionState('error');
    });
    return () => { stale = true; controller.abort(); };
  }, [active, api, fixture, requestId, stage, reload]);
  const experiment = data?.ok && 'verification' in data && typeof data.verification === 'object' && 'candidateJson' in data ? data : null;
  const rawText = experiment && 'rawModelText' in experiment ? experiment.rawModelText ?? inspection?.rawModelText : inspection?.rawModelText;
  const candidateJson = data?.ok && 'candidateJson' in data ? data.candidateJson : inspection?.candidateJson;
  const generation = data && 'generation' in data ? data.generation : inspection?.generation;
  const providerCode = inspection?.providerErrorCode;
  const providerHint: Record<number, string> = {
    401: '供應商認證失敗，請檢查後端金鑰。',
    402: '供應商點數或預算額度不足。',
    404: '供應商找不到所選模型或端點。',
    429: '供應商目前限流或額度受限；請稍後再試。',
  };
  const sourceStage = stage ?? inspection?.stage;
  const statusText = status === 'loading' || (!data && inspectionState === 'loading') ? '處理中…' : error ? '服務回應失敗' : data || inspection ? previous ? '上次回應' : '已收到回應' : inspectionState === 'error' ? '紀錄讀取失敗' : '尚未送出';
  return <section className="practice-response-card" aria-label={title}>
    <h3>{title} <small>{statusText}</small></h3>
    {data || inspection ? <>
      <details><summary>技術詳情與原始資料</summary>
      <dl className="practice-response-metadata">
        <div><dt>Request ID</dt><dd>{requestId}</dd></div>
        {generation && <><div><dt>模型</dt><dd>{generation.provider} / {generation.model}</dd></div><div><dt>Prompt</dt><dd>{generation.promptVersion}</dd></div></>}
      </dl>
      {providerCode !== undefined && <p className="practice-provider-status">供應商錯誤碼 {providerCode} · {providerHint[providerCode] ?? '供應商暫時無法完成請求。'}</p>}
      {fixture && <p>人工範例的 API 資料，不是真實模型回應。</p>}
      {rawText !== undefined ? <details className="practice-response-raw">
        <summary>原始模型文字（已去敏）</summary>
        <pre className="practice-raw-output" tabIndex={0} aria-label={sourceStage === 'interpretation' ? '理解原始模型文字' : '原始模型文字'}>{rawText || '（模型回傳空白文字）'}</pre>
      </details> : !fixture && <p>{inspectionState === 'loading' ? '正在讀取已保存的模型文字，不會重新呼叫模型。'
        : inspectionState === 'error' ? '暫時無法載入模型原文；下方仍可查看這次 API 回應。'
        : '這筆沒有可顯示的模型原文；供應商錯誤原文只保留在後端。'}</p>}
      {inspectionState === 'error' && <button type="button" className="practice-secondary" onClick={() => setReload(value => value + 1)}>重載保存回應</button>}
      {candidateJson !== undefined && <details>
        <summary>{sourceStage === 'interpretation' ? '模型抽取條件（未合併預設）' : '解析後候選 JSON（未修補）'}</summary>
        <pre className="practice-raw-output" tabIndex={0} aria-label={sourceStage === 'interpretation' ? '模型抽取條件 JSON' : '原始候選 JSON'}>{candidateJson}</pre>
      </details>}
      <details>
        <summary>{data ? `查看完整 API 回應${sourceStage === 'interpretation' ? '（含後端預設合併結果）' : ''}` : '查看保存紀錄回應（非當時生成 API 原件）'}</summary>
        <pre className="practice-raw-output" tabIndex={0} aria-label={`${title} API JSON`}>{JSON.stringify(data ?? inspection, null, 2)}</pre>
      </details>
      </details>
    </> : error ? <p>沒有可解析的 API 回應；錯誤資訊見對應的重試提示。</p> : inspectionState === 'error' ? <p>無法讀取此筆保存紀錄，請檢查 Request ID 或更新後端。</p> : <p>{status === 'loading' || inspectionState === 'loading' ? '等待這次處理完成。' : '送出後會在這裡顯示回應。'}</p>}
  </section>;
}

function SavedResponseLookup({ api, active }: { api: PracticeApi; active: boolean }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [version, setVersion] = useState(0);
  const [invalid, setInvalid] = useState(false);
  return <details className="practice-response-lookup">
    <summary>依 Request ID 查閱保存回應（不重新生成）</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const id = query.trim();
      if (!/^[0-9a-f]{32}$/.test(id)) { setInvalid(true); return; }
      setInvalid(false); setSelected(id); setVersion(value => value + 1);
    }}>
      <label htmlFor="practice-response-id">查閱 Request ID</label>
      <input id="practice-response-id" value={query} onChange={event => setQuery(event.target.value)} maxLength={128} />
      <button className="practice-secondary" type="submit" disabled={!active || !api.getResponse}>讀取保存回應</button>
      {invalid && <p role="status">請填入完整的 32 位 Request ID。</p>}
    </form>
    {selected && <ResponseCard key={`${selected}-${version}`} title="保存回應查閱" lookupId={selected}
      status="ready" data={null} error={null} api={api} active={active} fixture={false} />}
  </details>;
}

export default function ModelResponses({ flow, api, active, fixture, previous, locked, children }: {
  children?: ReactNode; flow: Flow; api: PracticeApi; active: boolean; fixture: boolean; previous: boolean; locked: boolean;
}) {
  const historyRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const node=historyRef.current;if(node)node.scrollTop=node.scrollHeight; },[flow.chatTurns.length]);
  const generationData = flow.chatResult ?? flow.experimentResult ?? flow.result ?? failureOf(flow.generationError);
  const showingGeneration = flow.generationStatus === 'loading' || !!generationData || !!flow.generationError;
  const data = showingGeneration ? generationData : flow.interpretation ?? failureOf(flow.interpretationError);
  const error = showingGeneration ? flow.generationError : flow.interpretationError;
  const explanation = flow.chatResult?.reply ?? flow.result?.explanation ?? (flow.experimentResult ? experimentPreview(flow.experimentResult.candidateJson)?.explanation : undefined);
  return <section className="practice-responses" aria-label="LLM 對話">
    <div className="practice-chat-heading"><h2>LLM 對話</h2>{!fixture && <button type="button" className="practice-secondary" onClick={flow.newConversation} disabled={locked}>新對話</button>}</div>
    {!fixture && <p>對話保留在此瀏覽器本機；重新整理可恢復。新對話會清除目前訊息與上下文。</p>}
    {flow.storageWarning && <p role="status">{flow.storageWarning}</p>}
    <div ref={historyRef} className="practice-chat-history" aria-label="對話紀錄">
      {flow.chatTurns.map((turn,index)=><section key={`${turn.response.requestId}-${index}`} aria-label={`第 ${index+1} 組對話`}>
        <div className="practice-chat-user"><strong>你</strong><p>{turn.response.inputText}</p></div>
        <div className="practice-chat-assistant"><strong>LLM</strong><p>{turn.response.reply}</p>
          {turn.response.candidateJson !== undefined && <>
            <small>{turn.response.verification==='passed'?'D 通過':turn.response.verification==='rejected'?'D 未通過':'D 未執行'}</small>
            <button type="button" className="practice-secondary" onClick={()=>flow.selectChatTurn(index)} disabled={locked} aria-pressed={flow.chatResult?.requestId===turn.response.requestId}>查看第 {index+1} 段律動</button>
          </>}
        </div>
      </section>)}
    </div>
    <div aria-live="polite">
      {error ? <p>本次請求未完成，可在此重試；已完成的對話仍保留。</p> : flow.generationStatus==='loading' || flow.interpretationStatus==='loading' ? <p>LLM 正在回應…</p>
        : !flow.chatTurns.length && explanation ? <div className="practice-chat-assistant"><strong>LLM</strong><p>{explanation}</p></div>
        : !flow.chatTurns.length && <p>輸入需求後，回應會顯示在這裡；鼓譜會放在下方律動區。</p>}
    </div>
    <div className="practice-chat-composer">{children}</div>
    <ResponseCard title="回應詳情" stage={showingGeneration ? 'generation' : 'interpretation'}
      status={showingGeneration ? flow.generationStatus : flow.interpretationStatus} data={data}
      error={error} api={api} active={active} fixture={fixture} previous={previous} />
    {!fixture && <SavedResponseLookup api={api} active={active} />}
  </section>;
}
