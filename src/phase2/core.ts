import type { LayoutV1 } from '../layout/core';

export type MidiBinding = { channel: number; note: number };
export type KeyboardBinding = { code: string };
export type PlaybackMode = 'one-shot' | 'hold';
export type TriggerSetup = {
  triggerId: string;
  midi?: MidiBinding;
  keyboard?: KeyboardBinding;
  sampleId?: string;
  trim?: { startSeconds: number; endSeconds: number };
  volume: number;
  playbackMode?: PlaybackMode;
};
export type ControllerProfileV1 = {
  version: 1;
  id: string;
  name: string;
  layoutId: string;
  triggers: TriggerSetup[];
};

export function createProfile(layoutId: string): ControllerProfileV1 {
  return { version: 1, id: crypto.randomUUID(), name: '我的 Controller Profile', layoutId, triggers: [] };
}

export function setupFor(profile: ControllerProfileV1, triggerId: string): TriggerSetup {
  return profile.triggers.find((item) => item.triggerId === triggerId) ?? { triggerId, volume: 1 };
}

export function updateSetup(profile: ControllerProfileV1, triggerId: string, change: Partial<Omit<TriggerSetup, 'triggerId'>>): ControllerProfileV1 {
  const next = { ...setupFor(profile, triggerId), ...change };
  return { ...profile, triggers: [...profile.triggers.filter((item) => item.triggerId !== triggerId), next] };
}

export function midiOwner(profile: ControllerProfileV1, binding: MidiBinding): string | null {
  return profile.triggers.find((item) => item.midi?.channel === binding.channel && item.midi.note === binding.note)?.triggerId ?? null;
}

export function keyboardOwner(profile: ControllerProfileV1, code: string): string | null {
  return profile.triggers.find((item) => item.keyboard?.code === code)?.triggerId ?? null;
}

export function bindMidi(profile: ControllerProfileV1, triggerId: string, binding: MidiBinding, replace = false): ControllerProfileV1 {
  const owner = midiOwner(profile, binding);
  if (owner && owner !== triggerId && !replace) throw new Error('此 MIDI Note 已綁定其他 Trigger');
  const cleared = owner && owner !== triggerId
    ? updateSetup(profile, owner, { midi: undefined }) : profile;
  return updateSetup(cleared, triggerId, { midi: binding });
}

export function bindKeyboard(profile: ControllerProfileV1, triggerId: string, code: string, replace = false): ControllerProfileV1 {
  const owner = keyboardOwner(profile, code);
  if (owner && owner !== triggerId && !replace) throw new Error('此鍵位已綁定其他 Trigger');
  const cleared = owner && owner !== triggerId
    ? updateSetup(profile, owner, { keyboard: undefined }) : profile;
  return updateSetup(cleared, triggerId, { keyboard: { code } });
}

export function reconcileProfile(profile: ControllerProfileV1, layout: LayoutV1): ControllerProfileV1 {
  if (profile.layoutId !== layout.id) return createProfile(layout.id);
  const ids = new Set(layout.triggers.map((trigger) => trigger.id));
  return { ...profile, triggers: profile.triggers.filter((item) => ids.has(item.triggerId)) };
}

export function validateProfile(value: unknown, layout: LayoutV1): ControllerProfileV1 {
  if (!value || typeof value !== 'object') throw new Error('Profile 不是物件');
  const profile = value as Partial<ControllerProfileV1>;
  if (profile.version !== 1 || typeof profile.id !== 'string' || !profile.id ||
      typeof profile.name !== 'string' || profile.layoutId !== layout.id || !Array.isArray(profile.triggers)) {
    throw new Error('Profile 版本或 Layout 不相符');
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
    const clean: TriggerSetup = { triggerId: item.triggerId, volume: item.volume };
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
    triggers.push(clean);
  }
  return { version: 1, id: profile.id, name: profile.name, layoutId: layout.id, triggers };
}

export function isPlayableKey(event: Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat'>): boolean {
  return !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.repeat &&
    /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Arrow(Up|Down|Left|Right))$/.test(event.code);
}
