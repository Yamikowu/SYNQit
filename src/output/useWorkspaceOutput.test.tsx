// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useWorkspaceOutput } from './useWorkspaceOutput';

it('keeps the selected port across mode changes and releases MIDI without sending the rest of the preview', async () => {
  const port = { id: 'ad2', name: 'AD2', state: 'connected', open: vi.fn(async () => {}), send: vi.fn() };
  const access = Object.assign(new EventTarget(), { outputs: new Map([[port.id, port]]) });
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'requestMIDIAccess');
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => access });
  vi.useFakeTimers();
  const { result, unmount } = renderHook(() => useWorkspaceOutput('midi'));
  try {
    await act(async () => { await result.current.connect(); await result.current.selectPort(port.id); });
    const first = { channel: 2, note: 65, velocity: 88, timeMs: 0, lengthMs: 400 };
    act(() => { result.current.play([first, { ...first, timeMs: 800, note: 72 }], 1500); vi.advanceTimersByTime(50); });
    expect(result.current.previewing).toBe(true);
    expect(port.send.mock.calls).toEqual([[[0x91, 65, 88]]]);
    act(() => { result.current.changeMode('sample'); vi.runAllTimers(); });
    expect(result.current.previewing).toBe(false);
    expect(result.current.selected?.id).toBe('ad2');
    expect(port.send.mock.calls).toEqual([[[0x91, 65, 88]], [[0x81, 65, 0]]]);
    act(() => result.current.pulse({ channel: 2, note: 64, enabled: true }, 90));
    expect(port.send).toHaveBeenCalledTimes(2);
    act(() => result.current.changeMode('midi'));
    act(() => { result.current.pulse({ channel: 2, note: 64, enabled: true }, 90); vi.runAllTimers(); });
    expect(port.send.mock.calls.slice(2)).toEqual([[[0x91, 64, 90]], [[0x81, 64, 0]]]);
  } finally {
    unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (descriptor) Object.defineProperty(navigator, 'requestMIDIAccess', descriptor);
    else Reflect.deleteProperty(navigator, 'requestMIDIAccess');
  }
});
