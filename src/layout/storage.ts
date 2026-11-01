import { validateLayout, type LayoutV1 } from './core';

// Stable legacy storage identifier: retain existing saved layouts, profiles and audio after the SYNQit rename.
export const LAYOUT_STORAGE_KEY = 'midid.layout.v1';

export function saveLayout(storage: Storage, layout: LayoutV1): void {
  storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(validateLayout(layout)));
}

export function loadLayout(storage: Storage): LayoutV1 | null {
  const value = storage.getItem(LAYOUT_STORAGE_KEY);
  if (value === null) return null;
  try {
    return validateLayout(JSON.parse(value) as unknown);
  } catch (error) {
    throw new Error(`存檔無法載入：${error instanceof Error ? error.message : String(error)}`);
  }
}
