// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExperimentalGenerationSuccess, ExperimentalGenerationResponse, PracticeRequest } from '../../contracts';
import { createHttpApi, type PracticeApi } from './api';
import { createFixtureApi } from './fixture-api';
import { usePractice, type PlayerFactory } from './usePractice';
import Practice from './Practice';
import { experimentPreview, validateExperiment, validateGeneration } from './validation';
import success from '../../contracts/examples/generation-success.json';
import candidate from '../../contracts/examples/planner-candidate.json';

afterEach(cleanup);
function unverified(request: PracticeRequest, output: unknown = candidate): ExperimentalGenerationSuccess {
  return {version:2,ok:true,requestId:'b'.repeat(32),clientRequestId:request.clientRequestId,request,
    generation:{provider:'test',model:'explicit-test-candidate',promptVersion:'test'},candidateJson:JSON.stringify(output),verification:{status:'skipped'}};
}
function setup() {
  const audio = {ready:true,running:false,prepare:vi.fn(async()=>{}),enable:vi.fn(async()=>{audio.running=true;}),
    play:vi.fn(),stop:vi.fn(),close:vi.fn(async()=>{})};
  const player: PlayerFactory=()=>audio;
  const generate=vi.fn(async(request:PracticeRequest)=>validateGeneration({...structuredClone(success),request,clientRequestId:request.clientRequestId},request));
  const generateExperiment=vi.fn(async(request:PracticeRequest,_signal?:AbortSignal,_source?:string):Promise<ExperimentalGenerationResponse>=>unverified(request));
  const api:PracticeApi={...createFixtureApi(),generate,generateExperiment};
  return {audio,player,generate,generateExperiment,api};
}
function deferred<T>() {
  let resolve!:(value:T)=>void;let reject!:(error:Error)=>void;
  const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};
}

describe('D verification switch',()=>{
  it('defaults to D and restores the original flow after switching back on',async()=>{
    const {api,player,generate,generateExperiment}=setup();
    const {result}=renderHook(()=>usePractice(api,true,player));
    await waitFor(()=>expect(result.current.optionsStatus).toBe('ready'));
    expect(result.current.verificationEnabled).toBe(true);
    await act(async()=>{await result.current.generate();});
    expect(generate).toHaveBeenCalledOnce();expect(generateExperiment).not.toHaveBeenCalled();
    act(()=>result.current.changeVerification(false));
    expect(result.current.result).toBeNull();
    await act(async()=>{await result.current.generate();});
    expect(generateExperiment).toHaveBeenCalledOnce();expect(result.current.experimentResult?.verification.status).toBe('skipped');
    act(()=>result.current.changeVerification(true));
    expect(result.current.experimentResult).toBeNull();
    await act(async()=>{await result.current.generate();});
    expect(generate).toHaveBeenCalledTimes(2);expect(result.current.result).not.toBeNull();
  });
  it('shows a shape-valid but semantically wrong candidate without enabling playback',async()=>{
    const {api,player,audio,generateExperiment}=setup();
    const wrong={...candidate,pattern:{...candidate.pattern,bpm:81}};
    generateExperiment.mockImplementation(async request=>unverified(request,wrong));
    render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    fireEvent.click(screen.getByRole('button',{name:'直接選條件'}));
    fireEvent.click(screen.getByRole('checkbox',{name:'D 確定性檢查'}));
    fireEvent.click(await screen.findByRole('button',{name:/生成練習/}));
    await screen.findByText('未驗證模型輸出');
    expect(screen.getByText(/模型回傳速度：81 BPM/)).toBeTruthy();
    expect(screen.getAllByRole('table')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button',{name:'啟用聲音'}));
    await waitFor(()=>expect(audio.enable).toHaveBeenCalled());
    expect((screen.getByRole('button',{name:'播放'}) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button',{name:'從頭重播'}) as HTMLButtonElement).disabled).toBe(true);
    expect(audio.play).not.toHaveBeenCalled();
    expect(screen.queryByText('你的四小節練習')).toBeNull();
  });
  it('preserves malformed output as escaped text instead of repairing or rendering it',async()=>{
    const {api,player,generateExperiment}=setup();
    generateExperiment.mockImplementation(async request=>({...unverified(request,{'model-output':'<script>not executable</script>'}),rawModelText:'<script>raw text, not executable</script>'}));
    render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    fireEvent.click(screen.getByRole('button',{name:'直接選條件'}));
    fireEvent.click(screen.getByRole('checkbox',{name:'D 確定性檢查'}));
    fireEvent.click(await screen.findByRole('button',{name:/生成練習/}));
    await screen.findByText(/候選不符合譜面基本格式/);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByLabelText('原始候選 JSON').textContent).toContain('<script>not executable</script>');
    expect(screen.getByLabelText('原始模型文字').textContent).toBe('<script>raw text, not executable</script>');
    expect(document.querySelector('script')).toBeNull();
  });
  it.each(['success','error'] as const)('ignores late experiment %s when D is switched back on',async outcome=>{
    const {api,player,generateExperiment}=setup();const pending=deferred<ExperimentalGenerationResponse>();
    generateExperiment.mockReturnValue(pending.promise);
    const {result}=renderHook(()=>usePractice(api,true,player));
    await waitFor(()=>expect(result.current.optionsStatus).toBe('ready'));
    act(()=>result.current.changeVerification(false));act(()=>{void result.current.generate();});
    const [request,signal]=generateExperiment.mock.calls[0];
    act(()=>result.current.changeVerification(true));expect(signal?.aborted).toBe(true);
    await act(async()=>{if(outcome==='success')pending.resolve(unverified(request));else pending.reject(new Error('old failure'));});
    expect(result.current.experimentResult).toBeNull();expect(result.current.result).toBeNull();expect(result.current.generationError).toBeNull();
  });
  it('rejects experimental output as an ordinary verified generation response',()=>{
    const request=success.request as PracticeRequest;const body=unverified(request);
    expect(()=>validateGeneration(body,request)).toThrow('Contract');
    expect(validateExperiment(body,request)).toEqual(body);
    expect(experimentPreview('NaN')).toBeNull();expect(experimentPreview('{"bad":true}')).toBeNull();
  });
  it('uses the distinct endpoint and preserves provenance / cancellation headers',async()=>{
    const request=success.request as PracticeRequest;const body=unverified(request);
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body),{status:200}));
    const signal=new AbortController().signal;
    expect(await createHttpApi('',fetcher).generateExperiment!(request,signal,'a'.repeat(32))).toEqual(body);
    expect(fetcher.mock.calls[0][0]).toBe('/api/generate-practice-experiment');
    expect(fetcher.mock.calls[0][1]?.signal).toBe(signal);
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({'X-SYNQit-Interpretation-Id':'a'.repeat(32)});
  });
  it('keeps the fixture mode separate without a fake D switch',async()=>{
    const {player}=setup();render(<Practice active settings={{api:createFixtureApi(),mode:'fixture'}} createPlayer={player}/>);
    await screen.findByRole('button',{name:/載入人工範例/});
    expect(screen.queryByRole('checkbox',{name:'D 確定性檢查'})).toBeNull();
  });
});
