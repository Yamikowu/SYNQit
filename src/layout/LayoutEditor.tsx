import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  addTrigger, autoArrange, deleteTriggers, GRID_SIZES, moveTriggers, pasteTriggers,
  renameTrigger, resizeTriggers, setTriggerColor, setTriggerRect, triggersInRect,
  type GridSize, type LayoutV1, type Rect, type Trigger,
} from './core';
import { loadLayout } from './storage';
import './editor.css';

type PadDrag = {
  pointerId: number;
  mode: 'move' | 'resize';
  initial: LayoutV1;
  ids: string[];
  primaryId: string;
  clientX: number;
  clientY: number;
};
type MarqueeDrag = { pointerId: number; mode: 'select'; x: number; y: number; baseIds: string[] };
type Drag = PadDrag | MarqueeDrag;
const sameLayout = (a: LayoutV1, b: LayoutV1) => JSON.stringify(a) === JSON.stringify(b);

export default function LayoutEditor({ active, layout, onLayoutChange, saveSerial, onSaveWorkspace, onLoadWorkspace, isProfileDirty }: {
  active: boolean; layout: LayoutV1; onLayoutChange: (layout: LayoutV1) => void; saveSerial: number;
  onSaveWorkspace: () => boolean; onLoadWorkspace: (layout: LayoutV1) => void; isProfileDirty: () => boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [snap, setSnap] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [dirty, setDirty] = useState(() => {
    try { return loadLayout(window.localStorage) === null; }
    catch { return true; }
  });
  const [message, setMessage] = useState(() => {
    try { loadLayout(window.localStorage); return 'Layout 可在綁定與 Sample 頁面接上輸入和聲音。'; }
    catch (error) { return `舊存檔無法載入：${String(error)}；目前顯示新範例，儲存前請先確認。`; }
  });
  const [pendingLoad, setPendingLoad] = useState<LayoutV1 | null>(null);
  const [geometryDraft, setGeometryDraft] = useState<Record<keyof Rect, string>>({ x: '', y: '', width: '', height: '' });
  const [bulkDraft, setBulkDraft] = useState({ width: '', height: '' });
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [, updateHistory] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const savedLayoutRef = useRef<LayoutV1 | null>(null);
  const historyRef = useRef<{ past: LayoutV1[]; future: LayoutV1[] }>({ past: [], future: [] });
  const copyBuffer = useRef<Trigger[]>([]);
  const pasteCount = useRef(0);
  const selectedTrigger = selected.length === 1 ? layout.triggers.find((trigger) => trigger.id === selected[0]) : undefined;
  const selectedTriggers = layout.triggers.filter((trigger) => selected.includes(trigger.id));

  useEffect(() => {
    if (saveSerial > 0) { savedLayoutRef.current = layoutRef.current; setDirty(false); }
  }, [saveSerial]);

  useEffect(() => {
    try { savedLayoutRef.current = loadLayout(window.localStorage); }
    catch { savedLayoutRef.current = null; }
  }, []);

  useEffect(() => {
    setGeometryDraft({
      x: selectedTrigger ? String(selectedTrigger.x) : '',
      y: selectedTrigger ? String(selectedTrigger.y) : '',
      width: selectedTrigger ? String(selectedTrigger.width) : '',
      height: selectedTrigger ? String(selectedTrigger.height) : '',
    });
  }, [selectedTrigger]);

  useEffect(() => {
    if (selected.length < 2) return;
    const common = (field: 'width' | 'height') =>
      selectedTriggers.every((trigger) => trigger[field] === selectedTriggers[0][field]) ? String(selectedTriggers[0][field]) : '';
    setBulkDraft({ width: common('width'), height: common('height') });
  }, [layout, selected]);

  function recordHistory(before: LayoutV1) {
    const history = historyRef.current;
    history.past.push(before);
    if (history.past.length > 100) history.past.shift();
    history.future = [];
    updateHistory((value) => value + 1);
  }

  function commit(next: LayoutV1, record = true) {
    const before = layoutRef.current;
    if (sameLayout(before, next)) return;
    if (record) recordHistory(before);
    layoutRef.current = next;
    onLayoutChange(next);
    setDirty(!savedLayoutRef.current || !sameLayout(next, savedLayoutRef.current));
    setPendingLoad(null);
    setMessage('工作內容未儲存。');
  }

  function applyHistory(direction: 'undo' | 'redo') {
    const history = historyRef.current;
    const source = direction === 'undo' ? history.past : history.future;
    const target = direction === 'undo' ? history.future : history.past;
    const next = source.pop();
    if (!next) return;
    target.push(layoutRef.current);
    layoutRef.current = next;
    onLayoutChange(next);
    setSelected((current) => current.filter((id) => next.triggers.some((trigger) => trigger.id === id)));
    setDirty(!savedLayoutRef.current || !sameLayout(next, savedLayoutRef.current));
    setPendingLoad(null);
    setMessage(direction === 'undo' ? '已撤銷 Layout 修改。' : '已重做 Layout 修改。');
    updateHistory((value) => value + 1);
  }

  function beginPointer(event: ReactPointerEvent, id: string, mode: PadDrag['mode']) {
    if (event.button !== 0 || !stageRef.current) return;
    event.stopPropagation();
    event.preventDefault();
    if (mode === 'move' && event.shiftKey) {
      setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
      return;
    }
    const ids = mode === 'move' && selected.includes(id) ? selected : [id];
    setSelected(ids);
    dragRef.current = { pointerId: event.pointerId, mode, initial: layout, ids, primaryId: id, clientX: event.clientX, clientY: event.clientY };
    stageRef.current.setPointerCapture(event.pointerId);
  }

  function stagePoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = stageRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(layout.canvas.width, (clientX - rect.left) * layout.canvas.width / rect.width)),
      y: Math.max(0, Math.min(layout.canvas.height, (clientY - rect.top) * layout.canvas.height / rect.height)),
    };
  }

  function beginMarquee(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    event.preventDefault();
    const point = stagePoint(event.clientX, event.clientY);
    const baseIds = event.shiftKey ? selected : [];
    if (!event.shiftKey) setSelected([]);
    dragRef.current = { pointerId: event.pointerId, mode: 'select', ...point, baseIds };
    setMarquee(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || event.pointerId !== drag.pointerId) return;
    if (drag.mode === 'select') {
      const point = stagePoint(event.clientX, event.clientY);
      const rect = { x: Math.min(drag.x, point.x), y: Math.min(drag.y, point.y),
        width: Math.abs(point.x - drag.x), height: Math.abs(point.y - drag.y) };
      setMarquee(rect.width > 2 || rect.height > 2 ? rect : null);
      const hitIds = triggersInRect(layout, rect);
      setSelected([...new Set([...drag.baseIds, ...hitIds])]);
      return;
    }
    const rect = stage.getBoundingClientRect();
    const dx = (event.clientX - drag.clientX) * drag.initial.canvas.width / rect.width;
    const dy = (event.clientY - drag.clientY) * drag.initial.canvas.height / rect.height;
    const next = drag.mode === 'move'
      ? moveTriggers(drag.initial, drag.ids, drag.primaryId, dx, dy, snap)
      : (() => {
        const original = drag.initial.triggers.find((trigger) => trigger.id === drag.primaryId)!;
        return setTriggerRect(drag.initial, drag.primaryId, { width: original.width + dx, height: original.height + dy }, snap);
      })();
    const changed = next.triggers.some((trigger, index) => {
      const before = layout.triggers[index];
      return trigger.x !== before.x || trigger.y !== before.y || trigger.width !== before.width || trigger.height !== before.height;
    });
    if (changed) commit(next, false);
  }

  function endPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.mode !== 'select' && !sameLayout(drag.initial, layoutRef.current)) recordHistory(drag.initial);
    dragRef.current = null;
    setMarquee(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function copySelected() {
    copyBuffer.current = layout.triggers.filter((trigger) => selected.includes(trigger.id)).map((trigger) => ({ ...trigger }));
    pasteCount.current = 0;
    setMessage(`已複製 ${copyBuffer.current.length} 個 Trigger，可在此 Layout 貼上。`);
  }

  function pasteCopied() {
    if (!copyBuffer.current.length) return;
    const ids = copyBuffer.current.map(() => crypto.randomUUID());
    const next = pasteTriggers(layout, copyBuffer.current, ids, layout.gridSize * (pasteCount.current + 1));
    pasteCount.current += 1;
    commit(next);
    setSelected(ids);
  }

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === 'a') { event.preventDefault(); setSelected(layout.triggers.map((trigger) => trigger.id)); return; }
        if (key === 'z') { event.preventDefault(); applyHistory(event.shiftKey ? 'redo' : 'undo'); return; }
        if (key === 'y') { event.preventDefault(); applyHistory('redo'); return; }
        if (key === 'c' && selected.length) { event.preventDefault(); copySelected(); }
        if (key === 'v' && copyBuffer.current.length) { event.preventDefault(); pasteCopied(); }
        return;
      }
      if (event.key === 'Escape') { setSelected([]); return; }
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      if (!selected.length) return;
      event.preventDefault();
      commit(deleteTriggers(layout, selected));
      setSelected([]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, layout, selected]);

  function finishField(field: keyof Rect) {
    if (!selectedTrigger) return;
    const value = Number(geometryDraft[field]);
    if (geometryDraft[field].trim() === '' || !Number.isFinite(value)) {
      setGeometryDraft((current) => ({ ...current, [field]: String(selectedTrigger[field]) }));
      return;
    }
    const next = setTriggerRect(layout, selectedTrigger.id, { [field]: value }, snap);
    commit(next);
    const updated = next.triggers.find((trigger) => trigger.id === selectedTrigger.id)!;
    setGeometryDraft((current) => ({ ...current, [field]: String(updated[field]) }));
  }

  function finishBulkSize(field: 'width' | 'height') {
    const value = Number(bulkDraft[field]);
    if (bulkDraft[field].trim() === '' || !Number.isFinite(value)) return;
    const next = resizeTriggers(layout, selected, { [field]: value }, snap);
    commit(next);
    const updated = next.triggers.find((trigger) => trigger.id === selected[0]);
    if (updated) setBulkDraft((current) => ({ ...current, [field]: String(updated[field]) }));
  }

  function save() {
    try {
      if (!onSaveWorkspace()) throw new Error('工作空間未能儲存，請查看綁定頁面的訊息');
      savedLayoutRef.current = layoutRef.current;
      setDirty(false);
      setPendingLoad(null);
      setMessage('Layout、綁定與 Sample 指派已儲存在此瀏覽器。');
    } catch (error) {
      setMessage(`儲存失敗：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function load() {
    setPendingLoad(null);
    try {
      const saved = loadLayout(window.localStorage);
      if (!saved) { setMessage('目前沒有已儲存的 Layout。'); return; }
      if (dirty || isProfileDirty()) {
        setPendingLoad(saved);
        setMessage('載入前請確認是否捨棄未儲存的修改。');
      } else applyLoaded(saved);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  function applyLoaded(saved: LayoutV1) {
    onLoadWorkspace(saved);
    layoutRef.current = saved;
    savedLayoutRef.current = saved;
    historyRef.current = { past: [], future: [] };
    updateHistory((value) => value + 1);
    onLayoutChange(saved);
    setSelected([]);
    setDirty(false);
    setPendingLoad(null);
    setMessage('已載入上次儲存的 Layout。');
  }

  function arrange() {
    try { commit(autoArrange(layout, selected)); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }

  return <main className="editor-shell">
    <header className="editor-header">
      <div className="section-kicker">BUILD / LAYOUT</div>
      <h1>建立你的 Layout</h1>
      <p>安排 Trigger 的位置與尺寸；完成後到「綁定與 Sample」設定輸入和聲音。</p>
    </header>

    <div className="editor-toolbar" aria-label="Layout 操作">
      <button className="primary" onClick={() => {
        const id = crypto.randomUUID();
        commit(addTrigger(layout, id));
        setSelected([id]);
      }}>＋ 新增 Trigger</button>
      <button onClick={arrange} disabled={!layout.triggers.length}>Auto Arrange</button>
      <button onClick={copySelected} disabled={!selected.length}>複製</button>
      <button onClick={pasteCopied} disabled={!copyBuffer.current.length}>貼上</button>
      <button onClick={() => applyHistory('undo')} disabled={!historyRef.current.past.length}>撤銷</button>
      <button onClick={() => applyHistory('redo')} disabled={!historyRef.current.future.length}>重做</button>
      <button onClick={() => { if (selected.length) { commit(deleteTriggers(layout, selected)); setSelected([]); } }} disabled={!selected.length}>刪除選取</button>
      <span className="toolbar-spacer" />
      <button onClick={save}>儲存</button>
      <button onClick={load}>載入</button>
      <span className={`save-indicator ${dirty ? 'unsaved' : ''}`}>{dirty ? '未儲存' : '已儲存'}</span>
    </div>
    <p className="editor-message" role="status" aria-live="polite">{message}</p>
    {pendingLoad && <div className="load-confirm" role="group" aria-label="確認載入 Layout">
      <span>載入存檔會捨棄目前未儲存的修改。</span>
      <button onClick={() => applyLoaded(pendingLoad)}>捨棄修改並載入</button>
      <button onClick={() => { setPendingLoad(null); setMessage('已取消載入，工作內容保留。'); }}>取消</button>
    </div>}

    <div className="editor-workspace">
      <section className="editor-board" aria-label="Layout 畫布">
        <div className="board-topline"><span>{layout.canvas.width} × {layout.canvas.height} 邏輯單位</span><span>{layout.triggers.length} TRIGGERS</span></div>
        <div ref={stageRef} className={`layout-stage ${showGrid ? 'with-grid' : ''}`}
          style={{ '--grid-x': `${layout.gridSize / layout.canvas.width * 100}%`, '--grid-y': `${layout.gridSize / layout.canvas.height * 100}%` } as CSSProperties}
          onPointerDown={beginMarquee}
          onPointerMove={onPointerMove} onPointerUp={endPointer} onPointerCancel={endPointer}>
          {marquee && <div className="selection-marquee" aria-hidden="true" style={{
            left: `${marquee.x / layout.canvas.width * 100}%`, top: `${marquee.y / layout.canvas.height * 100}%`,
            width: `${marquee.width / layout.canvas.width * 100}%`, height: `${marquee.height / layout.canvas.height * 100}%`,
          }} />}
          {layout.triggers.map((trigger, index) => {
            const isSelected = selected.includes(trigger.id);
            return <div key={trigger.id} role="button" tabIndex={0}
              aria-label={`${trigger.label}，位置 ${trigger.x}, ${trigger.y}，尺寸 ${trigger.width} × ${trigger.height}`}
              aria-pressed={isSelected}
              className={`layout-trigger pad-face ${isSelected ? 'selected' : ''}`}
              style={{ left: `${trigger.x / layout.canvas.width * 100}%`, top: `${trigger.y / layout.canvas.height * 100}%`, width: `${trigger.width / layout.canvas.width * 100}%`, height: `${trigger.height / layout.canvas.height * 100}%`, '--pad-color': trigger.color } as CSSProperties}
              onPointerDown={(event) => beginPointer(event, trigger.id, 'move')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected([trigger.id]); }
              }}>
              <strong className="pad-label">{trigger.label !== `Pad ${String(index + 1).padStart(2, '0')}` ? trigger.label || '未命名' : ''}</strong>
              <span className="pad-number">{index + 1}</span>
              {isSelected && selected.length === 1 && <button className="resize-handle" aria-label={`縮放 ${trigger.label}`}
                onPointerDown={(event) => beginPointer(event, trigger.id, 'resize')} />}
            </div>;
          })}
        </div>
        <p className="board-help">空白處拖曳可框選；Shift + 點擊可增減選取。拖曳 Pad 可移動，右下角可縮放。⌘/Ctrl+A 全選、Esc 取消選取；⌘/Ctrl+C/V 複製貼上，⌘/Ctrl+Z 撤銷，⌘/Ctrl+Shift+Z 或 Ctrl+Y 重做。</p>
      </section>

      <aside className="editor-inspector" aria-label="Layout 設定與屬性">
        <section>
          <div className="section-kicker">LAYOUT</div>
          <label htmlFor="layout-name">名稱</label>
          <input id="layout-name" value={layout.name} onChange={(event) => commit({ ...layout, name: event.target.value })} />
          <div className="switch-row"><label htmlFor="show-grid">顯示格線</label><input id="show-grid" type="checkbox" checked={showGrid} onChange={(event) => setShowGrid(event.target.checked)} /></div>
          <div className="switch-row"><label htmlFor="snap-grid">Snap to Grid</label><input id="snap-grid" type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} /></div>
          <label htmlFor="grid-size">格線尺寸</label>
          <select id="grid-size" value={layout.gridSize} onChange={(event) => commit({ ...layout, gridSize: Number(event.target.value) as GridSize })}>
            {GRID_SIZES.map((size) => <option key={size} value={size}>{size} 單位</option>)}
          </select>
        </section>
        <section>
          <div className="section-kicker">TRIGGER</div>
          {selectedTrigger ? <>
            <label htmlFor="trigger-label">標籤</label>
            <input id="trigger-label" value={selectedTrigger.label} onChange={(event) => commit(renameTrigger(layout, selectedTrigger.id, event.target.value))} />
            <label htmlFor="trigger-color">Pad 顏色</label>
            <input id="trigger-color" type="color" value={selectedTrigger.color} onChange={(event) => commit(setTriggerColor(layout, selectedTrigger.id, event.target.value))} />
            <div className="geometry-fields">
              {(['x', 'y', 'width', 'height'] as const).map((field) => <label key={field}>
                <span>{field === 'width' ? '寬' : field === 'height' ? '高' : field.toUpperCase()}</span>
                <input type="number" value={geometryDraft[field]} min={field === 'width' || field === 'height' ? 32 : 0}
                  onChange={(event) => setGeometryDraft((current) => ({ ...current, [field]: event.target.value }))}
                  onBlur={() => finishField(field)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
              </label>)}
            </div>
            <small>ID: {selectedTrigger.id}</small>
          </> : selected.length > 1 ? <>
            <p className="inspector-empty">已選取 {selected.length} 個 Trigger。修改寬或高會套用到全部。</p>
            <div className="geometry-fields">
              {(['width', 'height'] as const).map((field) => <label key={field}>
                <span>{field === 'width' ? '寬' : '高'}</span>
                <input type="number" min="32" value={bulkDraft[field]} placeholder="不同"
                  onChange={(event) => setBulkDraft((current) => ({ ...current, [field]: event.target.value }))}
                  onBlur={() => finishBulkSize(field)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
              </label>)}
            </div>
          </> : <p className="inspector-empty">選取一個 Trigger 以編輯標籤、顏色、位置與尺寸。</p>}
        </section>
      </aside>
    </div>
  </main>;
}
