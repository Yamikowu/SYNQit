import type { InstrumentId, PracticePattern } from '../../contracts';
import type { TimedMidiHit } from '../output/useWorkspaceOutput';
import type { MidiOutSetup } from '../phase2/core';
import type { DrumPreset, Selection } from './midi-import';

const presets = {
  ad2: { channel: 1, notes: { kick: 64, snare: 61, hihat: 62 } },
  gm: { channel: 10, notes: { kick: 36, snare: 38, hihat: 42 } },
} as const;

export function drumTarget(drum: InstrumentId, preset: DrumPreset, configured?: MidiOutSetup): MidiOutSetup {
  if (configured?.enabled) return configured;
  const { channel, notes } = presets[preset];
  return { channel, note: notes[drum], enabled: true };
}

export function practiceMidiHits(pattern: PracticePattern, preset: DrumPreset, getOutput?: (drum: InstrumentId) => MidiOutSetup | undefined): TimedMidiHit[] {
  return pattern.events.map(event => ({
    ...drumTarget(event.instrumentId, preset, getOutput?.(event.instrumentId)),
    velocity: event.velocity, timeMs: event.beat * 60000 / pattern.bpm, lengthMs: 90,
  }));
}

export function originalMidiHits(selection: Selection, bpm: number): TimedMidiHit[] {
  const beatMs = 60000 / bpm;
  return selection.notes.map(note => ({
    channel: note.channel, note: note.note, velocity: note.velocity, timeMs: note.beat * beatMs,
    lengthMs: note.endTick === undefined ? 90 : Math.max(1, (note.endTick - note.tick) * beatMs / selection.ppq),
  }));
}
