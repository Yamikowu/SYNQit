import { describe, expect, it } from 'vitest';
import { createDefaultLayout } from '../layout/core';
import {
  bindKeyboard, bindMidi, createProfile, isPlayableKey, keyboardOwner, midiOwner,
  profileOutputMode, reconcileProfile, updateSetup, validateProfile,
} from './core';
import { LEGACY_PROFILE_STORAGE_KEY, PROFILE_STORAGE_KEY, loadProfile, saveWorkspace } from './storage';
import { LAYOUT_STORAGE_KEY, loadLayout } from '../layout/storage';

it('uses legacy enabled MIDI output as the workspace default and saves an explicit mode', () => {
  const layout = createDefaultLayout('output-layout');
  const storage = memoryStorage();
  const profile = createProfile(layout.id);
  const legacy = updateSetup(profile, layout.triggers[0].id, { sampleId: 'builtin:kick', midiOut: { enabled: true, channel: 1, note: 64 } });
  expect(profileOutputMode(profile)).toBe('sample');
  expect(profileOutputMode(legacy)).toBe('midi');
  saveWorkspace(storage, layout, { ...legacy, outputMode: 'sample' });
  const loaded = loadProfile(storage, layout)!;
  expect(profileOutputMode(loaded)).toBe('sample');
  expect(loaded.triggers[0].midiOut?.note).toBe(64);
  expect(loaded.triggers[0].sampleId).toBe('builtin:kick');
});

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe('Phase 2 Mapping / Profile', () => {
  const layout = createDefaultLayout('layout-test');
  const first = layout.triggers[0].id;
  const second = layout.triggers[1].id;

  it('binds by stable trigger ID and handles conflicts without changing the old owner until replacement', () => {
    const original = bindMidi(createProfile(layout.id), first, { channel: 10, note: 36 });
    expect(midiOwner(original, { channel: 10, note: 36 })).toBe(first);
    expect(() => bindMidi(original, second, { channel: 10, note: 36 })).toThrow();
    expect(midiOwner(original, { channel: 10, note: 36 })).toBe(first);
    const replaced = bindMidi(original, second, { channel: 10, note: 36 }, true);
    expect(midiOwner(replaced, { channel: 10, note: 36 })).toBe(second);
    expect(midiOwner(replaced, { channel: 1, note: 36 })).toBeNull();
  });

  it('separates keyboard mapping and ignores modified or repeated keys', () => {
    const original = bindKeyboard(createProfile(layout.id), first, 'KeyA');
    expect(keyboardOwner(original, 'KeyA')).toBe(first);
    expect(() => bindKeyboard(original, second, 'KeyA')).toThrow();
    expect(keyboardOwner(bindKeyboard(original, second, 'KeyA', true), 'KeyA')).toBe(second);
    expect(isPlayableKey({ code: 'KeyA', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false })).toBe(true);
    expect(isPlayableKey({ code: 'KeyA', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: true })).toBe(false);
    expect(isPlayableKey({ code: 'Escape', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false })).toBe(false);
  });

  it('rejects corrupt references, duplicate mappings and invalid Sample settings', () => {
    const valid = updateSetup(createProfile(layout.id), first, { sampleId: 'builtin:kick', volume: 0.5, trim: { startSeconds: 0, endSeconds: 0.2 } });
    expect(validateProfile(valid, layout).triggers[0].sampleId).toBe('builtin:kick');
    expect(() => validateProfile({ ...valid, layoutId: 'other' }, layout)).toThrow();
    expect(() => validateProfile({ ...valid, triggers: [...valid.triggers, { triggerId: 'missing', volume: 1 }] }, layout)).toThrow();
    expect(() => validateProfile({ ...valid, triggers: [{ ...valid.triggers[0], volume: 2 }] }, layout)).toThrow();
    expect(() => validateProfile({ ...valid, triggers: [{ ...valid.triggers[0], trim: { startSeconds: 2, endSeconds: 1 } }] }, layout)).toThrow();
    expect(validateProfile(updateSetup(valid, first, { playbackMode: 'hold' }), layout).triggers[0].playbackMode).toBe('hold');
    expect(() => validateProfile({ ...valid, triggers: [{ ...valid.triggers[0], playbackMode: 'unknown' }] }, layout)).toThrow();
    expect(() => validateProfile({ ...valid, triggers: [{ ...valid.triggers[0], midiOut: { channel: 17, note: 60, enabled: true } }] }, layout)).toThrow();
    expect(validateProfile(updateSetup(valid, first, { midiOut: { channel: 2, note: 60, enabled: true }, sampleEnabled: false }), layout).triggers[0].sampleEnabled).toBe(false);
  });

  it('removes deleted trigger setup and persists layout/profile together', () => {
    const profile = bindMidi(createProfile(layout.id), first, { channel: 1, note: 40 });
    const storage = memoryStorage();
    saveWorkspace(storage, layout, profile);
    expect(loadLayout(storage)?.id).toBe(layout.id);
    expect(loadProfile(storage, layout)?.triggers[0].midi?.note).toBe(40);
    expect(reconcileProfile(profile, { ...layout, triggers: layout.triggers.slice(1) }).triggers).toHaveLength(0);
  });

  it('restores the old Layout when the second storage write fails', () => {
    const storage = memoryStorage();
    const old = createDefaultLayout('old-layout');
    storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(old));
    const originalSet = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key === PROFILE_STORAGE_KEY) throw new Error('quota');
      originalSet(key, value);
    };
    expect(() => saveWorkspace(storage, layout, createProfile(layout.id))).toThrow();
    expect(loadLayout(storage)?.id).toBe(old.id);
  });

  it('migrates a V1 profile without changing its bindings or sample settings', () => {
    const storage = memoryStorage();
    storage.setItem(LEGACY_PROFILE_STORAGE_KEY, JSON.stringify({ version: 1, id: 'old-profile', name: 'Legacy', layoutId: layout.id,
      triggers: [{ triggerId: first, midi: { channel: 10, note: 36 }, sampleId: 'builtin:kick', volume: 0.5,
        playbackMode: 'hold', trim: { startSeconds: 0, endSeconds: 0.2 } }] }));
    const migrated = loadProfile(storage, layout);
    expect(migrated).toMatchObject({ version: 2, id: 'old-profile', triggers: [{ triggerId: first, sampleEnabled: true,
      midi: { channel: 10, note: 36 }, sampleId: 'builtin:kick', playbackMode: 'hold' }] });
    expect(storage.getItem(LEGACY_PROFILE_STORAGE_KEY)).not.toBeNull();
    expect(storage.getItem(PROFILE_STORAGE_KEY)).toBeNull();
    saveWorkspace(storage, layout, migrated!);
    expect(loadProfile(storage, layout)).toEqual(migrated);
  });
});
