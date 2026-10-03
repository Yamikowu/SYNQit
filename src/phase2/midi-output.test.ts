import { describe, expect, it, vi } from 'vitest';
import { MidiOutputRouter } from './midi-output';

function output(): MIDIOutput & { send: ReturnType<typeof vi.fn> } {
  return { id: 'virtual', state: 'connected', send: vi.fn() } as unknown as MIDIOutput & { send: ReturnType<typeof vi.fn> };
}

describe('MIDI output routing', () => {
  const setup = { channel: 2, note: 60, enabled: true };

  it('sends remapped note on/off and preserves the original velocity', () => {
    const port = output();
    const router = new MidiOutputRouter(vi.fn());
    router.arm(port);
    router.begin('key:KeyA', setup, 73);
    router.end('key:KeyA');
    expect(port.send.mock.calls).toEqual([[[0x91, 60, 73]], [[0x81, 60, 0]]]);
  });

  it('re-articulates a shared pitch and releases it only after the final source', () => {
    const port = output();
    const router = new MidiOutputRouter(vi.fn());
    router.arm(port);
    router.begin('key:KeyA', setup, 100);
    router.begin('pointer:1', setup, 80);
    router.end('key:KeyA');
    expect(router.activeCount).toBe(1);
    router.end('pointer:1');
    expect(port.send.mock.calls).toEqual([[[0x91, 60, 100]], [[0x81, 60, 0]], [[0x91, 60, 80]], [[0x81, 60, 0]]]);
  });

  it('uses the original output note after settings change and stops on panic', () => {
    const port = output();
    const router = new MidiOutputRouter(vi.fn());
    router.arm(port);
    router.begin('midi:in:1:36', setup, 127);
    router.begin('key:KeyA', { channel: 3, note: 62, enabled: true }, 100);
    router.end('midi:in:1:36');
    router.disarm();
    expect(port.send.mock.calls).toEqual([[[0x91, 60, 127]], [[0x92, 62, 100]], [[0x81, 60, 0]], [[0x82, 62, 0]]]);
    expect(router.armed).toBe(false);
  });

  it('releases only sources from a disconnected MIDI input', () => {
    const port = output();
    const router = new MidiOutputRouter(vi.fn());
    router.arm(port);
    router.begin('midi:old:1:36', setup, 110);
    router.begin('key:KeyA', { channel: 2, note: 61, enabled: true }, 100);
    router.releaseWhere('midi:old:');
    expect(router.activeCount).toBe(1);
    expect(port.send.mock.calls.at(-1)).toEqual([[0x81, 60, 0]]);
    router.end('key:KeyA');
    expect(router.activeCount).toBe(0);
  });

  it('re-articulates repeated Note On from the same source without retaining extra voices', () => {
    const port = output();
    const router = new MidiOutputRouter(vi.fn());
    router.arm(port);
    router.begin('midi:in:1:36', setup, 60);
    router.begin('midi:in:1:36', setup, 120);
    router.end('midi:in:1:36');
    expect(router.activeCount).toBe(0);
    expect(port.send.mock.calls).toEqual([[[0x91, 60, 60]], [[0x81, 60, 0]], [[0x91, 60, 120]], [[0x81, 60, 0]]]);
  });

  it('stops routing and reports a failed output independently of sample playback', () => {
    const port = output();
    const failure = vi.fn();
    const router = new MidiOutputRouter(failure);
    router.arm(port);
    port.send.mockImplementation(() => { throw new Error('port unavailable'); });
    router.begin('key:KeyA', setup, 100);
    expect(router.armed).toBe(false);
    expect(failure).toHaveBeenCalledWith('port unavailable');
  });

  it('reports that Note Off could not be delivered after an output disconnect', () => {
    const port = output();
    const failure = vi.fn();
    const router = new MidiOutputRouter(failure);
    router.arm(port);
    router.begin('key:KeyA', setup, 100);
    Object.defineProperty(port, 'state', { value: 'disconnected' });
    expect(router.disarm()).toBe(false);
    expect(router.activeCount).toBe(0);
    expect(failure).toHaveBeenCalledWith('部分 Note Off 無法送達；請在 DAW 停止殘留音符');
  });
});
