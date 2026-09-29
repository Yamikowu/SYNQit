export const FIRST_PAD_NOTE = 36;
export const PAD_COUNT = 16;

export type NoteEvent = {
  kind: 'on' | 'off';
  note: number;
  channel: number;
  velocity: number;
  eventTime: number;
};

/** Event time and performance.now() share the browser's monotonic clock. */
export function parseNoteMessage(data: Uint8Array, eventTime: number): NoteEvent | null {
  if (data.length < 3) return null;
  const command = data[0] & 0xf0;
  if (command !== 0x90 && command !== 0x80) return null;
  const velocity = data[2];
  return {
    kind: command === 0x80 || velocity === 0 ? 'off' : 'on',
    note: data[1],
    channel: (data[0] & 0x0f) + 1,
    velocity,
    eventTime,
  };
}

export function padIndex(note: number): number | null {
  const index = note - FIRST_PAD_NOTE;
  return index >= 0 && index < PAD_COUNT ? index : null;
}
