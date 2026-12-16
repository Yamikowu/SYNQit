// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationResponse, PracticeRequest, ResponseInspectionSuccess } from '../../contracts';
import type { PracticeApi } from './api';
import { createHttpApi } from './api';
import Practice from './Practice';
import { openAiOptions, openAiSource, openModelDetails } from './workspace-test-helpers';
import { createFixtureApi } from './fixture-api';
import type { PlayerFactory } from './usePractice';
import { validateGeneration } from './validation';
import success from '../../contracts/examples/generation-success.json';

const id='a'.repeat(32);
afterEach(cleanup);
function setup() {
  const player:PlayerFactory=()=>({ready:true,running:false,prepare:vi.fn(async()=>{}),enable:vi.fn(async()=>{}),play:vi.fn(),stop:vi.fn(),close:vi.fn(async()=>{})});
  const generate=vi.fn(async(request:PracticeRequest):Promise<GenerationResponse>=>validateGeneration({...structuredClone(success),requestId:id,request,clientRequestId:request.clientRequestId},request));
  const getResponse=vi.fn(async(requestId:string):Promise<ResponseInspectionSuccess>=>({version:2,ok:true,requestId,stage:'generation',rawModelText:'<script>model text, not executable</script>',candidateJson:'{"original":"candidate"}'}));
  const api:PracticeApi={...createFixtureApi(),generate,getResponse};
  return {api,player,generate,getResponse};
}
async function generateFromOptions(api:PracticeApi,player:PlayerFactory) {
  const view=render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
  await openAiOptions();
  fireEvent.click(await screen.findByRole('button',{name:/生成練習/}));
  await screen.findByRole('heading',{name:'跟著打'});
  await openModelDetails();
  return view;
}
function deferred<T>() {
  let resolve!:(value:T)=>void;
  const promise=new Promise<T>(yes=>{resolve=yes;});return {promise,resolve};
}

describe('visible model and API responses',()=>{
  it('shows only source choices initially and keeps technical details out of the composer', async()=>{
    const {api,player,getResponse}=setup();render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    expect(screen.getByRole('button',{name:/匯入 MIDI/})).toBeTruthy();
    expect(screen.queryByRole('form',{name:'自然語言需求'})).toBeNull();
    expect(screen.queryByRole('region',{name:'跟著打'})).toBeNull();
    openAiSource();
    const composer=screen.getByRole('form',{name:'自然語言需求'});
    expect(within(composer).getByLabelText('你的練習需求')).toBeTruthy();
    expect(within(composer).getByRole('button',{name:'送出練習需求'})).toBeTruthy();
    expect(screen.queryByRole('region',{name:'LLM 對話'})).toBeNull();
    expect(getResponse).not.toHaveBeenCalled();
  });
  it('shows raw text and full API response in verified mode without another generation',async()=>{
    const {api,player,generate,getResponse}=setup();await generateFromOptions(api,player);
    await screen.findByLabelText('原始模型文字');
    expect(screen.getByRole('region',{name:'LLM 對話'})).toBeTruthy();
    expect(screen.queryByRole('region',{name:'需求理解回應'})).toBeNull();
    expect(screen.queryByRole('region',{name:'鼓譜生成回應'})).toBeNull();
    const card=screen.getByRole('region',{name:'回應詳情'});
    expect(within(card).getByLabelText('原始模型文字').textContent).toContain('<script>');
    expect(document.querySelector('script')).toBeNull();
    expect(JSON.parse(within(card).getByLabelText('回應詳情 API JSON').textContent!).validation).toEqual({passed:true,errors:[]});
    expect(getResponse).toHaveBeenCalledOnce();expect(generate).toHaveBeenCalledOnce();
  });
  it('retries only saved response loading and retains the accepted result',async()=>{
    const {api,player,generate,getResponse}=setup();getResponse.mockRejectedValueOnce(new Error('read unavailable'));
    await generateFromOptions(api,player);
    fireEvent.click(await screen.findByRole('button',{name:'重載保存回應'}));
    await screen.findByLabelText('原始模型文字');
    expect(getResponse).toHaveBeenCalledTimes(2);expect(generate).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('table')).toHaveLength(4);
  });
  it('rejects a saved reply from the wrong stage without changing generation success',async()=>{
    const {api,player,getResponse}=setup();getResponse.mockImplementation(async requestId=>({version:2,ok:true,requestId,stage:'interpretation',rawModelText:'WRONG_STAGE'}));
    await generateFromOptions(api,player);
    await screen.findByRole('button',{name:'重載保存回應'});
    expect(screen.queryByText('WRONG_STAGE')).toBeNull();expect(screen.getAllByRole('table')).toHaveLength(4);
  });
  it('ignores late raw text from an older generation',async()=>{
    const {api,player,generate,getResponse}=setup();const pending=deferred<ResponseInspectionSuccess>();
    const nextId='b'.repeat(32);
    getResponse.mockReturnValueOnce(pending.promise);
    generate.mockImplementationOnce(async request=>validateGeneration({...structuredClone(success),requestId:id,request,clientRequestId:request.clientRequestId},request));
    generate.mockImplementation(async request=>validateGeneration({...structuredClone(success),requestId:nextId,request,clientRequestId:request.clientRequestId},request));
    await generateFromOptions(api,player);
    await waitFor(()=>expect(getResponse).toHaveBeenCalledOnce());
    await openAiOptions();
    fireEvent.click(screen.getByRole('button',{name:/生成練習/}));
    await waitFor(()=>expect(getResponse).toHaveBeenCalledTimes(2));
    await screen.findByLabelText('原始模型文字');
    await act(async()=>{pending.resolve({version:2,ok:true,requestId:id,stage:'generation',rawModelText:'OLD_RAW_TEXT'});});
    expect(screen.getByLabelText('原始模型文字').textContent).not.toContain('OLD_RAW_TEXT');
  });
  it('cancels a pending inspection when the workspace becomes inactive',async()=>{
    const {api,player,getResponse}=setup();const pending=deferred<ResponseInspectionSuccess>();
    let signal:AbortSignal|undefined;
    api.getResponse=vi.fn((_id,received)=>{signal=received;return pending.promise;});
    const {rerender}=await generateFromOptions(api,player);
    await waitFor(()=>expect(signal).toBeDefined());
    rerender(<Practice active={false} settings={{api,mode:'http'}} createPlayer={player}/>);
    expect(signal?.aborted).toBe(true);
    await act(async()=>{pending.resolve({version:2,ok:true,requestId:id,stage:'generation',rawModelText:'LATE_AFTER_LEAVE'});});
    expect(screen.queryByText('LATE_AFTER_LEAVE')).toBeNull();expect(getResponse).not.toHaveBeenCalled();
  });
  it('looks up an existing response without generating or enabling playback',async()=>{
    const {api,player,generate,getResponse}=setup();
    getResponse.mockImplementation(async requestId=>({version:2,ok:true,requestId,stage:'generation',rawModelText:'ARCHIVED_MODEL_TEXT',providerErrorCode:429}));
    render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    openAiSource();
    await openModelDetails();
    fireEvent.click(screen.getByText(/依 Request ID 查閱保存回應/));
    fireEvent.change(screen.getByLabelText('查閱 Request ID'),{target:{value:id}});
    fireEvent.click(screen.getByRole('button',{name:'讀取保存回應'}));
    await screen.findByText('ARCHIVED_MODEL_TEXT');
    const card=screen.getByRole('region',{name:'保存回應查閱'});
    expect(within(card).getByText(/供應商錯誤碼 429/)).toBeTruthy();
    expect(within(card).getByText('查看保存紀錄回應（非當時生成 API 原件）')).toBeTruthy();
    expect(generate).not.toHaveBeenCalled();expect(getResponse).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button',{name:'聽示範'})).toBeNull();
  });
  it('blocks malformed saved IDs before a read request',async()=>{
    const {api,player,getResponse}=setup();render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    openAiSource();
    await openModelDetails();
    fireEvent.click(screen.getByText(/依 Request ID 查閱保存回應/));
    fireEvent.change(screen.getByLabelText('查閱 Request ID'),{target:{value:'../anything'}});
    fireEvent.click(screen.getByRole('button',{name:'讀取保存回應'}));
    expect(screen.getByText('請填入完整的 32 位 Request ID。')).toBeTruthy();
    expect(getResponse).not.toHaveBeenCalled();
  });
  it('marks artificial API responses without inventing model raw text',async()=>{
    const {player}=setup();render(<Practice active settings={{api:createFixtureApi(),mode:'fixture'}} createPlayer={player}/>);
    fireEvent.click(await screen.findByRole('button',{name:/載入人工範例/}));
    await screen.findByRole('heading',{name:'跟著打'});
    await openModelDetails(true);
    expect(screen.getByText('人工範例的 API 資料，不是真實模型回應。')).toBeTruthy();
    expect(screen.queryByLabelText('原始模型文字')).toBeNull();
  });
});

describe('saved response HTTP adapter',()=>{
  it('uses a read-only GET with cancellation and validates the record ID',async()=>{
    const body:ResponseInspectionSuccess={version:2,ok:true,requestId:id,stage:'generation',rawModelText:'model'};
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body),{status:200}));
    const controller=new AbortController();
    expect(await createHttpApi('',fetcher).getResponse!(id,controller.signal)).toEqual(body);
    expect(fetcher.mock.calls[0][0]).toBe('/api/practice-responses/'+id);
    expect(fetcher.mock.calls[0][1]?.signal).toBe(controller.signal);
    expect(fetcher.mock.calls[0][1]?.method).toBeUndefined();
    await expect(createHttpApi('',fetcher).getResponse!('../anything')).rejects.toThrow('ID');
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('rejects another record and identifies an older backend',async()=>{
    const body={version:2,ok:true,requestId:'b'.repeat(32),stage:'generation'};
    await expect(createHttpApi('',vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body),{status:200}))).getResponse!(id)).rejects.toThrow('不一致');
    await expect(createHttpApi('',vi.fn<typeof fetch>().mockResolvedValue(new Response('{"detail":"Not Found"}',{status:404}))).getResponse!(id)).rejects.toThrow('不支援');
  });
});
