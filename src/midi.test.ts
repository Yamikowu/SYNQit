import { describe, expect, it } from 'vitest';
import { padIndex, parseNoteMessage } from './midi';

describe('MIDI note parsing', () => {
  it('retains note, channel, velocity, and browser event time', () => {
    expect(parseNoteMessage(new Uint8Array([0x9f, 51, 103]), 12.5)).toEqual({
      kind: 'on', note: 51, channel: 16, velocity: 103, eventTime: 12.5,
    });
  });
  it('treats note-on velocity zero and note-off as releases', () => {
    expect(parseNoteMessage(new Uint8Array([0x90, 36, 0]), 1)?.kind).toBe('off');
    expect(parseNoteMessage(new Uint8Array([0x80, 36, 64]), 1)?.kind).toBe('off');
  });
  it('ignores unrelated and incomplete messages', () => {
    expect(parseNoteMessage(new Uint8Array([0xb0, 36, 127]), 1)).toBeNull();
    expect(parseNoteMessage(new Uint8Array([0x90, 36]), 1)).toBeNull();
    expect(parseNoteMessage(new Uint8Array([0xf8]), 1)).toBeNull();
  });
  it('maps exactly sixteen fixed pads', () => {
    expect(padIndex(35)).toBeNull();
    expect(padIndex(36)).toBe(0);
    expect(padIndex(51)).toBe(15);
    expect(padIndex(52)).toBeNull();
  });
});
