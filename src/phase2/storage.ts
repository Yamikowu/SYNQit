import { validateLayout, type LayoutV1 } from '../layout/core';
import { LAYOUT_STORAGE_KEY } from '../layout/storage';
import { migrateProfileV1, validateProfile, type ControllerProfileV2 } from './core';

// Stable legacy storage identifier: retain existing saved layouts, profiles and audio after the SYNQit rename.
export const PROFILE_STORAGE_KEY = 'midid.profile.v2';
export const LEGACY_PROFILE_STORAGE_KEY = 'midid.profile.v1';

export function saveProfile(storage: Storage, profile: ControllerProfileV2, layout: LayoutV1): void {
  storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(validateProfile(profile, layout)));
}

export function loadProfile(storage: Storage, layout: LayoutV1): ControllerProfileV2 | null {
  const current = storage.getItem(PROFILE_STORAGE_KEY);
  const raw = current ?? storage.getItem(LEGACY_PROFILE_STORAGE_KEY);
  if (raw === null) return null;
  try { return current !== null ? validateProfile(JSON.parse(raw) as unknown, layout) : migrateProfileV1(JSON.parse(raw) as unknown, layout); }
  catch (error) { throw new Error(`Profile 無法載入：${error instanceof Error ? error.message : String(error)}`); }
}

export function saveWorkspace(storage: Storage, layout: LayoutV1, profile: ControllerProfileV2): void {
  const validLayout = validateLayout(layout);
  const validProfile = validateProfile(profile, validLayout);
  const beforeLayout = storage.getItem(LAYOUT_STORAGE_KEY);
  const beforeProfile = storage.getItem(PROFILE_STORAGE_KEY);
  try {
    storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(validLayout));
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(validProfile));
  } catch (error) {
    try {
      if (beforeLayout === null) storage.removeItem(LAYOUT_STORAGE_KEY);
      else storage.setItem(LAYOUT_STORAGE_KEY, beforeLayout);
      if (beforeProfile === null) storage.removeItem(PROFILE_STORAGE_KEY);
      else storage.setItem(PROFILE_STORAGE_KEY, beforeProfile);
    } catch { throw new Error('儲存失敗，且無法還原舊存檔；請匯出或備份目前資料後再試'); }
    throw error;
  }
}
