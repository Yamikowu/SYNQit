import { parseMidi, type MidiData } from 'midi-file';
import type { InstrumentId, PatternEvent, PracticePattern } from '../../contracts';
import { AD2_DRUMS, AD2_NOTE_NAMES, GM_DRUMS } from '../drum-mapping';
import { INSTRUMENTS } from './validation';

export class MidiImportError extends Error {
  constructor(message: string) { super(message); this.name = 'MidiImportError'; }
}

export type SourceNote = { tick: number; track: number; channel: number; note: number; velocity: number; order: number; endTick?: number };
export type MidiSource = { key: string; track: number; channel: number; noteCount: number; trackName: string };
type Marker<T> = { tick: number; value: T };
export type MidiSummary = {
  format: 0 | 1; trackCount: number; ppq: number; sources: MidiSource[]; notes: SourceNote[];
  tempos: Marker<number>[]; timeSignatures: Marker<[number, number]>[];
};

export const SELECTION_BEATS = 16;
export const MIN_BPM = 40;
export const MAX_BPM = 200;

/** Parse PPQ Format 0/1. Tempo and time signature may live on any track. Raw bytes never leave the browser. */
export function readMidi(bytes: Uint8Array): MidiSummary {
  let data: MidiData;
  try { data = parseMidi(bytes); } catch { throw new MidiImportError('無法解析這個 MIDI 檔，請確認檔案是標準 MIDI（.mid／.midi）。'); }
  const { format, ticksPerBeat } = data.header;
  if (format === 2) throw new MidiImportError('不支援 MIDI Format 2（多段獨立序列），請改用 Format 0 或 1。');
  if (!ticksPerBeat || data.header.framesPerSecond !== undefined) throw new MidiImportError('不支援 SMPTE 時間格式，請改用以 PPQ（每拍 tick）計時的 MIDI。');
  const notes: SourceNote[] = [];
  const tempos: Marker<number>[] = [];
  const timeSignatures: Marker<[number, number]>[] = [];
  const counts = new Map<string, MidiSource>();
  let order = 0;
  data.tracks.forEach((events, track) => {
    let tick = 0;
    let trackName = '';
    const held = new Map<string, SourceNote[]>();
    for (const event of events) {
      tick += event.deltaTime;
      if (event.type === 'trackName' && !trackName) trackName = event.text.trim();
      else if (event.type === 'setTempo') tempos.push({ tick, value: 60_000_000 / event.microsecondsPerBeat });
      else if (event.type === 'timeSignature') timeSignatures.push({ tick, value: [event.numerator, event.denominator] });
      else if (event.type === 'noteOn' && event.velocity > 0) {
        const channel = event.channel + 1;
        const note = { tick, track, channel, note: event.noteNumber, velocity: event.velocity, order: order++ };
        notes.push(note);
        const pitch = `${channel}:${event.noteNumber}`;
        const pending = held.get(pitch) ?? [];
        pending.push(note);
        held.set(pitch, pending);
        const key = `${track}:${channel}`;
        const source = counts.get(key) ?? { key, track, channel, noteCount: 0, trackName };
        source.noteCount += 1;
        counts.set(key, source);
      } else if (event.type === 'noteOff' || event.type === 'noteOn') {
        const pitch = `${event.channel + 1}:${event.noteNumber}`;
        const pending = held.get(pitch);
        const note = pending?.shift();
        if (note) note.endTick = tick;
        if (!pending?.length) held.delete(pitch);
      }
    }
    for (const source of counts.values()) if (source.track === track && !source.trackName) source.trackName = trackName;
  });
  const byTick = <T extends { tick: number }>(list: T[]) => list.sort((a, b) => a.tick - b.tick);
  notes.sort((a, b) => a.tick - b.tick || a.order - b.order);
  return { format, trackCount: data.header.numTracks, ppq: ticksPerBeat, sources: [...counts.values()].sort((a, b) => a.track - b.track || a.channel - b.channel),
    notes, tempos: byTick(tempos), timeSignatures: byTick(timeSignatures) };
}

/** Value in force at `start`, and whether a different value appears inside (start, end). */
function regionOf<T>(markers: Marker<T>[], start: number, end: number, same: (a: T, b: T) => boolean) {
  let current: T | undefined;
  for (const marker of markers) if (marker.tick <= start) current = marker.value;
  let changes = false;
  let running = current;
  for (const marker of markers) {
    if (marker.tick <= start || marker.tick >= end) continue;
    if (running === undefined || !same(running, marker.value)) changes = true;
    running = marker.value;
  }
  return { current, changes };
}

export type Selection = {
  ppq: number;
  startBar: number; startBeat: number; endBeat: number;
  notes: (SourceNote & { beat: number })[];
  noteCounts: { note: number; count: number }[];
  timeSignature: 'ok' | 'assumed';
  /** Rounded integer BPM when a single fixed tempo is inside 40–200, otherwise null (user must type one). */
  suggestedBpm: number | null;
  tempoNote: string;
  blocked: string | null;
};

export function maxStartBar(summary: MidiSummary, sourceKey: string): number {
  const last = summary.notes.filter((note) => `${note.track}:${note.channel}` === sourceKey).at(-1);
  return last ? Math.floor(last.tick / summary.ppq / 4) + 1 : 1;
}

export function selectRange(summary: MidiSummary, sourceKey: string, startBar: number): Selection {
  const startBeat = 4 * (startBar - 1);
  const endBeat = startBeat + SELECTION_BEATS;
  const start = startBeat * summary.ppq;
  const end = endBeat * summary.ppq;
  const notes = summary.notes.filter((note) => `${note.track}:${note.channel}` === sourceKey && note.tick >= start && note.tick < end)
    .map((note) => ({ ...note, beat: (note.tick - start) / summary.ppq }));
  const counts = new Map<number, number>();
  for (const note of notes) counts.set(note.note, (counts.get(note.note) ?? 0) + 1);
  const ts = regionOf(summary.timeSignatures, start, end, (a, b) => a[0] === b[0] && a[1] === b[1]);
  const tempo = regionOf(summary.tempos, start, end, (a, b) => a === b);
  let blocked: string | null = null;
  if (!Number.isInteger(startBar) || startBar < 1) blocked = '起始小節必須是 1 以上的整數。';
  else if (ts.changes) blocked = '選段內拍號有變動，請改選其他區間。';
  else if (ts.current && (ts.current[0] !== 4 || ts.current[1] !== 4)) blocked = `選段拍號為 ${ts.current[0]}/${ts.current[1]}，目前只支援 4/4，請改選其他區間。`;
  else if (tempo.changes) blocked = '選段內 tempo 有變動，請改選固定速度的區間。';
  else if (notes.length === 0) blocked = '這個區間沒有選取音軌的音符，請改選起始小節或音軌。';
  let suggestedBpm: number | null = null;
  let tempoNote = '檔案沒有 tempo，請填寫 BPM。';
  if (tempo.current !== undefined) {
    const rounded = Math.round(tempo.current);
    if (rounded >= MIN_BPM && rounded <= MAX_BPM) { suggestedBpm = rounded; tempoNote = `檔案 tempo ${tempo.current.toFixed(2)} BPM，四捨五入為 ${rounded}，請確認。`; }
    else tempoNote = `檔案 tempo ${tempo.current.toFixed(2)} BPM 超出 ${MIN_BPM}–${MAX_BPM}，請填寫有效值。`;
  }
  return { ppq: summary.ppq, startBar, startBeat, endBeat, notes, noteCounts: [...counts].map(([note, count]) => ({ note, count })).sort((a, b) => a.note - b.note),
    timeSignature: ts.current ? 'ok' : 'assumed', suggestedBpm, tempoNote, blocked };
}

export type NoteMapping = Record<number, InstrumentId | 'skip' | undefined>;
export type DrumPreset = 'ad2' | 'gm';

export function defaultDrumPreset(selection: Selection): DrumPreset {
  const count = (map: typeof AD2_DRUMS) => selection.noteCounts.reduce((total, { note, count }) => total + (map[note] ? count : 0), 0);
  const ad2 = count(AD2_DRUMS);
  return ad2 > 0 && ad2 >= count(GM_DRUMS) ? 'ad2' : 'gm';
}

export function presetMapping(selection: Selection, preset: DrumPreset, overrides: NoteMapping): NoteMapping {
  const map = preset === 'ad2' ? AD2_DRUMS : GM_DRUMS;
  return Object.fromEntries(selection.noteCounts.map(({ note }) => [note, overrides[note] ?? map[note] ?? 'skip']));
}

export function presetNoteName(preset: DrumPreset, note: number): string | undefined {
  return (preset === 'ad2' ? AD2_NOTE_NAMES : GM_NAMES)[note];
}
export type SimplifyStats = { moved: number; merged: number; skipped: number; final: number };

/** Quarter-beat quantize (ties go later, max 15.75), keep velocity, dedupe same beat+drum by highest velocity then earliest source. */
export function simplify(selection: Selection, mapping: NoteMapping, bpm: number): { pattern: PracticePattern; stats: SimplifyStats } {
  let moved = 0; let skipped = 0;
  const kept = new Map<string, PatternEvent & { order: number }>();
  let candidates = 0;
  for (const note of selection.notes) {
    const target = mapping[note.note];
    if (target === 'skip' || target === undefined) { skipped += 1; continue; }
    const quarter = Math.min(Math.floor(note.beat * 4 + 0.5), SELECTION_BEATS * 4 - 1) / 4;
    if (quarter !== note.beat) moved += 1;
    candidates += 1;
    const key = `${quarter}:${target}`;
    const previous = kept.get(key);
    if (!previous || note.velocity > previous.velocity || (note.velocity === previous.velocity && note.order < previous.order)) {
      kept.set(key, { beat: quarter, instrumentId: target, velocity: note.velocity, order: note.order });
    }
  }
  const events = [...kept.values()].map(({ order: _, ...event }) => event)
    .sort((a, b) => a.beat - b.beat || INSTRUMENTS.indexOf(a.instrumentId) - INSTRUMENTS.indexOf(b.instrumentId));
  return { pattern: { version: 1, bpm, timeSignature: [4, 4], bars: 4, events },
    stats: { moved, merged: candidates - events.length, skipped, final: events.length } };
}

const GM_NAMES: Readonly<Partial<Record<number, string>>> = {
  35: 'Acoustic Bass Drum', 36: 'Bass Drum', 37: 'Side Stick', 38: 'Acoustic Snare', 39: 'Hand Clap', 40: 'Electric Snare',
  41: 'Low Floor Tom', 42: 'Closed Hi-Hat', 43: 'High Floor Tom', 44: 'Pedal Hi-Hat', 45: 'Low Tom', 46: 'Open Hi-Hat',
  47: 'Low-Mid Tom', 48: 'Hi-Mid Tom', 49: 'Crash', 50: 'High Tom', 51: 'Ride', 53: 'Ride Bell', 57: 'Crash 2', 59: 'Ride 2',
};
