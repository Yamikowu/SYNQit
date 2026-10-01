import { describe, expect, it } from 'vitest';
import {
  addTrigger, autoArrange, createDefaultLayout, deleteTriggers, moveTriggers,
  renameTrigger, setTriggerRect, validateLayout,
} from './core';
import { LAYOUT_STORAGE_KEY, loadLayout, saveLayout } from './storage';

const makeLayout = () => createDefaultLayout('layout-1');

describe('Layout Core', () => {
  it('keeps stable IDs and geometry through add, rename, and delete', () => {
    const added = addTrigger(makeLayout(), 'new-trigger');
    const renamed = renameTrigger(added, 'new-trigger', 'Kick');
    expect(renamed.triggers.at(-1)).toMatchObject({ id: 'new-trigger', label: 'Kick', width: 96, height: 80 });
    expect(() => addTrigger(renamed, 'new-trigger')).toThrow('重複');
    expect(deleteTriggers(renamed, ['new-trigger']).triggers).toEqual(makeLayout().triggers);
  });

  it('snaps movement while preserving relative positions and canvas bounds', () => {
    const layout = makeLayout();
    const moved = moveTriggers(layout, ['default-1', 'default-2'], 'default-1', 19, 17, true);
    expect(moved.triggers[0]).toMatchObject({ x: 208, y: 96 });
    expect(moved.triggers[1].x - moved.triggers[0].x).toBe(144);
    const edge = moveTriggers(layout, ['default-1', 'default-2'], 'default-1', 2000, 2000, true);
    expect(edge.triggers[1].x + edge.triggers[1].width).toBeLessThanOrEqual(960);
    expect(edge.triggers[0].y + edge.triggers[0].height).toBeLessThanOrEqual(600);
    expect(moveTriggers(layout, ['default-1'], 'default-1', 7, 0, false).triggers[0].x).toBe(199);
  });

  it('clamps resize and does not alter a free-sized trigger when moving with snap', () => {
    const layout = makeLayout();
    const free = setTriggerRect(layout, 'default-1', { width: 77 }, false);
    expect(setTriggerRect(free, 'default-1', { x: 235 }, true).triggers[0]).toMatchObject({ x: 240, width: 77 });
    expect(setTriggerRect(layout, 'default-1', { width: 1, height: 2000 }, true).triggers[0]).toMatchObject({ width: 32, height: 512 });
  });

  it('arranges selected triggers in order without changing their IDs or sizes', () => {
    const layout = makeLayout();
    const arranged = autoArrange(layout, []);
    expect(arranged.triggers[0]).toMatchObject({ id: 'default-1', x: 32, y: 32, width: 112, height: 80 });
    expect(arranged.triggers[4]).toMatchObject({ id: 'default-5', x: 32, y: 128 });
    expect(arranged.triggers.map((trigger) => trigger.id)).toEqual(layout.triggers.map((trigger) => trigger.id));
    const selected = autoArrange(layout, ['default-1', 'default-3']);
    expect(selected.triggers[1]).toEqual(layout.triggers[1]);
    expect(selected.triggers[2].x).toBe(selected.triggers[0].x + selected.triggers[0].width + layout.gridSize);
    for (const target of [selected.triggers[0], selected.triggers[2]]) {
      for (const other of selected.triggers.filter((trigger) => trigger.id !== target.id)) {
        expect(target.x + target.width <= other.x || other.x + other.width <= target.x ||
          target.y + target.height <= other.y || other.y + other.height <= target.y).toBe(true);
      }
    }
  });

  it('rejects an arrangement that cannot fit without changing the original', () => {
    let layout = setTriggerRect(makeLayout(), 'default-1', { x: 0 }, false);
    layout = setTriggerRect(layout, 'default-1', { width: 960 }, false);
    layout = setTriggerRect(layout, 'default-2', { x: 0 }, false);
    layout = setTriggerRect(layout, 'default-2', { width: 960 }, false);
    expect(() => autoArrange(layout, ['default-1', 'default-2'])).toThrow('空間不足');
    expect(layout.triggers[0].width).toBe(960);
  });

  it('validates storage and removes fields outside the Layout schema', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    } as Storage;
    expect(loadLayout(storage)).toBeNull();
    const layout = makeLayout();
    saveLayout(storage, layout);
    expect(loadLayout(storage)).toEqual(layout);
    values.set(LAYOUT_STORAGE_KEY, '{broken');
    expect(() => loadLayout(storage)).toThrow('存檔無法載入');
    expect(() => validateLayout({ ...layout, version: 2 })).toThrow('版本');
    expect(() => validateLayout({ ...layout, triggers: [layout.triggers[0], layout.triggers[0]] })).toThrow('識別');
    expect(() => validateLayout({ ...layout, triggers: [{ ...layout.triggers[0], width: NaN }] })).toThrow('尺寸');
    const extra = validateLayout({ ...layout, note: 36, triggers: [{ ...layout.triggers[0], sample: 'x.wav' }] });
    expect(extra).not.toHaveProperty('note');
    expect(extra.triggers[0]).not.toHaveProperty('sample');
  });
});
