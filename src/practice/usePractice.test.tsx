// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationResponse, PracticeRequest } from '../../contracts';
import type { PracticeApi } from './api';
import type { PracticeAudio } from './player';
import { createFixtureApi } from './fixture-api';
import { usePractice, type PlayerFactory } from './usePractice';

afterEach(cleanup);
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function audioFactory() {
  const instances: Array<PracticeAudio & { prepare: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }> = [];
  const factory: PlayerFactory = (onState) => {
    const audio = {
      ready: true, running: false,
      prepare: vi.fn(async () => {}),
      enable: vi.fn(async () => { audio.running = true; onState(true); }),
      play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}),
    };
    instances.push(audio);
    return audio;
  };
  return { factory, instances };
}

describe('Practice asynchronous lifecycle', () => {
  it('recovers from an unexpected adapter abort instead of remaining stuck in loading', async () => {
    const artificial = createFixtureApi();
    const api: PracticeApi = { ...artificial, generate: vi.fn()
      .mockRejectedValueOnce(new DOMException('服務意外中止', 'AbortError'))
      .mockImplementation((request: PracticeRequest) => artificial.generate(request)) };
    const audio = audioFactory();
    const { result } = renderHook(() => usePractice(api, true, audio.factory));
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    await act(async () => { await result.current.generate(); });
    expect(result.current.generationStatus).toBe('error');
    await act(async () => { await result.current.generate(); });
    expect(result.current.generationStatus).toBe('ready');
  });

  it('prevents double submissions, cancels the first request and ignores its late success', async () => {
    const pending = deferred<GenerationResponse>();
    const artificial = createFixtureApi();
    const requests: PracticeRequest[] = [];
    const signals: AbortSignal[] = [];
    const api: PracticeApi = {
      ...artificial,
      generate: vi.fn((request, signal) => {
        requests.push(request); signals.push(signal!);
        return requests.length === 1 ? pending.promise : artificial.generate(request);
      }),
    };
    const audio = audioFactory();
    const { result } = renderHook(() => usePractice(api, true, audio.factory));
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    act(() => { void result.current.generate(); void result.current.generate(); });
    expect(api.generate).toHaveBeenCalledOnce();
    act(() => result.current.cancel());
    expect(signals[0].aborted).toBe(true);
    await act(async () => { await result.current.generate(); });
    expect(requests[0].clientRequestId).not.toBe(requests[1].clientRequestId);
    await act(async () => { pending.resolve(await artificial.generate(requests[0])); });
    expect(result.current.result?.clientRequestId).toBe(requests[1].clientRequestId);
  });

  it('ignores an old failure after retry and rejects malformed successes from injected APIs', async () => {
    const pending = deferred<GenerationResponse>();
    const api = { ...createFixtureApi(), generate: vi.fn().mockReturnValueOnce(pending.promise)
      .mockImplementationOnce((request: PracticeRequest) => createFixtureApi().generate(request))
      .mockResolvedValueOnce({ ok: true }) };
    const audio = audioFactory();
    const { result } = renderHook(() => usePractice(api, true, audio.factory));
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    act(() => { void result.current.generate(); });
    act(() => result.current.cancel());
    await act(async () => { await result.current.generate(); });
    await act(async () => { pending.reject(new Error('old error')); });
    expect(result.current.generationStatus).toBe('ready');
    expect(result.current.generationError).toBeNull();
    await act(async () => { await result.current.generate(); });
    expect(result.current.result).toBeNull();
    expect(result.current.generationStatus).toBe('error');
    expect(result.current.generationError?.message).toContain('Contract');
  });

  it('cancels on navigation, retains accepted results and stops on blur / hidden page', async () => {
    const artificial = createFixtureApi();
    const api = { ...artificial, generate: vi.fn(artificial.generate) };
    const audio = audioFactory();
    const { result, rerender, unmount } = renderHook(({ active }) => usePractice(api, active, audio.factory), { initialProps: { active: true } });
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    await act(async () => { await result.current.generate(); await result.current.enableAudio(); });
    act(() => result.current.play());
    expect(result.current.playing).toBe(true);
    act(() => { window.dispatchEvent(new Event('blur')); });
    expect(result.current.playing).toBe(false);
    act(() => result.current.play());
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current.playing).toBe(false);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    const accepted = result.current.result;
    rerender({ active: false });
    expect(result.current.result).toEqual(accepted);
    rerender({ active: true });
    expect(result.current.result).toEqual(accepted);
    const pending = deferred<GenerationResponse>();
    api.generate.mockImplementationOnce(() => pending.promise);
    act(() => { void result.current.generate(); });
    const request = api.generate.mock.calls.at(-1)![0];
    rerender({ active: false });
    await act(async () => { pending.resolve(await artificial.generate(request)); });
    expect(result.current.result).toBeNull();
    expect(result.current.generationStatus).toBe('idle');
    unmount();
    expect(audio.instances[0].close).toHaveBeenCalledOnce();
  });

  it('clears results on adapter change and safely reinitializes audio under StrictMode', async () => {
    const api = createFixtureApi();
    const audio = audioFactory();
    const { result, rerender, unmount } = renderHook(({ adapter }) => usePractice(adapter, true, audio.factory), {
      initialProps: { adapter: api }, reactStrictMode: true,
    });
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    expect(audio.instances).toHaveLength(2);
    expect(audio.instances[0].close).toHaveBeenCalledOnce();
    await act(async () => { await result.current.generate(); });
    expect(result.current.result).not.toBeNull();
    rerender({ adapter: createFixtureApi() });
    await waitFor(() => expect(result.current.optionsStatus).toBe('ready'));
    expect(result.current.result).toBeNull();
    unmount();
    expect(audio.instances[1].close).toHaveBeenCalledOnce();
  });
});
