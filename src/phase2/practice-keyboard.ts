import type { InstrumentId } from '../../contracts';
import { AD2_DRUMS, GM_DRUMS } from '../drum-mapping';
import type { LayoutV1 } from '../layout/core';
import { setupFor, updateSetup, type ControllerProfileV2, type TriggerSetup } from './core';
import type { SampleAsset } from './samples';

export type PracticeKeys = Readonly<Partial<Record<string, InstrumentId>>>;

const builtInDrums: Readonly<Partial<Record<string, InstrumentId>>> = {
  'builtin:kick': 'kick', 'builtin:snare': 'snare', 'builtin:hat': 'hihat',
};

export function assignBuiltInDrumKit(layout: LayoutV1, profile: ControllerProfileV2): ControllerProfileV2 {
  const available = layout.triggers.flatMap(trigger => {
    const setup = setupFor(profile, trigger.id);
    if (setup.sampleId || !setup.sampleEnabled || setup.volume === 0) return [];
    return [{ id: trigger.id, drum: practiceDrumFor(setup, trigger.label) }];
  });
  let next = profile;
  for (const [sample, drum] of Object.entries(builtInDrums)) {
    const matching = available.findIndex(pad => pad.drum === drum);
    const index = matching >= 0 ? matching : available.findIndex(pad => pad.drum === undefined);
    if (index < 0) continue;
    const [pad] = available.splice(index, 1);
    next = updateSetup(next, pad.id, { sampleId: sample, trim: undefined });
  }
  return next;
}

function drumFromName(name: string): InstrumentId | undefined {
  const words = name.replaceAll('_', ' ');
  const matches: InstrumentId[] = [];
  if (/\b(?:kick\d*|bass[\s-]*drum|bd\d*)\b|大鼓|底鼓/i.test(words)) matches.push('kick');
  if (/\b(?:snare\d*|side[\s-]*stick|rim[\s-]*shot|sd\d*)\b|小鼓/i.test(words)) matches.push('snare');
  if (/\b(?:hi[\s-]*hat\d*|hh\d*|hat\d*)\b|踩鈸|腳鈸/i.test(words)) matches.push('hihat');
  return matches.length === 1 ? matches[0] : undefined;
}

function drumFromNote(note: number | undefined): InstrumentId | undefined {
  return note === undefined ? undefined : AD2_DRUMS[note] ?? GM_DRUMS[note];
}

export function practiceDrumFor(setup: TriggerSetup, label: string, sampleName = ''): InstrumentId | undefined {
  if (setup.practiceInstrument) return setup.practiceInstrument === 'skip' ? undefined : setup.practiceInstrument;
  return (setup.sampleId ? builtInDrums[setup.sampleId] : undefined) ?? drumFromName(label) ?? drumFromName(sampleName)
    ?? drumFromNote(setup.midiOut?.enabled ? setup.midiOut.note : undefined) ?? drumFromNote(setup.midi?.note)
    ?? drumFromNote(setup.midiOut?.note);
}

export function getPracticeKeys(layout: LayoutV1, profile: ControllerProfileV2, samples: readonly Pick<SampleAsset, 'id' | 'name'>[]): PracticeKeys {
  if (profile.layoutId !== layout.id) return {};
  const labels = new Map(layout.triggers.map(trigger => [trigger.id, trigger.label]));
  const sampleNames = new Map(samples.map(sample => [sample.id, sample.name]));
  const keys: Record<string, InstrumentId> = {};
  for (const setup of profile.triggers) {
    const label = labels.get(setup.triggerId);
    if (!setup.keyboard || label === undefined) continue;
    const drum = practiceDrumFor(setup, label, setup.sampleId ? sampleNames.get(setup.sampleId) : undefined);
    if (drum) keys[setup.keyboard.code] = drum;
  }
  return keys;
}
