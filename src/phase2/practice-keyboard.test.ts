import { describe, expect, it } from 'vitest';
import { createDefaultLayout, renameTrigger } from '../layout/core';
import { bindKeyboard, createProfile, setupFor, updateSetup, validateProfile } from './core';
import { assignBuiltInDrumKit, getPracticeKeys } from './practice-keyboard';

it('assigns the first three pads on an empty Layout to the built-in sounds', () => {
  const layout = createDefaultLayout('test');
  const profile = createProfile(layout.id);
  const kit = assignBuiltInDrumKit(layout, profile);
  expect(kit.triggers.map(({ triggerId, sampleId }) => [triggerId, sampleId])).toEqual([
    ['default-1', 'builtin:kick'], ['default-2', 'builtin:snare'], ['default-3', 'builtin:hat'],
  ]);
  expect(profile.triggers).toEqual([]);
});

it('uses existing drum assignments for the kit without overwriting custom samples, routing or muted pads', () => {
  const layout = createDefaultLayout('test');
  let profile = updateSetup(createProfile(layout.id), 'default-1', { sampleId: 'custom' });
  profile = updateSetup(profile, 'default-2', { sampleEnabled: false });
  const midiOut = { channel: 1, note: 62, enabled: true };
  profile = updateSetup(bindKeyboard(profile, 'default-6', 'KeyA'), 'default-6', { midiOut });
  const kit = assignBuiltInDrumKit(layout, profile);
  expect(setupFor(kit, 'default-1').sampleId).toBe('custom');
  expect(setupFor(kit, 'default-2')).toEqual(setupFor(profile, 'default-2'));
  expect(setupFor(kit, 'default-6')).toMatchObject({ sampleId: 'builtin:hat', keyboard: { code: 'KeyA' }, midiOut });
});

describe('Practice keys from the controller profile', () => {
  it('reuses saved key codes with built-in drums, trigger labels and AD2 MIDI Out notes', () => {
    const layout = renameTrigger(createDefaultLayout('test'), 'default-2', 'Snare');
    let profile = createProfile(layout.id);
    profile = bindKeyboard(profile, 'default-1', 'KeyA');
    profile = bindKeyboard(profile, 'default-2', 'KeyS');
    profile = bindKeyboard(profile, 'default-3', 'ArrowRight');
    profile = updateSetup(profile, 'default-1', { sampleId: 'builtin:kick' });
    profile = updateSetup(profile, 'default-3', { midiOut: { channel: 1, note: 62, enabled: false } });
    const saved = validateProfile(JSON.parse(JSON.stringify(profile)), layout);
    expect(getPracticeKeys(layout, saved, [])).toEqual({ KeyA: 'kick', KeyS: 'snare', ArrowRight: 'hihat' });
  });

  it('preserves explicit practice roles for custom samples and skips removed or muted triggers', () => {
    const layout = createDefaultLayout('test');
    let profile = bindKeyboard(createProfile(layout.id), 'default-1', 'KeyB');
    profile = bindKeyboard(profile, 'default-2', 'KeyC');
    profile = bindKeyboard(profile, 'default-3', 'KeyD');
    profile = updateSetup(profile, 'default-1', { sampleId: 'builtin:kick', practiceInstrument: 'snare' });
    profile = updateSetup(profile, 'default-2', { sampleId: 'builtin:hat', practiceInstrument: 'skip' });
    profile = updateSetup(profile, 'default-3', { sampleId: 'custom' });
    const saved = validateProfile(JSON.parse(JSON.stringify(profile)), layout);
    const samples = [{ id: 'custom', name: 'my_hi-hat.wav' }];
    expect(getPracticeKeys(layout, saved, samples)).toEqual({ KeyB: 'snare', KeyD: 'hihat' });
    expect(getPracticeKeys({ ...layout, triggers: layout.triggers.slice(1) }, saved, samples)).toEqual({ KeyD: 'hihat' });
  });
});
