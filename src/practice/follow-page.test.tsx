// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { writeMidi } from 'midi-file';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Practice from './Practice';
import type { PracticeApi } from './api';
import { createFixtureApi } from './fixture-api';
import { PracticeClientError } from './errors';
import { KEYBOARD_PADS, saveBindings } from './pads';
import type { PracticeAudio } from './player';
import type { PlayerFactory } from './usePractice';
import { openAiSource } from './workspace-test-helpers';
import { CONVERSATION_KEY } from './conversation';

afterEach(cleanup);
function factory(): { audio: PracticeAudio; factory: PlayerFactory } {
  const audio = { ready: true, running: false as boolean, prepare: vi.fn(async () => {}), enable: vi.fn(async () => { audio.running = true; }),
    play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}), hit: vi.fn(),
    startFollow: vi.fn(() => ({ startPerfMs: performance.now() + 60_000, durationMs: 12000, beatMs: 750, countInBeats: 4, clockSource: 'currentTime' as const })) };
  return { audio, factory: () => audio };
}
function midiFile(addSnareVariation = false, addThirdBeatKick = false): File {
  const bytes = writeMidi({ header: { format: 0, numTracks: 1, ticksPerBeat: 480 }, tracks: [[
    { deltaTime: 0, meta: true, type: 'setTempo', microsecondsPerBeat: 600000 },
    { deltaTime: 0, meta: true, type: 'timeSignature', numerator: 4, denominator: 4, metronome: 24, thirtyseconds: 8 },
    { deltaTime: 0, type: 'noteOn', channel: 9, noteNumber: 36, velocity: 100 },
    { deltaTime: 480, type: 'noteOn', channel: 9, noteNumber: 38, velocity: 90 },
    ...(addSnareVariation ? [{ deltaTime: 120, type: 'noteOn' as const, channel: 9, noteNumber: 38, velocity: 75 }] : []),
    { deltaTime: addSnareVariation ? 120 : 240, type: 'noteOn', channel: 9, noteNumber: 42, velocity: 70 },
    ...(addThirdBeatKick ? [{ deltaTime: 240, type: 'noteOn' as const, channel: 9, noteNumber: 36, velocity: 85 }] : []),
    { deltaTime: 0, meta: true, type: 'endOfTrack' },
  ]] });
  return new File([new Uint8Array(bytes)], 'groove.mid', { type: 'audio/midi' });
}

describe('Practice play-along page (fixture mode)', () => {
  it('shows empty history, imports a MIDI selection and gates play-along on audio + pads', async () => {
    const { audio, factory: create } = factory();
    render(<Practice active settings={{ api: createFixtureApi(), mode: 'fixture' }} createPlayer={create} />);
    expect(screen.queryByRole('region', { name: '練習歷程' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '練習歷程' }));
    expect(await screen.findByText('尚無練習紀錄')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起練習歷程' }));
    expect(screen.queryByRole('button', { name: '開始跟打' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /匯入 MIDI/ }));

    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile()] } });
    expect(await screen.findByText('Format 0')).toBeTruthy();
    expect(screen.getByText(/四捨五入為 100/)).toBeTruthy();
    expect((screen.getByLabelText(/BPM（40–200 整數）/) as HTMLInputElement).value).toBe('100');
    const confirm = screen.getByRole('button', { name: '使用這段節奏' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(false);
    expect((screen.getByLabelText('鼓組對應') as HTMLSelectElement).selectedOptions[0].text).toBe('自動（General MIDI）');
    expect(screen.getByText(/移動 0 · 合併 0 · 略過 0 · 最終 3 個鼓點/)).toBeTruthy();
    fireEvent.click(confirm);
    expect(await screen.findByRole('heading', { name: '跟著打' })).toBeTruthy();
    expect(screen.getByText('100', { selector: '.practice-tempo strong' })).toBeTruthy();
    expect(screen.getAllByRole('cell', { name: 'Hi-Hat，第 1 小節第 2 拍後的「&」，力度 70' })).toHaveLength(1);

    expect(screen.getByText(/開啟聲音後就能聽示範/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '聽示範' }));
    expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({ bpm: 100 }), expect.any(Function));

    fireEvent.click(screen.getByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '鍵盤' }));
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    expect(audio.startFollow).toHaveBeenCalledWith(expect.objectContaining({ bpm: 100 }), 4);
    expect(await screen.findByRole('button', { name: '取消跟打' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消跟打' }));
    expect(await screen.findByText(/已取消這次跟打/)).toBeTruthy();
  });
});

it('simplifies snare from the scored chart and waits for each stage score and click before advancing', async () => {
  const { audio, factory: create } = factory();
  const api = createFixtureApi();
  const advise = vi.fn(api.advise!);
  const score = vi.fn(api.score!);
  const startFollow = vi.mocked(audio.startFollow!);
  startFollow.mockImplementation(pattern => ({
    startPerfMs: performance.now() + 3000, durationMs: 16 * 60000 / pattern.bpm,
    beatMs: 60000 / pattern.bpm, countInBeats: 4, clockSource: 'currentTime',
  }));
  let frame: FrameRequestCallback = () => {};
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const next = () => screen.queryByRole('button', { name: '下一級' });

  async function playTake(playHits: boolean) {
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    const { startPerfMs, durationMs, beatMs } = startFollow.mock.results.at(-1)!.value;
    const [pattern] = startFollow.mock.calls.at(-1)!;
    if (playHits) {
      for (const event of pattern.events) {
        const code = Object.keys(KEYBOARD_PADS).find(key => KEYBOARD_PADS[key] === event.instrumentId);
        const key = new KeyboardEvent('keydown', { code, bubbles: true });
        Object.defineProperty(key, 'timeStamp', { value: startPerfMs + event.beat * beatMs });
        fireEvent(window, key);
      }
    }
    act(() => {
      const finished = startPerfMs + durationMs + 500;
      clock.mockReturnValue(finished);
      frame(finished);
    });
    return screen.findByRole('region', { name: '跟打結果' });
  }

  try {
    render(<Practice active settings={{ mode: 'fixture', api: { ...api, score, advise } }} createPlayer={create} />);
    fireEvent.click(screen.getByRole('button', { name: /匯入 MIDI/ }));
    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile(true)] } });
    fireEvent.click(await screen.findByRole('button', { name: '使用這段節奏' }));
    fireEvent.click(await screen.findByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '鍵盤' }));
    const originalResult = await playTake(false);
    const [original] = startFollow.mock.calls[0];
    expect(within(originalResult).getByText('0%')).toBeTruthy();
    const progression = within(originalResult).getByRole('form', { name: '分級練習' });
    fireEvent.change(within(progression).getByLabelText('單練鼓件'), { target: { value: 'snare' } });
    fireEvent.click(within(progression).getByRole('button', { name: '開始分級練習' }));
    expect(screen.getByText(/分級練習第 1／4 級/)).toBeTruthy();

    expect(within(await playTake(false)).getByText(/還未達標/)).toBeTruthy();
    expect(next()).toBeNull();
    await playTake(true);
    expect(screen.getByText(/分級練習第 1／4 級/)).toBeTruthy();
    expect(startFollow.mock.calls.at(-1)![0]).toEqual({
      ...original, bpm: 90, events: [{ beat: 1, instrumentId: 'snare', velocity: 90 }],
    });
    fireEvent.click(screen.getByRole('button', { name: '下一級' }));
    expect(next()).toBeNull();
    expect(screen.getByText(/分級練習第 2／4 級/)).toBeTruthy();

    const snare = original.events.filter(event => event.instrumentId === 'snare');
    await playTake(true);
    expect(startFollow.mock.calls.at(-1)![0]).toEqual({ ...original, bpm: 90, events: snare });
    fireEvent.click(screen.getByRole('button', { name: '下一級' }));
    await playTake(true);
    expect(startFollow.mock.calls.at(-1)![0]).toEqual({ ...original, events: snare });
    fireEvent.click(screen.getByRole('button', { name: '下一級' }));
    expect(within(await playTake(true)).getByText(/完成分級練習/)).toBeTruthy();
    expect(startFollow.mock.calls.at(-1)![0]).toEqual(original);
    expect(next()).toBeNull();
    expect(score).toHaveBeenCalledTimes(6);
    expect(advise).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '返回最初原譜與成績' }));
    expect(within(screen.getByRole('region', { name: '跟打結果' })).getByText('0%')).toBeTruthy();
  } finally {
    cleanup();
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('retries scoring the same empty take and prompts to check input', async () => {
  const { factory: create } = factory();
  const api = createFixtureApi();
  const score = vi.fn(api.score!).mockRejectedValueOnce(new PracticeClientError('network', '連線中斷'));
  let frame: FrameRequestCallback = () => {};
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { frame = callback; return 1; }));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  try {
    render(<Practice active settings={{ mode: 'fixture', api: { ...api, score } }} createPlayer={create} />);
    fireEvent.click(await screen.findByRole('button', { name: /載入人工範例/ }));
    fireEvent.click(await screen.findByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '鍵盤' }));
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    act(() => {
      clock.mockReturnValue(74_000);
      frame(74_000);
    });
    fireEvent.click(await screen.findByRole('button', { name: '重送這次評分' }));
    const result = await screen.findByRole('region', { name: '跟打結果' });
    expect(within(result).getByText('0%')).toBeTruthy();
    expect(score.mock.calls[1].slice(0, 2)).toEqual(score.mock.calls[0].slice(0, 2));
    expect(within(result).getByText('這次沒有收到敲擊。')).toBeTruthy();
    expect(within(result).queryByRole('button', { name: /套用建議/ })).toBeNull();
    fireEvent.click(within(result).getByRole('button', { name: '原速再練' }));
    expect(screen.getByRole('button', { name: '開始跟打' })).toBeTruthy();
    expect(score).toHaveBeenCalledTimes(2);
  } finally {
    cleanup();
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('shows the scored late kick without offering an AI exercise for text-only feedback', async () => {
  const { audio, factory: create } = factory();
  const api = createFixtureApi();
  const start = vi.mocked(audio.startFollow!);
  start.mockImplementation(pattern => ({
    startPerfMs: performance.now() + 2400, durationMs: 16 * 60000 / pattern.bpm,
    beatMs: 60000 / pattern.bpm, countInBeats: 4, clockSource: 'currentTime',
  }));
  const advise: NonNullable<PracticeApi['advise']> = async request => ({
    version: 2, ok: true, requestId: 'a'.repeat(32), attemptId: request.attemptId,
    feedback: { tip: '照原譜再打一輪。', citations: [{ eventIndex: 1, timing: 'late' }] },
  });
  let frame: FrameRequestCallback = () => {};
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  try {
    render(<Practice active settings={{ mode: 'http', api: { ...api, advise } }} createPlayer={create} />);
    fireEvent.click(screen.getByRole('button', { name: /匯入 MIDI/ }));
    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile(false, true)] } });
    fireEvent.click(await screen.findByRole('button', { name: '使用這段節奏' }));
    fireEvent.click(await screen.findByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '鍵盤' }));
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    const [original] = start.mock.calls[0];
    const { startPerfMs, durationMs, beatMs } = start.mock.results[0].value;
    original.events.forEach((event, index) => {
      const code = Object.keys(KEYBOARD_PADS).find(key => KEYBOARD_PADS[key] === event.instrumentId);
      const key = new KeyboardEvent('keydown', { code, bubbles: true });
      Object.defineProperty(key, 'timeStamp', { value: startPerfMs + event.beat * beatMs + [52, 76.4, 68.3, 87.8][index] });
      fireEvent(window, key);
    });
    act(() => {
      clock.mockReturnValue(startPerfMs + durationMs + 500);
      frame(performance.now());
    });
    const card = await screen.findByRole('region', { name: '下一步建議' });
    expect(within(card).getByText('第 1 小節第 3 拍的大鼓有打到，時間偏晚。')).toBeTruthy();
    const details = within(card).getByText('查看依據').closest('details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('打晚 87.8 ms');
    expect(details.textContent).not.toContain('小鼓');
    expect(within(card).queryByRole('button', { name: /套用建議/ })).toBeNull();
  } finally {
    cleanup();
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('generates editable follow-ups from the scored MIDI and returns to the initial chart and score', async () => {
  const { factory: create } = factory();
  const api = createFixtureApi();
  localStorage.removeItem(CONVERSATION_KEY);
  const tip = '先跟節拍器打第一小節大鼓，再加回其他鼓件。';
  const advise: NonNullable<PracticeApi['advise']> = async request => ({
    version: 2, ok: true, requestId: 'a'.repeat(32), attemptId: request.attemptId,
    feedback: { tip, citations: [{ eventIndex: 0, timing: 'missed' }] },
  });
  const chat = vi.fn<NonNullable<PracticeApi['chat']>>(async request => {
    const generated = await api.generate({...request.defaults, targetBpm: 80});
    if (!generated.ok) throw new Error('Expected the fixture to generate');
    const bpm = request.inputText.includes('70') ? 70 : 60;
    return {
      version: 2, ok: true, requestId: 'b'.repeat(32), clientRequestId: request.clientRequestId,
      inputText: request.inputText, reply: '練習已生成', request: {...generated.request, targetBpm: bpm},
      generation: generated.generation, verification: 'passed', validation: generated.validation,
      candidateJson: JSON.stringify({pattern: {...generated.pattern, bpm}, explanation: generated.explanation}),
    };
  });
  let frame: FrameRequestCallback = () => {};
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  try {
    render(<Practice active settings={{ mode: 'http', api: { ...api, advise, chat } }} createPlayer={create} />);
    fireEvent.click(screen.getByRole('button', { name: /匯入 MIDI/ }));
    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile()] } });
    fireEvent.click(await screen.findByRole('button', { name: '使用這段節奏' }));
    fireEvent.click(await screen.findByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '鍵盤' }));
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    const code = Object.keys(KEYBOARD_PADS).find(key => KEYBOARD_PADS[key] === 'snare');
    const snare = new KeyboardEvent('keydown', { code, bubbles: true });
    Object.defineProperty(snare, 'timeStamp', { value: 61_600 });
    fireEvent(window, snare);
    act(() => {
      clock.mockReturnValue(74_000);
      frame(74_000);
    });
    const result = await screen.findByRole('region', { name: '跟打結果' });
    expect(within(result).getByText('第 1 小節第 1 拍的大鼓漏打了。')).toBeTruthy();
    fireEvent.click(within(result).getByRole('button', { name: '自訂練習' }));
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '你的練習需求' });
    expect(input.value).toContain('第 1 小節第 1 拍的大鼓漏打了。');
    expect(chat).not.toHaveBeenCalled();
    const submit = screen.getByRole('button', { name: '送出練習需求' });
    fireEvent.change(input, {target: {value: '照這個建議做 70 BPM 練習'}});
    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByText('70', {selector: '.practice-tempo strong'})).toBeTruthy());
    expect(chat.mock.calls[0][0]).toMatchObject({
      inputText: '照這個建議做 70 BPM 練習', verify: true, practiceTargetIndices: [0],
      referencePattern: { bpm: 100, events: [expect.objectContaining({ instrumentId: 'kick' }),
        expect.objectContaining({ instrumentId: 'snare' }), expect.objectContaining({ instrumentId: 'hihat' })] },
    });
    expect(chat.mock.calls[0][0].currentPractice).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: '開始跟打' }));
    act(() => {
      clock.mockReturnValue(147_000);
      frame(147_000);
    });
    const secondResult = await screen.findByRole('region', { name: '跟打結果' });
    expect(within(secondResult).getByText(/原譜 48 擊/)).toBeTruthy();
    fireEvent.click(await within(secondResult).findByRole('button', { name: '自訂練習' }));
    fireEvent.change(screen.getByRole('textbox', { name: '你的練習需求' }), {target: {value: '再改成 60 BPM'}});
    fireEvent.click(screen.getByRole('button', { name: '送出練習需求' }));
    await waitFor(() => expect(screen.getByText('60', {selector: '.practice-tempo strong'})).toBeTruthy());
    expect(chat.mock.calls[1][0].referencePattern?.bpm).toBe(70);
    expect(chat.mock.calls[1][0].referenceDifficulty).toBe('beginner');
    fireEvent.click(screen.getByRole('button', { name: '返回最初原譜與成績' }));
    expect(screen.getByText('100', {selector: '.practice-tempo strong'})).toBeTruthy();
    expect(within(await screen.findByRole('region', { name: '跟打結果' })).getByText(/原譜 3 擊/)).toBeTruthy();
  } finally {
    cleanup();
    localStorage.removeItem(CONVERSATION_KEY);
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('protects the metronome from conversation edits and waits for pending generation before starting a take', async () => {
  const { audio, factory: create } = factory();
  const input = Object.assign(new EventTarget(), { id: 'pad', name: 'Test Pad', state: 'connected' });
  const access = Object.assign(new EventTarget(), { inputs: new Map([[input.id, input]]) });
  const midiAccess = Object.getOwnPropertyDescriptor(navigator, 'requestMIDIAccess');
  const chat = vi.fn<NonNullable<PracticeApi['chat']>>((_request, signal) => new Promise((_, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => access });
  saveBindings([
    { inputId: input.id, inputName: input.name, channel: 10, note: 36, instrumentId: 'kick' },
    { inputId: input.id, inputName: input.name, channel: 10, note: 38, instrumentId: 'snare' },
    { inputId: input.id, inputName: input.name, channel: 10, note: 42, instrumentId: 'hihat' },
  ]);

  try {
    render(<Practice active settings={{ mode: 'http', api: { ...createFixtureApi(), chat } }} createPlayer={create} />);
    fireEvent.click(screen.getByRole('button', { name: /匯入 MIDI/ }));
    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile()] } });
    fireEvent.click(await screen.findByRole('button', { name: '使用這段節奏' }));
    fireEvent.click(screen.getByRole('button', { name: '啟用聲音' }));
    fireEvent.click(await screen.findByRole('button', { name: '選擇輸入' }));
    fireEvent.click(screen.getByRole('button', { name: '連接 Pad' }));
    const start = () => screen.getByRole<HTMLButtonElement>('button', { name: '開始跟打' });
    await waitFor(() => expect(start().disabled).toBe(false));

    openAiSource();
    const text = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '你的練習需求' });
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: '送出練習需求' });
    const form = screen.getByRole('form', { name: '自然語言需求' });
    fireEvent.change(text, { target: { value: '改成 70 BPM' } });
    fireEvent.click(start());
    vi.mocked(audio.stop).mockClear();

    expect(text.disabled).toBe(true);
    expect(submit.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: '更換節奏' })).toBeNull();
    expect(screen.queryByRole('form', { name: '自然語言需求' })).toBeNull();
    fireEvent.change(text, { target: { value: '改成 90 BPM' } });
    fireEvent.submit(form);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '取消跟打' }));
    openAiSource();
    expect(text.disabled).toBe(false);
    expect(text.value).toBe('改成 70 BPM');
    fireEvent.click(submit);
    expect(chat).toHaveBeenCalledOnce();
    expect(start().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '取消生成' }));
    expect(start().disabled).toBe(false);
  } finally {
    cleanup();
    saveBindings([]);
    if (midiAccess) Object.defineProperty(navigator, 'requestMIDIAccess', midiAccess);
    else Reflect.deleteProperty(navigator, 'requestMIDIAccess');
    vi.unstubAllGlobals();
  }
});
