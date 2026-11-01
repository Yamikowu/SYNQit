import { useRef, useState } from 'react';
import LayoutEditor from './layout/LayoutEditor';
import Phase0 from './Phase0';
import Phase2, { type Phase2Handle } from './phase2/Phase2';
import Practice from './practice/Practice';
import { createDefaultLayout, type LayoutV1 } from './layout/core';
import { loadLayout } from './layout/storage';
import './pad.css';

function initialLayout(): LayoutV1 {
  try { return loadLayout(window.localStorage) ?? createDefaultLayout(crypto.randomUUID()); }
  catch { return createDefaultLayout(crypto.randomUUID()); }
}

export default function App() {
  const [view, setView] = useState<'layout' | 'bind' | 'play' | 'phase0' | 'practice'>('layout');
  const [practiceVisited, setPracticeVisited] = useState(false);
  const [layout, setLayout] = useState(initialLayout);
  const [saveSerial, setSaveSerial] = useState(0);
  const phase2Ref = useRef<Phase2Handle>(null);
  return <>
    <nav className="app-nav" aria-label="SYNQit 功能">
      <div className="app-nav-inner">
        <strong>SYNQit</strong>
        <button className={view === 'layout' ? 'current' : ''} aria-current={view === 'layout' ? 'page' : undefined} onClick={() => setView('layout')}>Layout 編輯</button>
        <button className={view === 'bind' ? 'current' : ''} aria-current={view === 'bind' ? 'page' : undefined} onClick={() => setView('bind')}>綁定與 Sample</button>
        <button className={view === 'play' ? 'current' : ''} aria-current={view === 'play' ? 'page' : undefined} onClick={() => setView('play')}>Play</button>
        <button className={view === 'practice' ? 'current' : ''} aria-current={view === 'practice' ? 'page' : undefined}
          onClick={() => { setPracticeVisited(true); setView('practice'); }}>Practice</button>
        <button className={view === 'phase0' ? 'current' : ''} aria-current={view === 'phase0' ? 'page' : undefined} onClick={() => setView('phase0')}>Phase 0 測試</button>
      </div>
    </nav>
    <div hidden={view !== 'layout'}><LayoutEditor active={view === 'layout'} layout={layout} onLayoutChange={setLayout} saveSerial={saveSerial}
      onSaveWorkspace={() => phase2Ref.current?.saveWorkspace() ?? false}
      onLoadWorkspace={(loaded) => phase2Ref.current?.loadWorkspace(loaded)}
      isProfileDirty={() => phase2Ref.current?.isDirty() ?? false} /></div>
    <div hidden={view !== 'bind' && view !== 'play'}><Phase2 ref={phase2Ref} layout={layout} mode={view === 'bind' || view === 'play' ? view : null} onSaved={() => setSaveSerial((value) => value + 1)} /></div>
    {view === 'phase0' && <Phase0 />}
    {practiceVisited && <div hidden={view !== 'practice'}><Practice active={view === 'practice'} /></div>}
  </>;
}
