import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerformancePlayer } from './player';

afterEach(() => vi.unstubAllGlobals());

describe('held Sample playback', () => {
  it('starts at the trim range and fades to a stop only once on release', async () => {
    const start = vi.fn();
    const stop = vi.fn();
    const setValueAtTime = vi.fn();
    const linearRampToValueAtTime = vi.fn();
    const gain = { gain: { value: 1, setValueAtTime, linearRampToValueAtTime }, connect: vi.fn(), disconnect: vi.fn() };
    const source = { buffer: null, onended: null, connect: vi.fn(() => gain), disconnect: vi.fn(), start, stop };
    class FakeContext {
      state = 'suspended';
      currentTime = 2;
      destination = {};
      createBufferSource() { return source; }
      createGain() { return gain; }
      async resume() { this.state = 'running'; }
      async close() { this.state = 'closed'; }
    }
    vi.stubGlobal('AudioContext', FakeContext);
    const player = new PerformancePlayer();
    await player.enable();
    (player as unknown as { buffers: Map<string, AudioBuffer> }).buffers.set('sample', { duration: 1 } as AudioBuffer);
    const voice = player.play({ triggerId: 'pad', sampleId: 'sample', sampleEnabled: true, volume: 0.8,
      playbackMode: 'hold', trim: { startSeconds: 0.2, endSeconds: 0.8 } }, 100);
    expect(start).toHaveBeenCalledWith(0, 0.2, 0.6000000000000001);
    voice?.stop();
    voice?.stop();
    expect(setValueAtTime).toHaveBeenCalledTimes(1);
    expect(linearRampToValueAtTime).toHaveBeenCalledWith(0, 2.006);
    expect(stop).toHaveBeenCalledOnce();
    await player.close();
  });
});
