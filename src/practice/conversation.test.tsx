// @vitest-environment jsdom
import {act,cleanup,renderHook,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import type {ChatPracticeRequest,ChatPracticeResponse,ChatPracticeSuccess,PracticeRequest} from '../../contracts';
import {createFixtureApi} from './fixture-api';
import type {PracticeApi} from './api';
import {usePractice,type PlayerFactory} from './usePractice';
import {chatContext,CONVERSATION_KEY,readConversation,saveConversation,type ChatTurn} from './conversation';
import candidate from '../../contracts/examples/planner-candidate.json';
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.removeItem(CONVERSATION_KEY);});
const player:PlayerFactory=()=>({ready:true,running:false,prepare:vi.fn(async()=>{}),enable:vi.fn(async()=>{}),play:vi.fn(),stop:vi.fn(),close:vi.fn(async()=>{})});
const defaults:PracticeRequest={version:2,clientRequestId:'history',style:'rock',difficulty:'beginner',targetBpm:80,focus:'steady_backbeat',allowedInstruments:['kick','snare','hihat']};
function reply(request:ChatPracticeRequest,id:number):ChatPracticeSuccess {
 const bpm=request.inputText.includes('70')?70:80;
 return {version:2,ok:true,requestId:id.toString(16).padStart(32,'0'),clientRequestId:request.clientRequestId,inputText:request.inputText,
 reply:`第 ${id} 次模型回覆，${bpm} BPM`,generation:{provider:'test',model:'test',promptVersion:'test'},request:{...request.defaults,targetBpm:bpm},
 candidateJson:JSON.stringify({...candidate,pattern:{...candidate.pattern,bpm}}),verification:request.verify?'passed':'skipped',...(request.verify?{validation:{passed:true,errors:[]}}:{})};
}
function setup(){let serial=0;const chat=vi.fn(async(r:ChatPracticeRequest):Promise<ChatPracticeResponse>=>reply(r,++serial));const api:PracticeApi={...createFixtureApi(),chat};return{api,chat};}
async function boot(api:PracticeApi){const hook=renderHook(()=>usePractice(api,true,player,true));await waitFor(()=>expect(hook.result.current.optionsStatus).toBe('ready'));return hook;}
async function send(hook:Awaited<ReturnType<typeof boot>>,text:string){act(()=>hook.result.current.changeText(text));await act(async()=>{await hook.result.current.sendChat();});}
it('sends previous messages and selected full score on a follow-up, preserving all turns',async()=>{
 const {api,chat}=setup();const hook=await boot(api);await send(hook,'做個 Rock');await send(hook,'降到70 BPM');
 expect(hook.result.current.chatTurns).toHaveLength(2);expect(hook.result.current.inputText).toBe('');expect(hook.result.current.result?.pattern.bpm).toBe(70);
 const next=chat.mock.calls[1][0];expect(next.history).toHaveLength(1);expect(next.history![0].inputText).toBe('做個 Rock');expect(next.currentPractice?.request?.targetBpm).toBe(80);
 expect(JSON.parse(next.currentPractice!.candidateJson!).pattern.bpm).toBe(80);
 act(()=>hook.result.current.selectChatTurn(0));expect(hook.result.current.result?.pattern.bpm).toBe(80);
 await send(hook,'小鼓少一點');expect(chat.mock.calls[2][0].currentPractice?.requestId).toBe('1'.padStart(32,'0'));
 expect(chat.mock.calls[2][0].history).toHaveLength(2);
});
it('restores messages, draft and last score on remount without any model call or autoplay',async()=>{
 const {api,chat}=setup();const hook=await boot(api);await send(hook,'做個 Rock');act(()=>hook.result.current.changeText('還沒送出的文字'));hook.unmount();
 const restored=await boot(api);expect(restored.result.current.chatTurns).toHaveLength(1);expect(restored.result.current.inputText).toBe('還沒送出的文字');
 expect(restored.result.current.result?.pattern.bpm).toBe(80);expect(restored.result.current.audioEnabled).toBe(false);expect(chat).toHaveBeenCalledOnce();
});
it('new conversation clears persisted history, aborts pending replies and sends no old context',async()=>{
 const {api,chat}=setup();const hook=await boot(api);await send(hook,'第一段');
 const previousPattern = hook.result.current.result!.pattern;
 let resolve!:(value:ChatPracticeResponse)=>void;chat.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
 act(()=>hook.result.current.changeText('舊對話的下一段'));let pending!:Promise<void>;act(()=>{pending=hook.result.current.sendChat();});const old=chat.mock.calls[1][0];
 act(()=>hook.result.current.newConversation());await act(async()=>{resolve(reply(old,2));await pending;});
 expect(hook.result.current.chatTurns).toHaveLength(0);expect(readConversation().conversation.turns).toHaveLength(0);expect(hook.result.current.result).toBeNull();
 act(()=>hook.result.current.changeText('新的需求'));
 await act(async()=>{await hook.result.current.sendChat(undefined, previousPattern);});
 expect(chat.mock.calls[2][0].previousPattern).toEqual(previousPattern);
 expect(chat.mock.calls[2][0].history).toEqual([]);expect(chat.mock.calls[2][0].currentPractice).toBeUndefined();
});
it('D switch preserves history and context but never promotes skipped evidence to playable',async()=>{
 const {api,chat}=setup();const hook=await boot(api);act(()=>hook.result.current.changeVerification(false));await send(hook,'做個 Rock');
 act(()=>hook.result.current.changeVerification(true));expect(hook.result.current.chatTurns).toHaveLength(1);expect(hook.result.current.result).toBeNull();
 await send(hook,'降到70 BPM');expect(chat.mock.calls[1][0].history).toHaveLength(1);expect(chat.mock.calls[1][0].currentPractice?.verification).toBe('skipped');
});
it('context is bounded while complete history is retained and oversized score omission is explicit',()=>{
 const turns:ChatTurn[]=Array.from({length:10},(_,i)=>({defaults,response:reply({version:2,clientRequestId:'history',inputText:'中文'.repeat(800),defaults,verify:false},i+1)}));
 const selection={...turns[9].response,candidateJson:'x'.repeat(12000)};
 const context=chatContext(turns,selection);expect(context.history.length).toBeLessThanOrEqual(6);expect(context.scoreOmitted).toBe(true);expect(context.currentPractice?.candidateJson).toBeUndefined();
 expect(new TextEncoder().encode(JSON.stringify({history:context.history,currentPractice:context.currentPractice})).length).toBeLessThanOrEqual(9000);expect(turns).toHaveLength(10);
});
it('corrupt storage and quota failure are handled without breaking the app',()=>{
 localStorage.setItem(CONVERSATION_KEY,'not json');expect(readConversation().warning).toContain('無法恢復');
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});expect(saveConversation({version:1,turns:[],draftText:''})).toBe(false);
});

it('does not overwrite corrupt saved history until the user starts a new conversation',async()=>{
 localStorage.setItem(CONVERSATION_KEY,'corrupt-original');const {api}=setup();const hook=await boot(api);
 expect(localStorage.getItem(CONVERSATION_KEY)).toBe('corrupt-original');expect(hook.result.current.storageWarning).toContain('原資料保留');
 act(()=>hook.result.current.newConversation());expect(readConversation().conversation.turns).toEqual([]);expect(localStorage.getItem(CONVERSATION_KEY)).not.toBe('corrupt-original');
});
