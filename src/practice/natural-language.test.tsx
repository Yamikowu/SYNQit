// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationResponse, InterpretationRequest, InterpretationResponse, InterpretationSuccess, PracticeRequest } from '../../contracts';
import { createHttpApi, type PracticeApi } from './api';
import { createFixtureApi } from './fixture-api';
import { usePractice, type PlayerFactory } from './usePractice';
import { validateGeneration, validateInterpretation } from './validation';
import Practice from './Practice';
import success from '../../contracts/examples/generation-success.json';
import interpretationExample from '../../contracts/examples/interpretation-request.json';

afterEach(cleanup);
const player: PlayerFactory = () => ({ ready: true, running: false, prepare: vi.fn(async () => {}),
  enable: vi.fn(async () => {}), play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}) });
function ready(request: InterpretationRequest): InterpretationSuccess {
  return { version: 2, ok: true, requestId: 'a'.repeat(32), clientRequestId: request.clientRequestId,
    inputText: request.inputText, defaults: structuredClone(request.defaults), generation: {provider:'test', model:'test', promptVersion:'interpretation-test'},
    interpretation: { status:'ready', resolvedRequest:{...request.defaults, style:'funk'}, defaultedFields:['difficulty','targetBpm','focus','allowedInstruments'] } };
}
function apiSetup() {
  const interpret = vi.fn(async (request: InterpretationRequest): Promise<InterpretationResponse> => ready(request));
  const generate = vi.fn(async (request: PracticeRequest, _signal?: AbortSignal, _source?: string) => validateGeneration({
    ...structuredClone(success), clientRequestId:request.clientRequestId, request, pattern:{...success.pattern,bpm:request.targetBpm},
  }, request));
  const api: PracticeApi = {...createFixtureApi(), interpret, generate};
  return {api,interpret,generate};
}
function deferred<T>() {
  let resolve!: (value:T)=>void;
  let reject!: (error:Error)=>void;
  const promise = new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
async function boot(api: PracticeApi) {
  const hook = renderHook(() => usePractice(api,true,player,true));
  await waitFor(() => expect(hook.result.current.optionsStatus).toBe('ready'));
  act(()=>hook.result.current.changeText('Funk'));
  return hook;
}

describe('natural-language review lifecycle',()=>{
  it('requires interpretation and explicit generation, preserving edited conditions and provenance',async()=>{
    const {api,interpret,generate}=apiSetup();
    const {result}=await boot(api);
    await act(async()=>{await result.current.generate();});
    expect(generate).not.toHaveBeenCalled();
    await act(async()=>{await result.current.interpret();});
    expect(result.current.draft.style).toBe('funk');
    expect(generate).not.toHaveBeenCalled();
    act(()=>result.current.setDraft({...result.current.draft,style:'rock'}));
    await act(async()=>{await result.current.generate();});
    expect(interpret).toHaveBeenCalledOnce();
    expect(generate.mock.calls[0][0].style).toBe('rock');
    expect(generate.mock.calls[0][2]).toBe('a'.repeat(32));
    expect(generate.mock.calls[0][0].clientRequestId).not.toBe(interpret.mock.calls[0][0].clientRequestId);
  });
  it('keeps unresolved issues non-playable and does not generate',async()=>{
    const {api,interpret,generate}=apiSetup();
    interpret.mockImplementation(async request=>({...ready(request),interpretation:{status:'needs_revision',issues:[{kind:'unsupported',message:'不支援鋼琴。'}]}}));
    const {result}=await boot(api);
    await act(async()=>{await result.current.interpret();await result.current.generate();});
    expect(generate).not.toHaveBeenCalled();expect(result.current.result).toBeNull();
  });
  it.each(['edit','cancel','mode','leave'] as const)('ignores late interpretation after %s',async action=>{
    const pending=deferred<InterpretationResponse>();const {api,interpret}=apiSetup();
    interpret.mockReturnValue(pending.promise);
    const {result,rerender}=renderHook(({active})=>usePractice(api,active,player,true),{initialProps:{active:true}});
    await waitFor(()=>expect(result.current.optionsStatus).toBe('ready'));
    act(()=>{result.current.changeText('Funk');});
    act(()=>{void result.current.interpret();void result.current.interpret();});
    expect(interpret).toHaveBeenCalledOnce();
    if(action==='leave') rerender({active:false});
    else act(()=>{if(action==='edit')result.current.changeText('Rock');else if(action==='cancel')result.current.cancel();else result.current.changeMode('options');});
    await act(async()=>{pending.resolve(ready(interpret.mock.calls[0][0]));});
    expect(result.current.interpretation).toBeNull();
    expect(result.current.interpretationError).toBeNull();
  });
  it('ignores a late interpretation error after editing',async()=>{
    const pending=deferred<InterpretationResponse>(); const {api,interpret}=apiSetup();interpret.mockReturnValue(pending.promise);
    const {result}=await boot(api);
    act(()=>{void result.current.interpret();});act(()=>result.current.changeText('new text'));
    await act(async()=>{pending.reject(new Error('old failure'));});
    expect(result.current.interpretationError).toBeNull();
  });
  it('retries generation without paying for interpretation again',async()=>{
    const {api,interpret,generate}=apiSetup();generate.mockRejectedValueOnce(new Error('service failure'));
    const {result}=await boot(api);
    await act(async()=>{await result.current.interpret();});
    await act(async()=>{await result.current.generate();});
    expect(result.current.generationStatus).toBe('error');
    await act(async()=>{await result.current.generate();});
    expect(interpret).toHaveBeenCalledOnce();expect(generate).toHaveBeenCalledTimes(2);
    expect(result.current.generationStatus).toBe('ready');
  });
  it('ignores late generation after the source text changes',async()=>{
    const pending=deferred<GenerationResponse>();const {api,generate}=apiSetup();
    generate.mockReturnValue(pending.promise);
    const {result}=await boot(api);
    await act(async()=>{await result.current.interpret();});
    act(()=>{void result.current.generate();});
    const old=generate.mock.calls[0][0];
    act(()=>result.current.changeText('new source text'));
    await act(async()=>{pending.resolve(validateGeneration({...structuredClone(success),request:old,clientRequestId:old.clientRequestId},old));});
    expect(result.current.result).toBeNull();expect(result.current.interpretation).toBeNull();
  });
  it('marks an old option result as previous after a new text request is typed',async()=>{
    const {api}=apiSetup();render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    fireEvent.click(screen.getByRole('button',{name:'直接選條件'}));
    fireEvent.click(await screen.findByRole('button',{name:/生成練習/}));
    await screen.findByText('你的四小節練習');
    fireEvent.click(screen.getByRole('button',{name:'文字需求'}));
    fireEvent.change(screen.getByLabelText('你的練習需求'),{target:{value:'a new request'}});
    expect(screen.getByText('上次生成結果')).toBeTruthy();
  });
  it('keeps fixture generation usable after switching from an HTTP workspace',async()=>{
    const {api}=apiSetup();const fixture=createFixtureApi();
    const {rerender}=render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    await screen.findByRole('button',{name:'理解需求'});
    rerender(<Practice active settings={{api:fixture,mode:'fixture'}} createPlayer={player}/>);
    fireEvent.click(await screen.findByRole('button',{name:/載入人工範例/}));
    await screen.findByText('你的四小節練習');
  });
  it('shows source labels and manual changes before explicit confirmation',async()=>{
    const {api,generate}=apiSetup();render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
    fireEvent.change(screen.getByLabelText('你的練習需求'),{target:{value:'Funk'}});
    fireEvent.click(await screen.findByRole('button',{name:'理解需求'}));
    await screen.findByRole('region',{name:'系統理解的條件'});
    expect(screen.getAllByText(/使用預設/).length).toBeGreaterThan(0);
    expect(screen.getByText(/來自文字/)).toBeTruthy();expect(generate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('曲風'),{target:{value:'rock'}});
    expect(screen.getByText(/已手動修改/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:/確認條件並生成/}));
    await screen.findByText('你的四小節練習');
    expect(generate.mock.calls[0][0].style).toBe('rock');
    fireEvent.change(screen.getByLabelText('你的練習需求'),{target:{value:'new text'}});
    expect(screen.getByText('上次生成結果')).toBeTruthy();
    expect((screen.getByRole('button',{name:/請先理解需求/}) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('interpretation HTTP boundaries',()=>{
  const request=interpretationExample as InterpretationRequest;
  it('sends a provenance header only for reviewed generations',async()=>{
    const fetcher=vi.fn(async()=>new Response(JSON.stringify({...success,request:request.defaults,clientRequestId:request.clientRequestId}),{status:200}));
    await createHttpApi('',fetcher).generate(request.defaults,undefined,'a'.repeat(32));
    expect((fetcher.mock.calls as unknown as [string, RequestInit][])[0][1].headers).toMatchObject({'X-SYNQit-Interpretation-Id':'a'.repeat(32)});
  });
  it('identifies old backends and rejects mismatched interpretation echoes',async()=>{
    const old=vi.fn(async()=>new Response('{"detail":"Not Found"}',{status:404}));
    await expect(createHttpApi('',old).interpret!(request)).rejects.toThrow('不支援文字需求理解');
    expect(()=>validateInterpretation({...ready(request),inputText:'different'},request)).toThrow('不一致');
    const bad=ready(request);
    if(bad.interpretation.status==='ready')bad.interpretation.resolvedRequest.targetBpm=120;
    expect(()=>validateInterpretation(bad,request)).toThrow('預設來源不一致');
  });
});
