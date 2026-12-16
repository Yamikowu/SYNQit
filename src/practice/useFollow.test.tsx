// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticePattern } from '../../contracts';
import scoreRequest from '../../contracts/examples/score-request.json';
import { createFixtureApi } from './fixture-api';
import type { PadBinding } from './pads';
import type { PracticeAudio } from './player';
import { useFollow, type StartInput } from './useFollow';
import { PracticeClientError } from './errors';

const pattern = structuredClone(scoreRequest.pattern) as unknown as PracticePattern; // 80 BPM → 750 ms per beat, 12000 ms
const bindings: PadBinding[] = (['kick', 'snare', 'hihat'] as const).map((instrumentId, index) => ({ inputId: 'pad', inputName: 'Pad', channel: 10, note: 36 + index, instrumentId }));
const input = (overrides: Partial<StartInput> = {}): StartInput => ({ pattern, source: 'midi', inputId: 'pad', inputName: 'Pad', inputConnected: true, bindings, keys: {}, audioReady: true, ...overrides });

function setup(api = createFixtureApi()) {
  let clock = 0;
  const player = { ready: true, running: true, prepare: vi.fn(), enable: vi.fn(), play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}), hit: vi.fn(),
    startFollow: vi.fn(() => ({ startPerfMs: 1000 + 3000, durationMs: 12000, beatMs: 750, countInBeats: 4, clockSource: 'currentTime' as const })) } satisfies PracticeAudio;
  const hook = renderHook(({ active }) => useFollow({ api, active, getPlayer: () => player, now: () => clock }), { initialProps: { active: true } });
  return { hook, player, setClock: (value: number) => { clock = value; } };
}
const note = (instrument: number, timeStamp: number) => ({ inputId: 'pad', channel: 10, note: 36 + instrument, velocity: 100, timeStamp });

afterEach(() => vi.restoreAllMocks());

describe('useFollow', () => {
  it('checks all required keyboard drums and freezes the bound keys for the take', async () => {
    const api = createFixtureApi();
    const score = vi.spyOn(api, 'score');
    const { hook, player, setClock } = setup(api);
    const keyboardInput = { source: 'keyboard', inputId: '', inputName: '綁定頁鍵位', inputConnected: false, bindings: [] } as const;
    act(() => hook.result.current.start(input({ ...keyboardInput, bindings: [], keys: { KeyA: 'kick' } })));
    expect(hook.result.current.notice).toMatch(/缺少鍵位：Snare、Hi-Hat/);
    expect(player.startFollow).not.toHaveBeenCalled();
    act(() => hook.result.current.start(input({ ...keyboardInput, bindings: [], keys: { KeyA: 'kick', KeyS: 'snare', KeyD: 'hihat' } })));
    act(() => {
      expect(hook.result.current.handleKey('KeyA', 4000, { KeyA: 'snare' })).toBe(true);
      expect(hook.result.current.handleKey('KeyF', 4020, { KeyF: 'snare' })).toBe(false);
    });
    setClock(16200);
    await waitFor(() => expect(hook.result.current.phase).toBe('scored'));
    expect(score.mock.calls[0][0].performance).toEqual([{ instrumentId: 'kick', timeMs: 0 }]);
  });
  it('counts in, records only in-window hits with frozen bindings, then scores, advises and refreshes history', async () => {
    const api = createFixtureApi();
    const score = vi.spyOn(api, 'score' as never) as unknown as ReturnType<typeof vi.fn>;
    const { hook, player, setClock } = setup(api);
    await waitFor(() => expect(hook.result.current.attempts).toEqual([]));
    setClock(1000);
    act(() => hook.result.current.start(input()));
    expect(player.startFollow).toHaveBeenCalledWith(pattern, 4);
    await waitFor(() => expect(hook.result.current.countdown).toBe(4));
    act(() => hook.result.current.handleNote(note(0, 3990), [])); // count-in: sound only
    expect(player.hit).toHaveBeenCalledWith('kick', 100);
    setClock(4000 + 760);
    await waitFor(() => expect(hook.result.current.phase).toBe('recording'));
    expect(hook.result.current.cursorStep).toBe(4);
    for (const performed of scoreRequest.performance) {
      const index = performed.instrumentId === 'kick' ? 0 : performed.instrumentId === 'snare' ? 1 : 2;
      act(() => hook.result.current.handleNote(note(index, 4000 + performed.timeMs), []));
    }
    act(() => hook.result.current.handleNote({ ...note(0, 5000), inputId: 'other' }, bindings)); // other device ignored
    expect(hook.result.current.hitCount).toBe(scoreRequest.performance.length);
    setClock(4000 + 12000 + 200);
    await waitFor(() => expect(hook.result.current.phase).toBe('scored'));
    const [sent, attemptId] = score.mock.calls[0] as [{ performance: unknown[] }, string];
    expect(attemptId).toMatch(/^[0-9a-f]{32}$/);
    expect(sent.performance).toEqual(scoreRequest.performance);
    expect(hook.result.current.scored?.success.result.hitCount).toBe(47);
    await waitFor(() => expect(hook.result.current.adviceStatus).toBe('ready'));
    expect(hook.result.current.advice?.advice).toMatchObject({ action: 'slow_down', targetBpm: 70 });
    await waitFor(() => expect(hook.result.current.attempts?.[0]?.advice?.targetBpm).toBe(70));
  });

  it('blocks a start without bindings, cancels on blur and discards the take', async () => {
    const { hook, player, setClock } = setup();
    act(() => hook.result.current.start(input({ bindings: bindings.slice(0, 1) })));
    expect(hook.result.current.notice).toMatch(/尚未綁定：Snare、Hi-Hat/);
    expect(player.startFollow).not.toHaveBeenCalled();
    setClock(1000);
    act(() => hook.result.current.start(input()));
    act(() => { window.dispatchEvent(new Event('blur')); });
    expect(hook.result.current.phase).toBe('idle');
    expect(hook.result.current.notice).toMatch(/失焦/);
    expect(player.stop).toHaveBeenCalled();
    setClock(20000);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(hook.result.current.phase).toBe('idle');
  });

  it('keeps the same attempt ID and body when the score request is resent after a network failure', async () => {
    const api = createFixtureApi();
    const real = api.score!.bind(api);
    const score = vi.fn(real).mockRejectedValueOnce(new PracticeClientError('network', '無法連線'));
    api.score = score;
    const { hook, setClock } = setup(api);
    setClock(1000);
    act(() => hook.result.current.start(input()));
    act(() => hook.result.current.handleNote(note(0, 4010), []));
    setClock(4000 + 12500);
    await waitFor(() => expect(hook.result.current.phase).toBe('scoreError'));
    expect(hook.result.current.scoreError?.message).toBe('無法連線');
    act(() => hook.result.current.retryScore());
    await waitFor(() => expect(hook.result.current.phase).toBe('scored'));
    expect(score.mock.calls[1][1]).toBe(score.mock.calls[0][1]);
    expect(score.mock.calls[1][0]).toEqual(score.mock.calls[0][0]);
    expect(hook.result.current.scored?.success.result.hitCount).toBe(1);
  });
});
