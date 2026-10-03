export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 600;
export const MIN_SIZE = 32;
export const GRID_SIZES = [8, 16, 32] as const;

export type GridSize = (typeof GRID_SIZES)[number];
export type Rect = { x: number; y: number; width: number; height: number };
export const DEFAULT_PAD_COLOR = '#b9bec8';
export type Trigger = Rect & { id: string; label: string; color: string };
export type LayoutV1 = {
  version: 1;
  id: string;
  name: string;
  canvas: { width: number; height: number };
  gridSize: GridSize;
  triggers: Trigger[];
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const integer = (value: number) => Math.round(value);

function bounded(value: number, min: number, max: number, grid: number | null): number {
  if (!grid) return clamp(integer(value), min, max);
  const low = Math.ceil(min / grid) * grid;
  const high = Math.floor(max / grid) * grid;
  if (low > high) return clamp(integer(value), min, max);
  return clamp(Math.round(value / grid) * grid, low, high);
}

export function createDefaultLayout(id: string): LayoutV1 {
  return {
    version: 1,
    id,
    name: '我的 4×4 Layout',
    canvas: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
    gridSize: 16,
    triggers: Array.from({ length: 16 }, (_, index) => ({
      id: `default-${index + 1}`,
      label: `Pad ${String(index + 1).padStart(2, '0')}`,
      color: DEFAULT_PAD_COLOR,
      x: 224 + (index % 4) * 128,
      y: 48 + Math.floor(index / 4) * 128,
      width: 112,
      height: 112,
    })),
  };
}

export function addTrigger(layout: LayoutV1, id: string): LayoutV1 {
  if (layout.triggers.some((trigger) => trigger.id === id)) throw new Error('Trigger ID 重複');
  const offset = layout.triggers.length * layout.gridSize;
  const x = 32 + (offset % (layout.canvas.width - 128));
  const y = 32 + (offset % (layout.canvas.height - 120));
  return { ...layout, triggers: [...layout.triggers, {
    id, label: `Trigger ${layout.triggers.length + 1}`, color: DEFAULT_PAD_COLOR, x, y, width: 96, height: 96,
  }] };
}

export function deleteTriggers(layout: LayoutV1, ids: readonly string[]): LayoutV1 {
  const selected = new Set(ids);
  return { ...layout, triggers: layout.triggers.filter((trigger) => !selected.has(trigger.id)) };
}

export function renameTrigger(layout: LayoutV1, id: string, label: string): LayoutV1 {
  return { ...layout, triggers: layout.triggers.map((trigger) =>
    trigger.id === id ? { ...trigger, label } : trigger) };
}

export function setTriggerColor(layout: LayoutV1, id: string, color: string): LayoutV1 {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('Pad 顏色無效');
  return { ...layout, triggers: layout.triggers.map((trigger) =>
    trigger.id === id ? { ...trigger, color: color.toLowerCase() } : trigger) };
}

export function setTriggerRect(layout: LayoutV1, id: string, change: Partial<Rect>, snap: boolean): LayoutV1 {
  const grid = snap ? layout.gridSize : null;
  return { ...layout, triggers: layout.triggers.map((trigger) => {
    if (trigger.id !== id) return trigger;
    const width = change.width === undefined ? trigger.width : bounded(change.width, MIN_SIZE, layout.canvas.width - trigger.x, grid);
    const height = change.height === undefined ? trigger.height : bounded(change.height, MIN_SIZE, layout.canvas.height - trigger.y, grid);
    const x = change.x === undefined ? trigger.x : bounded(change.x, 0, layout.canvas.width - width, grid);
    const y = change.y === undefined ? trigger.y : bounded(change.y, 0, layout.canvas.height - height, grid);
    return { ...trigger, x, y, width, height };
  }) };
}

export function moveTriggers(layout: LayoutV1, ids: readonly string[], primaryId: string, dx: number, dy: number, snap: boolean): LayoutV1 {
  const selected = layout.triggers.filter((trigger) => ids.includes(trigger.id));
  const primary = selected.find((trigger) => trigger.id === primaryId);
  if (!primary || selected.length === 0) return layout;
  const minX = Math.min(...selected.map((trigger) => trigger.x));
  const minY = Math.min(...selected.map((trigger) => trigger.y));
  const maxRight = Math.max(...selected.map((trigger) => trigger.x + trigger.width));
  const maxBottom = Math.max(...selected.map((trigger) => trigger.y + trigger.height));
  const step = snap ? layout.gridSize : 1;
  const x = clamp(Math.round(dx / step) * step, -minX, layout.canvas.width - maxRight);
  const y = clamp(Math.round(dy / step) * step, -minY, layout.canvas.height - maxBottom);
  const idSet = new Set(ids);
  return { ...layout, triggers: layout.triggers.map((trigger) =>
    idSet.has(trigger.id) ? { ...trigger, x: trigger.x + x, y: trigger.y + y } : trigger) };
}

export function triggersInRect(layout: LayoutV1, rect: Rect): string[] {
  return layout.triggers.filter((trigger) =>
    trigger.x < rect.x + rect.width && trigger.x + trigger.width > rect.x &&
    trigger.y < rect.y + rect.height && trigger.y + trigger.height > rect.y).map((trigger) => trigger.id);
}

export function pasteTriggers(layout: LayoutV1, sources: readonly Trigger[], ids: readonly string[], offset: number): LayoutV1 {
  if (sources.length !== ids.length || new Set(ids).size !== ids.length ||
    ids.some((id) => !id || layout.triggers.some((trigger) => trigger.id === id))) throw new Error('複製的 Trigger ID 無效');
  if (!sources.length) return layout;
  const minX = Math.min(...sources.map((trigger) => trigger.x));
  const minY = Math.min(...sources.map((trigger) => trigger.y));
  const maxRight = Math.max(...sources.map((trigger) => trigger.x + trigger.width));
  const maxBottom = Math.max(...sources.map((trigger) => trigger.y + trigger.height));
  const translate = (distance: number, min: number, max: number, limit: number) =>
    distance <= limit - max ? distance : -distance >= -min ? -distance : clamp(distance, -min, limit - max);
  const dx = translate(offset, minX, maxRight, layout.canvas.width);
  const dy = translate(offset, minY, maxBottom, layout.canvas.height);
  return { ...layout, triggers: [...layout.triggers, ...sources.map((trigger, index) => ({
    ...trigger, id: ids[index], x: trigger.x + dx, y: trigger.y + dy,
  }))] };
}

export function resizeTriggers(layout: LayoutV1, ids: readonly string[], change: Partial<Pick<Rect, 'width' | 'height'>>, snap: boolean): LayoutV1 {
  const selected = layout.triggers.filter((trigger) => ids.includes(trigger.id));
  if (!selected.length) return layout;
  const maxWidth = Math.min(...selected.map((trigger) => layout.canvas.width - trigger.x));
  const maxHeight = Math.min(...selected.map((trigger) => layout.canvas.height - trigger.y));
  const grid = snap ? layout.gridSize : null;
  const width = change.width === undefined ? undefined : bounded(change.width, MIN_SIZE, maxWidth, grid);
  const height = change.height === undefined ? undefined : bounded(change.height, MIN_SIZE, maxHeight, grid);
  const idSet = new Set(ids);
  return { ...layout, triggers: layout.triggers.map((trigger) =>
    idSet.has(trigger.id) ? { ...trigger, width: width ?? trigger.width, height: height ?? trigger.height } : trigger) };
}

export function autoArrange(layout: LayoutV1, ids: readonly string[]): LayoutV1 {
  const selected = ids.length ? new Set(ids) : new Set(layout.triggers.map((trigger) => trigger.id));
  const targets = layout.triggers.filter((trigger) => selected.has(trigger.id));
  if (!targets.length) return layout;
  const unselected = layout.triggers.filter((trigger) => !selected.has(trigger.id));
  const offsets = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (let start = 0; start < targets.length; start += 4) {
    const row = targets.slice(start, start + 4);
    const rowHeight = Math.max(...row.map((trigger) => trigger.height));
    let x = 0;
    for (const trigger of row) {
      offsets.set(trigger.id, { x, y });
      x += trigger.width + layout.gridSize;
    }
    y += rowHeight + layout.gridSize;
  }
  const fits = (originX: number, originY: number) => targets.every((trigger) => {
    const offset = offsets.get(trigger.id)!;
    const x = originX + offset.x;
    const y = originY + offset.y;
    if (x + trigger.width > layout.canvas.width || y + trigger.height > layout.canvas.height) return false;
    return unselected.every((other) => x + trigger.width <= other.x || other.x + other.width <= x ||
      y + trigger.height <= other.y || other.y + other.height <= y);
  });
  const preferred = ids.length
    ? { x: Math.min(...targets.map((trigger) => trigger.x)), y: Math.min(...targets.map((trigger) => trigger.y)) }
    : { x: 32, y: 32 };
  let origin = fits(preferred.x, preferred.y) ? preferred : null;
  if (!origin) {
    for (let candidateY = 0; candidateY <= layout.canvas.height && !origin; candidateY += layout.gridSize) {
      for (let candidateX = 0; candidateX <= layout.canvas.width; candidateX += layout.gridSize) {
        if (fits(candidateX, candidateY)) { origin = { x: candidateX, y: candidateY }; break; }
      }
    }
  }
  if (!origin) throw new RangeError('Auto Arrange 空間不足；請縮小 Trigger 或移開其他項目');
  const positions = new Map(targets.map((trigger) => {
    const offset = offsets.get(trigger.id)!;
    return [trigger.id, { x: origin.x + offset.x, y: origin.y + offset.y }] as const;
  }));
  return { ...layout, triggers: layout.triggers.map((trigger) =>
    positions.has(trigger.id) ? { ...trigger, ...positions.get(trigger.id)! } : trigger) };
}

export function validateLayout(value: unknown): LayoutV1 {
  if (!value || typeof value !== 'object') throw new Error('存檔不是 Layout 物件');
  const layout = value as Partial<LayoutV1>;
  if (layout.version !== 1) throw new Error('不支援的 Layout 版本');
  if (typeof layout.id !== 'string' || !layout.id || typeof layout.name !== 'string') throw new Error('Layout 識別或名稱無效');
  if (layout.canvas?.width !== CANVAS_WIDTH || layout.canvas.height !== CANVAS_HEIGHT) throw new Error('畫布尺寸無效');
  if (!GRID_SIZES.includes(layout.gridSize as GridSize)) throw new Error('格線尺寸無效');
  if (!Array.isArray(layout.triggers)) throw new Error('Trigger 清單無效');
  const ids = new Set<string>();
  for (const trigger of layout.triggers) {
    if (!trigger || typeof trigger.id !== 'string' || !trigger.id || ids.has(trigger.id) || typeof trigger.label !== 'string') {
      throw new Error('Trigger 識別或標籤無效');
    }
    ids.add(trigger.id);
    if (trigger.color !== undefined && (typeof trigger.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(trigger.color))) {
      throw new Error(`Trigger「${trigger.label}」顏色無效`);
    }
    const { x, y, width, height } = trigger;
    if (![x, y, width, height].every((number) => Number.isSafeInteger(number)) ||
      width < MIN_SIZE || height < MIN_SIZE || x < 0 || y < 0 ||
      x + width > CANVAS_WIDTH || y + height > CANVAS_HEIGHT) {
      throw new Error(`Trigger「${trigger.label}」位置或尺寸無效`);
    }
  }
  return {
    version: 1,
    id: layout.id,
    name: layout.name,
    canvas: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
    gridSize: layout.gridSize!,
    triggers: layout.triggers.map(({ id, label, color, x, y, width, height }) =>
      ({ id, label, color: color?.toLowerCase() ?? DEFAULT_PAD_COLOR, x, y, width, height })),
  };
}
