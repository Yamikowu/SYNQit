import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticePattern } from '../../contracts';
import success from '../../contracts/examples/generation-success.json';
import { PracticePlayer } from './player';
import { FIXTURE_REQUEST } from './fixture-api';
import { validateGeneration } from './validation';
import { beatSeconds, eventPosition, patternSeconds } from './timeline';

function harness(duration = 0.3) {
  const sources: Array<{ buffer: AudioBuffer | null; onended: (() => void) | null; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }> = [];
  const gains: Array<{ gain: { value: number }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = [];
  const context = {
    currentTime: 10, state: 'suspended', destination: {}, onstatechange: null as (() => void) | null,
    resume: vi.fn(async () => { context.state = 'running'; context.onstatechange?.(); }),
    close: vi.fn(async () => { context.state = 'closed'; }),
    createBufferSource: () => {
      const source = { buffer: null, onended: null, start: vi.fn(), stop: vi.fn(), disconnect: vi.fn(), connect: vi.fn((gain) => gain) };
      sources.push(source); return source;
    },
    createGain: () => {
      const gain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
      gains.push(gain); return gain;
    },
  };
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => new Response(new Blob(['sample'])));
  const decode = vi.fn(async () => ({ duration }) as AudioBuffer);
  const changed = vi.fn();
  const player = new PracticePlayer(changed, { createContext: () => context as unknown as AudioContext, fetcher, decode });
  return { player, context, sources, gains, fetcher, decode, changed };
}
const pattern = (): PracticePattern => {
  const value = validateGeneration(structuredClone(success), FIXTURE_REQUEST);
  if (!value.ok) throw new Error('Expected a successful shared fixture');
  return value.pattern;
};
afterEach(() => vi.useRealTimers());

describe('Practice audio timeline', () => {
  it('maps bar boundaries, simultaneous hits and the complete four bars', () => {
    expect(beatSeconds(4, 80)).toBe(3);
    expect(patternSeconds(pattern())).toBe(12);
    expect(eventPosition({ beat: 4, instrumentId: 'kick', velocity: 90 })).toEqual({ bar: 1, step: 0 });
    expect(eventPosition({ beat: 15.75, instrumentId: 'kick', velocity: 90 })).toEqual({ bar: 3, step: 15 });
  });

  it('preloads each correct sample once and schedules notes from one audio-clock origin', async () => {
    const { player, context, sources, gains, fetcher } = harness();
    await Promise.all([player.prepare(), player.prepare()]);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(['/samples/phase0-kick.wav', '/samples/phase2-snare.wav', '/samples/phase2-hat.wav']);
    expect(() => player.play(pattern(), vi.fn())).toThrow('啟用聲音');
    await player.enable();
    player.play(pattern(), vi.fn());
    expect(sources).toHaveLength(success.pattern.events.length);
    expect(sources[0].start).toHaveBeenCalledWith(context.currentTime + 0.05);
    expect(sources[1].start).toHaveBeenCalledWith(context.currentTime + 0.05);
    expect(sources[2].start).toHaveBeenCalledWith(context.currentTime + 0.05 + 0.5 * 60 / 80);
    expect(gains[0].gain.value).toBeCloseTo(0.04 + 0.96 * (90 / 127) ** 2);
    await player.close();
  });

  it('stops future voices, prevents stale completion after replay and completes after all four bars', async () => {
    vi.useFakeTimers();
    const { player, context, sources } = harness();
    await player.prepare(); await player.enable();
    const first = vi.fn(), second = vi.fn();
    player.play(pattern(), first);
    const oldSources = [...sources];
    player.play(pattern(), second);
    expect(oldSources.every((source) => source.stop.mock.calls.length === 1 && source.disconnect.mock.calls.length === 1)).toBe(true);
    context.currentTime = 22.05;
    await vi.advanceTimersByTimeAsync(12051);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    player.stop(); player.stop();
    await player.close(); await player.close();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it('allows the final sample tail to finish beyond the bar boundary', async () => {
    vi.useFakeTimers();
    const { player, context } = harness(1);
    await player.prepare(); await player.enable();
    const done = vi.fn();
    player.play({ ...pattern(), bpm: 200, events: [{ beat: 15.75, instrumentId: 'hihat', velocity: 127 }] }, done);
    context.currentTime = 14.85;
    await vi.advanceTimersByTimeAsync(4800);
    expect(done).not.toHaveBeenCalled();
    context.currentTime = 15.775;
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toHaveBeenCalledOnce();
    await player.close();
  });

  it('retries preload failure and cannot be repopulated by decode after close', async () => {
    const { player, fetcher } = harness();
    fetcher.mockResolvedValueOnce(new Response('failed', { status: 500 }));
    await expect(player.prepare()).rejects.toThrow('載入失敗');
    await player.prepare(); expect(player.ready).toBe(true);
    await player.close(); expect(player.ready).toBe(false);
    await expect(player.prepare()).rejects.toMatchObject({ name: 'AbortError' });
    let finish!: (buffer: AudioBuffer) => void;
    const slow = harness();
    slow.decode.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const pending = slow.player.prepare();
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    // Wait until fetch/body decoding has reached the shared deferred decoder.
    await vi.waitFor(() => expect(slow.decode).toHaveBeenCalledTimes(3));
    await slow.player.close(); finish({ duration: 1 } as AudioBuffer);
    // The last decoder rejects; other unresolved decoders cannot commit buffers.
    await rejected;
    expect(slow.player.ready).toBe(false);
  });

  it('stops scheduled sources when the audio context is interrupted', async () => {
    const { player, context, sources, changed } = harness();
    await player.prepare(); await player.enable(); player.play(pattern(), vi.fn());
    context.state = 'suspended'; context.onstatechange?.();
    expect(sources.every((source) => source.stop.mock.calls.length === 1)).toBe(true);
    expect(changed).toHaveBeenLastCalledWith(false);
    await player.close();
  });
});
