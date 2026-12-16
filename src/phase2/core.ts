import type { LayoutV1 } from '../layout/core';
import type { InstrumentId } from '../../contracts';

export type MidiBinding = { channel: number; note: number };
export type KeyboardBinding = { code: string };
export type PlaybackMode = 'one-shot' | 'hold';
export type MidiOutSetup = { channel: number; note: number; enabled: boolean };
export type OutputMode = 'sample' | 'midi';
export type TriggerSetup = {
  triggerId: string;
  midi?: MidiBinding;
  keyboard?: KeyboardBinding;
  practiceInstrument?: InstrumentId | 'skip';
  sampleId?: string;
  trim?: { startSeconds: number; endSeconds: number };
  volume: number;
  playbackMode?: PlaybackMode;
  sampleEnabled: boolean;
  midiOut?: MidiOutSetup;
};
export type ControllerProfileV2 = {
  version: 2;
  id: string;
  name: string;
  layoutId: string;
  triggers: TriggerSetup[];
  outputMode?: OutputMode;
};

export function profileOutputMode(profile: ControllerProfileV2 | null): OutputMode {
  return profile?.outputMode ?? (profile?.triggers.some(trigger => trigger.midiOut?.enabled) ? 'midi' : 'sample');
}

export function createProfile(layoutId: string): ControllerProfileV2 {
  return { version: 2, id: crypto.randomUUID(), name: '我的 Controller Profile', layoutId, triggers: [] };
}

export function setupFor(profile: ControllerProfileV2, triggerId: string): TriggerSetup {
  return profile.triggers.find((item) => item.triggerId === triggerId) ?? { triggerId, volume: 1, sampleEnabled: true };
}

export function updateSetup(profile: ControllerProfileV2, triggerId: string, change: Partial<Omit<TriggerSetup, 'triggerId'>>): ControllerProfileV2 {
  const next = { ...setupFor(profile, triggerId), ...change };
  return { ...profile, triggers: [...profile.triggers.filter((item) => item.triggerId !== triggerId), next] };
}

export function midiOwner(profile: ControllerProfileV2, binding: MidiBinding): string | null {
  return profile.triggers.find((item) => item.midi?.channel === binding.channel && item.midi.note === binding.note)?.triggerId ?? null;
}

export function keyboardOwner(profile: ControllerProfileV2, code: string): string | null {
  return profile.triggers.find((item) => item.keyboard?.code === code)?.triggerId ?? null;
}

export function bindMidi(profile: ControllerProfileV2, triggerId: string, binding: MidiBinding, replace = false): ControllerProfileV2 {
  const owner = midiOwner(profile, binding);
  if (owner && owner !== triggerId && !replace) throw new Error('此 MIDI Note 已綁定其他 Trigger');
  const cleared = owner && owner !== triggerId
    ? updateSetup(profile, owner, { midi: undefined }) : profile;
  return updateSetup(cleared, triggerId, { midi: binding });
}

export function bindKeyboard(profile: ControllerProfileV2, triggerId: string, code: string, replace = false): ControllerProfileV2 {
  const owner = keyboardOwner(profile, code);
  if (owner && owner !== triggerId && !replace) throw new Error('此鍵位已綁定其他 Trigger');
  const cleared = owner && owner !== triggerId
    ? updateSetup(profile, owner, { keyboard: undefined }) : profile;
  return updateSetup(cleared, triggerId, { keyboard: { code } });
}

export function reconcileProfile(profile: ControllerProfileV2, layout: LayoutV1): ControllerProfileV2 {
  if (profile.layoutId !== layout.id) return createProfile(layout.id);
  const ids = new Set(layout.triggers.map((trigger) => trigger.id));
  return { ...profile, triggers: profile.triggers.filter((item) => ids.has(item.triggerId)) };
}

export function validateProfile(value: unknown, layout: LayoutV1): ControllerProfileV2 {
  if (!value || typeof value !== 'object') throw new Error('Profile 不是物件');
  const profile = value as Partial<ControllerProfileV2>;
  if (profile.version !== 2 || typeof profile.id !== 'string' || !profile.id ||
      typeof profile.name !== 'string' || profile.layoutId !== layout.id || !Array.isArray(profile.triggers)) {
    throw new Error('Profile 版本或 Layout 不相符');
  }
  if (profile.outputMode !== undefined && profile.outputMode !== 'sample' && profile.outputMode !== 'midi') {
    throw new Error('工作空間輸出設定無效');
  }
  const validIds = new Set(layout.triggers.map((trigger) => trigger.id));
  const seenIds = new Set<string>();
  const seenMidi = new Set<string>();
  const seenKeys = new Set<string>();
  const triggers: TriggerSetup[] = [];
  for (const item of profile.triggers) {
    if (!item || typeof item.triggerId !== 'string' || !validIds.has(item.triggerId) || seenIds.has(item.triggerId)) {
      throw new Error('Profile 的 Trigger 參照無效');
    }
    seenIds.add(item.triggerId);
    if (typeof item.volume !== 'number' || !Number.isFinite(item.volume) || item.volume < 0 || item.volume > 1) {
      throw new Error('Sample 音量無效');
    }
    if (typeof item.sampleEnabled !== 'boolean') throw new Error('Sample 啟用設定無效');
    const clean: TriggerSetup = { triggerId: item.triggerId, volume: item.volume, sampleEnabled: item.sampleEnabled };
    if (item.playbackMode !== undefined) {
      if (item.playbackMode !== 'one-shot' && item.playbackMode !== 'hold') {
        throw new Error('播放方式無效');
      }
      clean.playbackMode = item.playbackMode;
    }
    if (item.midi !== undefined) {
      const { channel, note } = item.midi;
      if (!Number.isInteger(channel) || channel < 1 || channel > 16 || !Number.isInteger(note) || note < 0 || note > 127) {
        throw new Error('MIDI 綁定無效');
      }
      const key = `${channel}:${note}`;
      if (seenMidi.has(key)) throw new Error('MIDI 綁定重複');
      seenMidi.add(key);
      clean.midi = { channel, note };
    }
    if (item.keyboard !== undefined) {
      if (typeof item.keyboard.code !== 'string' || !item.keyboard.code || seenKeys.has(item.keyboard.code)) {
        throw new Error('鍵盤綁定無效或重複');
      }
      seenKeys.add(item.keyboard.code);
      clean.keyboard = { code: item.keyboard.code };
    }
    if (item.practiceInstrument !== undefined) {
      if (!['kick', 'snare', 'hihat', 'skip'].includes(item.practiceInstrument)) throw new Error('練習鼓件設定無效');
      clean.practiceInstrument = item.practiceInstrument;
    }
    if (item.sampleId !== undefined) {
      if (typeof item.sampleId !== 'string' || !item.sampleId) throw new Error('Sample ID 無效');
      clean.sampleId = item.sampleId;
    }
    if (item.trim !== undefined) {
      const { startSeconds, endSeconds } = item.trim;
      if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || startSeconds < 0 || endSeconds <= startSeconds) {
        throw new Error('Sample Trim 無效');
      }
      clean.trim = { startSeconds, endSeconds };
    }
    if (item.midiOut !== undefined) {
      const { channel, note, enabled } = item.midiOut;
      if (!Number.isInteger(channel) || channel < 1 || channel > 16 || !Number.isInteger(note) || note < 0 || note > 127 || typeof enabled !== 'boolean') {
        throw new Error('MIDI Out 設定無效');
      }
      clean.midiOut = { channel, note, enabled };
    }
    triggers.push(clean);
  }
  return { version: 2, id: profile.id, name: profile.name, layoutId: layout.id, triggers,
    ...(profile.outputMode === undefined ? {} : { outputMode: profile.outputMode }) };
}

export function migrateProfileV1(value: unknown, layout: LayoutV1): ControllerProfileV2 {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) {
    throw new Error('舊 Profile 版本無效');
  }
  const legacy = value as { version: 1; triggers?: unknown };
  if (!Array.isArray(legacy.triggers)) throw new Error('舊 Profile 的 Trigger 無效');
  return validateProfile({ ...legacy, version: 2,
    triggers: legacy.triggers.map((item: unknown) => ({ ...(item as object), sampleEnabled: true, midiOut: undefined }))
  }, layout);
}

export function isPlayableKey(event: Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat'>): boolean {
  return !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.repeat &&
    /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Arrow(Up|Down|Left|Right))$/.test(event.code);
}
