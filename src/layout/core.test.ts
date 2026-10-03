import { describe, expect, it } from 'vitest';
import {
  addTrigger, autoArrange, createDefaultLayout, deleteTriggers, moveTriggers, pasteTriggers,
  renameTrigger, resizeTriggers, setTriggerColor, setTriggerRect, triggersInRect, validateLayout, DEFAULT_PAD_COLOR,
} from './core';
import { LAYOUT_STORAGE_KEY, loadLayout, saveLayout } from './storage';

const makeLayout = () => createDefaultLayout('layout-1');

describe('Layout Core', () => {
  it('keeps stable IDs and geometry through add, rename, and delete', () => {
    const added = addTrigger(makeLayout(), 'new-trigger');
    const renamed = renameTrigger(added, 'new-trigger', 'Kick');
    expect(renamed.triggers.at(-1)).toMatchObject({ id: 'new-trigger', label: 'Kick', color: DEFAULT_PAD_COLOR, width: 96, height: 96 });
    expect(() => addTrigger(renamed, 'new-trigger')).toThrow('重複');
    expect(deleteTriggers(renamed, ['new-trigger']).triggers).toEqual(makeLayout().triggers);
  });

  it('snaps movement while preserving relative positions and canvas bounds', () => {
    const layout = makeLayout();
    const moved = moveTriggers(layout, ['default-1', 'default-2'], 'default-1', 19, 17, true);
    expect(moved.triggers[0]).toMatchObject({ x: 240, y: 64 });
    expect(moved.triggers[1].x - moved.triggers[0].x).toBe(128);
    const edge = moveTriggers(layout, ['default-1', 'default-2'], 'default-1', 2000, 2000, true);
    expect(edge.triggers[1].x + edge.triggers[1].width).toBeLessThanOrEqual(960);
    expect(edge.triggers[0].y + edge.triggers[0].height).toBeLessThanOrEqual(600);
    expect(moveTriggers(layout, ['default-1'], 'default-1', 7, 0, false).triggers[0].x).toBe(231);
  });

  it('clamps resize and does not alter a free-sized trigger when moving with snap', () => {
    const layout = makeLayout();
    const free = setTriggerRect(layout, 'default-1', { width: 77 }, false);
    expect(setTriggerRect(free, 'default-1', { x: 235 }, true).triggers[0]).toMatchObject({ x: 240, width: 77 });
    expect(setTriggerRect(layout, 'default-1', { width: 1, height: 2000 }, true).triggers[0]).toMatchObject({ width: 32, height: 544 });
  });

  it('returns an off-grid pad to its exact origin after a snapped drag', () => {
    const layout = setTriggerRect(makeLayout(), 'default-1', { x: 235, y: 53 }, false);
    const moved = moveTriggers(layout, ['default-1'], 'default-1', 18, 18, true);
    expect(moved.triggers[0]).toMatchObject({ x: 251, y: 69 });
    const returned = moveTriggers(layout, ['default-1'], 'default-1', 0, 0, true);
    expect(returned.triggers[0]).toMatchObject({ x: 235, y: 53 });
  });

  it('selects intersecting pads and pastes copies with new IDs and original colors', () => {
    const layout = setTriggerColor(makeLayout(), 'default-1', '#ee5588');
    expect(triggersInRect(layout, { x: 220, y: 40, width: 130, height: 130 })).toEqual(['default-1']);
    const pasted = pasteTriggers(layout, layout.triggers.slice(0, 2), ['copy-1', 'copy-2'], 16);
    expect(pasted.triggers.slice(-2).map((trigger) => trigger.id)).toEqual(['copy-1', 'copy-2']);
    expect(pasted.triggers.at(-2)).toMatchObject({ x: 240, y: 64, color: '#ee5588' });
    expect(() => validateLayout(pasted)).not.toThrow();
    expect(() => pasteTriggers(layout, layout.triggers.slice(0, 1), ['default-1'], 16)).toThrow('ID');
  });

  it('applies one shared size to a multi-selection within canvas bounds', () => {
    const layout = makeLayout();
    const resized = resizeTriggers(layout, ['default-1', 'default-2'], { width: 150, height: 150 }, true);
    expect(resized.triggers.slice(0, 2).map(({ width, height }) => [width, height])).toEqual([[144, 144], [144, 144]]);
    expect(resized.triggers[2]).toEqual(layout.triggers[2]);
    const edge = setTriggerRect(layout, 'default-1', { x: 900 }, false);
    const bounded = resizeTriggers(edge, ['default-1', 'default-2'], { width: 200 }, true);
    expect(bounded.triggers[0].width).toBe(bounded.triggers[1].width);
    expect(bounded.triggers[0].x + bounded.triggers[0].width).toBeLessThanOrEqual(960);
  });

  it('arranges selected triggers in order without changing their IDs or sizes', () => {
    const layout = makeLayout();
    const arranged = autoArrange(layout, []);
    expect(arranged.triggers[0]).toMatchObject({ id: 'default-1', x: 32, y: 32, width: 112, height: 112 });
    expect(arranged.triggers[4]).toMatchObject({ id: 'default-5', x: 32, y: 160 });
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

  it('persists a pad color and gives older layouts a neutral default', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    } as Storage;
    const colored = setTriggerColor(makeLayout(), 'default-1', '#FF33AA');
    saveLayout(storage, colored);
    expect(loadLayout(storage)?.triggers[0].color).toBe('#ff33aa');
    const old = makeLayout();
    values.set(LAYOUT_STORAGE_KEY, JSON.stringify({ ...old, triggers: old.triggers.map(({ color: _color, ...trigger }) => trigger) }));
    expect(loadLayout(storage)?.triggers[0].color).toBe(DEFAULT_PAD_COLOR);
    expect(() => setTriggerColor(old, 'default-1', 'red')).toThrow('顏色');
    expect(() => validateLayout({ ...old, triggers: [{ ...old.triggers[0], color: 'red' }] })).toThrow('顏色');
  });
});
