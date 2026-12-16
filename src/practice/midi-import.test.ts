import { writeMidi, type MidiData, type MidiEvent } from 'midi-file';
import { describe, expect, it } from 'vitest';
import { MidiImportError, defaultDrumPreset, maxStartBar, presetMapping, readMidi, selectRange, simplify } from './midi-import';
import { originalMidiHits, practiceMidiHits } from './rhythm-output';

const PPQ = 480;
type Spec = { tick: number; event: Omit<MidiEvent, 'deltaTime'> };
function track(specs: Spec[]): MidiEvent[] {
  let last = 0;
  const sorted = [...specs].sort((a, b) => a.tick - b.tick);
  const events = sorted.map(({ tick, event }) => { const deltaTime = tick - last; last = tick; return { ...event, deltaTime } as MidiEvent; });
  return [...events, { deltaTime: 0, meta: true, type: 'endOfTrack' }];
}
const on = (tick: number, note: number, velocity = 100, channel = 9): Spec => ({ tick, event: { type: 'noteOn', channel, noteNumber: note, velocity } as never });
const tempo = (tick: number, bpm: number): Spec => ({ tick, event: { meta: true, type: 'setTempo', microsecondsPerBeat: Math.round(60_000_000 / bpm) } as never });
const sig = (tick: number, numerator: number, denominator = 4): Spec => ({ tick, event: { meta: true, type: 'timeSignature', numerator, denominator, metronome: 24, thirtyseconds: 8 } as never });
function file(tracks: Spec[][], format: 0 | 1 = 1, header: Partial<MidiData['header']> = {}): Uint8Array {
  return new Uint8Array(writeMidi({ header: { format, numTracks: tracks.length, ticksPerBeat: PPQ, ...header }, tracks: tracks.map(track) }));
}

describe('readMidi', () => {
  it('keeps original MIDI notes, velocity and note length separately from the practice reduction', () => {
    const summary = readMidi(file([[on(60, 65, 91), { tick: 240, event: { type: 'noteOff', channel: 9, noteNumber: 65, velocity: 0 } as never }, on(480, 72, 85)]], 0));
    const selection = selectRange(summary, '0:10', 1);
    expect(originalMidiHits(selection, 120)).toEqual([
      { channel: 10, note: 65, velocity: 91, timeMs: 62.5, lengthMs: 187.5 },
      { channel: 10, note: 72, velocity: 85, timeMs: 500, lengthMs: 90 },
    ]);
    const { pattern } = simplify(selection, presetMapping(selection, 'ad2', {}), 120);
    expect(practiceMidiHits(pattern, 'ad2')).toMatchObject([{ channel: 1, note: 61, velocity: 91, timeMs: 125 }]);
  });
  it('reads PPQ, format and track/channel sources; tempo can come from another track', () => {
    const summary = readMidi(file([[tempo(0, 92.4), sig(0, 4)], [on(0, 36), on(480, 38), on(480, 42, 0)]]));
    expect(summary).toMatchObject({ format: 1, trackCount: 2, ppq: PPQ });
    expect(summary.sources).toEqual([expect.objectContaining({ key: '1:10', track: 1, channel: 10, noteCount: 2 })]);
    const selection = selectRange(summary, '1:10', 1);
    expect(selection.suggestedBpm).toBe(92);
    expect(selection.timeSignature).toBe('ok');
    expect(selection.noteCounts).toEqual([{ note: 36, count: 1 }, { note: 38, count: 1 }]);
  });

  it('rejects Format 2, SMPTE and garbage', () => {
    expect(() => readMidi(file([[on(0, 36)]], 1, { format: 2 as never }))).toThrow(/Format 2/);
    const smpte = file([[on(0, 36)]]);
    smpte[12] = 0xe7; smpte[13] = 0x28; // negative frames-per-second division
    expect(() => readMidi(smpte)).toThrow(MidiImportError);
    expect(() => readMidi(new Uint8Array([1, 2, 3]))).toThrow(/無法解析/);
  });
});

describe('selectRange', () => {
  it('takes [4(n-1), 4(n-1)+16) and flags missing time signature / tempo', () => {
    const summary = readMidi(file([[on(0, 36), on(4 * PPQ, 36), on(20 * PPQ, 36)]], 0));
    const second = selectRange(summary, summary.sources[0].key, 2);
    expect(second.notes.map((note) => note.beat)).toEqual([0]); // source beat 4 → relative 0; beat 20 is outside [4, 20)
    expect(selectRange(summary, summary.sources[0].key, 1).notes).toHaveLength(2);
    expect(second.timeSignature).toBe('assumed');
    expect(second.suggestedBpm).toBeNull();
    expect(second.tempoNote).toMatch(/沒有 tempo/);
    expect(maxStartBar(summary, summary.sources[0].key)).toBe(6);
  });

  it('blocks non-4/4 and in-range time signature or tempo changes, and leaves out-of-range BPM blank', () => {
    const key = '0:10';
    expect(selectRange(readMidi(file([[sig(0, 3), tempo(0, 100), on(0, 36)]], 0)), key, 1).blocked).toMatch(/3\/4/);
    expect(selectRange(readMidi(file([[sig(0, 4), sig(8 * PPQ, 3), on(0, 36)]], 0)), key, 1).blocked).toMatch(/拍號有變動/);
    expect(selectRange(readMidi(file([[tempo(0, 100), tempo(8 * PPQ, 120), on(0, 36)]], 0)), key, 1).blocked).toMatch(/tempo/);
    const later = readMidi(file([[tempo(0, 100), tempo(16 * PPQ, 120), on(0, 36)]], 0));
    expect(selectRange(later, key, 1).blocked).toBeNull();
    const fast = selectRange(readMidi(file([[tempo(0, 240), on(0, 36)]], 0)), key, 1);
    expect(fast.suggestedBpm).toBeNull();
    expect(fast.tempoNote).toMatch(/超出/);
  });
});

describe('simplify', () => {
  it('recognizes AD2 notes from the supplied drum map, skips unsupported drums, and preserves manual corrections', () => {
    const notes = [60, 61, 62, 63, 64, 65, 66, 67, 68, 72, 75];
    const selection = selectRange(readMidi(file([notes.map((note, index) => on(index * PPQ, note))], 0)), '0:10', 1);
    expect(defaultDrumPreset(selection)).toBe('ad2');
    expect(presetMapping(selection, 'ad2', { 72: 'hihat' })).toEqual({
      60: 'kick', 61: 'snare', 62: 'hihat', 63: 'hihat', 64: 'kick', 65: 'snare', 66: 'snare', 67: 'hihat', 68: 'skip', 72: 'hihat', 75: 'skip',
    });
    expect(simplify(selection, presetMapping(selection, 'ad2', {}), 80).stats).toMatchObject({ final: 8, skipped: 3 });
    const gm = selectRange(readMidi(file([[on(0, 36), on(PPQ, 38), on(PPQ * 2, 42)]], 0)), '0:10', 1);
    expect(defaultDrumPreset(gm)).toBe('gm');
  });
  it('quantizes to quarter beats (ties later, max 15.75), merges by velocity then source order, and counts stats', () => {
    const summary = readMidi(file([[
      on(0, 36, 80), on(60, 42, 50), // 0.125 beat → tie goes later to 0.25
      on(100, 38, 90), on(120, 38, 90), // both 0.25 snare; equal velocity → earlier source kept
      on(480, 36, 60), on(490, 35, 110), // both kick at beat 1; louder wins
      on(15 * PPQ + 450, 42, 70), // 15.9375 → clamped 15.75
      on(2 * PPQ, 49, 100), // skipped crash
    ]], 0));
    const selection = selectRange(summary, '0:10', 1);
    const { pattern, stats } = simplify(selection, { 35: 'kick', 36: 'kick', 38: 'snare', 42: 'hihat', 49: 'skip' }, 96);
    expect(pattern.events).toEqual([
      { beat: 0, instrumentId: 'kick', velocity: 80 },
      { beat: 0.25, instrumentId: 'snare', velocity: 90 },
      { beat: 0.25, instrumentId: 'hihat', velocity: 50 },
      { beat: 1, instrumentId: 'kick', velocity: 110 },
      { beat: 15.75, instrumentId: 'hihat', velocity: 70 },
    ]);
    expect(pattern).toMatchObject({ version: 1, bpm: 96, bars: 4, timeSignature: [4, 4] });
    expect(stats).toEqual({ moved: 4, merged: 2, skipped: 1, final: 5 });
  });

  it('returns an empty pattern when everything is skipped', () => {
    const summary = readMidi(file([[on(0, 36)]], 0));
    expect(simplify(selectRange(summary, '0:10', 1), { 36: 'skip' }, 100).stats).toEqual({ moved: 0, merged: 0, skipped: 1, final: 0 });
  });
});
