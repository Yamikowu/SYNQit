// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,renderHook,screen,waitFor,within} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import type {ChatPracticeRequest,ChatPracticeResponse,ChatPracticeSuccess} from '../../contracts';
import {createHttpApi,type PracticeApi} from './api';
import {createFixtureApi} from './fixture-api';
import {usePractice,type PlayerFactory} from './usePractice';
import Practice from './Practice';
import { openAiSource } from './workspace-test-helpers';
import candidate from '../../contracts/examples/planner-candidate.json';
afterEach(()=>{cleanup();localStorage.removeItem('synqit.practice.conversation.v1');});
const player:PlayerFactory=()=>({ready:true,running:false,prepare:vi.fn(async()=>{}),enable:vi.fn(async()=>{}),play:vi.fn(),stop:vi.fn(),close:vi.fn(async()=>{})});
function response(request:ChatPracticeRequest):ChatPracticeSuccess {
 return {version:2,ok:true,requestId:'d'.repeat(32),clientRequestId:request.clientRequestId,inputText:request.inputText,
 reply:'這是我編排的律動',generation:{provider:'test',model:'test',promptVersion:'chat-test'},request:request.defaults,
 candidateJson:JSON.stringify(candidate),verification:request.verify?'passed':'skipped',...(request.verify?{validation:{passed:true,errors:[]}}:{})};
}
function setup(){
 const chat=vi.fn(async(request:ChatPracticeRequest):Promise<ChatPracticeResponse>=>response(request));
 const interpret=vi.fn();const generate=vi.fn();
 const api:PracticeApi={...createFixtureApi(),chat,interpret,generate};return{api,chat,interpret,generate};
}
async function boot(api:PracticeApi){const hook=renderHook(()=>usePractice(api,true,player,true));await waitFor(()=>expect(hook.result.current.optionsStatus).toBe('ready'));act(()=>hook.result.current.changeText('Funk'));return hook;}
it('sends the request directly and restores the verified groove without asking AI again',async()=>{
 const {api,chat,interpret,generate}=setup();const {unmount}=render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
 openAiSource();
 fireEvent.change(screen.getByLabelText('你的練習需求'),{target:{value:'Funk'}});
 await waitFor(()=>expect((screen.getByRole('button',{name:'送出練習需求'}) as HTMLButtonElement).disabled).toBe(false));
 fireEvent.click(screen.getByRole('button',{name:'送出練習需求'}));await screen.findByRole('heading',{name:'跟著打'});
 expect(chat).toHaveBeenCalledOnce();expect(chat.mock.calls[0][0].inputText).toBe('Funk');expect(interpret).not.toHaveBeenCalled();expect(generate).not.toHaveBeenCalled();
 expect(within(screen.getByRole('region',{name:'跟著打'})).getAllByRole('table')).toHaveLength(4);
 unmount();
 render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
 await screen.findByRole('heading',{name:'跟著打'});
 expect(screen.queryByRole('form',{name:'自然語言需求'})).toBeNull();
 expect(screen.getByRole('button',{name:'更換節奏'})).toBeTruthy();
 expect(chat).toHaveBeenCalledOnce();
});
it('clears the playable groove and starts the next conversation without a reference', async () => {
 const {api,chat}=setup();
 render(<Practice active settings={{api,mode:'http'}} createPlayer={player}/>);
 openAiSource();
 const form=screen.getByRole('form',{name:'自然語言需求'});
 const input=within(form).getByRole<HTMLTextAreaElement>('textbox');
 const submit=within(form).getByRole<HTMLButtonElement>('button',{name:'送出練習需求'});
 fireEvent.change(input,{target:{value:'做個 Rock'}});
 await waitFor(()=>expect(submit.disabled).toBe(false));
 fireEvent.click(submit);
 await screen.findByRole('heading',{name:'跟著打'});
 fireEvent.change(input,{target:{value:'未送出的草稿'}});
 fireEvent.click(within(form).getByRole('button',{name:'新對話'}));
 expect(input.value).toBe('');
 expect(document.activeElement).toBe(input);
 expect(screen.queryByRole('heading',{name:'跟著打'})).toBeNull();
 fireEvent.change(input,{target:{value:'新的 Funk 練習'}});
 fireEvent.click(submit);
 await waitFor(()=>expect(chat).toHaveBeenCalledTimes(2));
 expect(chat.mock.calls[1][0].history).toEqual([]);
 expect(chat.mock.calls[1][0].currentPractice).toBeUndefined();
 expect(chat.mock.calls[1][0].previousPattern).toBeUndefined();
 expect(chat.mock.calls[1][0].referencePattern).toBeUndefined();
 await screen.findByRole('heading',{name:'跟著打'});
});
it('D off keeps invalid candidates for observation without enabling playback',async()=>{
 const {api,chat}=setup();chat.mockImplementation(async r=>({...response(r),candidateJson:'{"invalid":true}',verification:'skipped',validation:undefined}));
 const {result}=await boot(api);act(()=>result.current.changeVerification(false));await act(async()=>{await result.current.sendChat();});
 expect(chat.mock.calls[0][0].verify).toBe(false);expect(result.current.chatResult?.reply).toBe('這是我編排的律動');expect(result.current.result).toBeNull();
});
it('model clarification remains a conversational reply, not a needs_revision gate',async()=>{
 const {api,chat}=setup();chat.mockImplementation(async r=>({version:2,ok:true,requestId:'e'.repeat(32),clientRequestId:r.clientRequestId,inputText:r.inputText,reply:'要改成鼓譜嗎？',generation:response(r).generation,verification:'none'}));
 const {result}=await boot(api);await act(async()=>{await result.current.sendChat();});
 expect(result.current.chatResult?.reply).toBe('要改成鼓譜嗎？');expect(result.current.generationStatus).toBe('ready');expect(result.current.result).toBeNull();
});
it('D rejection retains model reply but never creates a playable result',async()=>{
 const {api,chat}=setup();chat.mockImplementation(async r=>({...response(r),verification:'rejected',validation:{passed:false,errors:[{code:'BPM_MISMATCH',path:'/pattern/bpm',message:'BPM不符'}]}}));
 const {result}=await boot(api);await act(async()=>{await result.current.sendChat();});expect(result.current.chatResult?.verification).toBe('rejected');expect(result.current.result).toBeNull();
});
it('shows why a rejected Sample groove cannot be followed and offers the structured form', async () => {
 const { api, chat } = setup();
 const issue = '第 1 小節缺少 snare（第 4 拍）';
 chat.mockImplementationOnce(async request => ({ ...response(request), verification: 'rejected',
   validation: { passed: false, errors: [{ code: 'FOCUS_REQUIREMENT_MISSING', path: '/pattern/events', message: issue }] } }));
 render(<Practice active settings={{ api, mode: 'http' }} createPlayer={player} />);
 openAiSource();
 const input = screen.getByLabelText<HTMLTextAreaElement>('你的練習需求');
 const submit = screen.getByRole<HTMLButtonElement>('button', { name: '送出練習需求' });
 fireEvent.change(input, { target: { value: '來點高難度' } });
 await waitFor(() => expect(submit.disabled).toBe(false));
 fireEvent.click(submit);
 expect(await screen.findByText(issue)).toBeTruthy();
 expect(screen.queryByRole('heading', { name: '跟著打' })).toBeNull();
 expect(input.value).toBe('來點高難度');
 fireEvent.click(screen.getByRole('button', { name: '改用表單生成' }));
 expect(chat).toHaveBeenCalledOnce();
 expect(screen.getByRole('heading', { name: '練習條件' })).toBeTruthy();
});
it('editing, cancel and mode switch invalidate late chat replies',async()=>{
 for(const action of ['edit','cancel','mode']){
  const {api,chat}=setup();let finish!:(value:ChatPracticeResponse)=>void;chat.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const hook=await boot(api);let pending!:Promise<void>;act(()=>{pending=hook.result.current.sendChat();});
  const request=chat.mock.calls[0][0];act(()=>{if(action==='edit')hook.result.current.changeText('new');else if(action==='mode')hook.result.current.changeMode('options');else hook.result.current.cancel();});
  await act(async()=>{finish(response(request));await pending;});expect(hook.result.current.chatResult).toBeNull();expect(hook.result.current.result).toBeNull();hook.unmount();
 }
});
it('HTTP uses a single new endpoint with raw text and verification flag',async()=>{
 const request:ChatPracticeRequest={version:2,clientRequestId:'chat-1',inputText:'Funk',defaults:{version:2,clientRequestId:'chat-1',style:'rock',difficulty:'beginner',targetBpm:80,focus:'steady_backbeat',allowedInstruments:['kick','snare','hihat']},verify:false};
 const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(response(request)),{status:200}));
 const result=await createHttpApi('',fetcher).chat!(request);expect(result.ok).toBe(true);expect(fetcher).toHaveBeenCalledOnce();expect(fetcher.mock.calls[0][0]).toBe('/api/chat-practice');expect(JSON.parse(fetcher.mock.calls[0][1]!.body as string)).toEqual(request);
});
