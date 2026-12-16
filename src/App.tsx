import { useCallback, useEffect, useRef, useState } from 'react';
import LayoutEditor from './layout/LayoutEditor';
import Phase0 from './Phase0';
import Phase2, { type Phase2Handle } from './phase2/Phase2';
import type { PracticeKeys } from './phase2/practice-keyboard';
import Practice from './practice/Practice';
import { createDefaultLayout, type LayoutV1 } from './layout/core';
import { loadLayout } from './layout/storage';
import { profileOutputMode } from './phase2/core';
import { loadProfile } from './phase2/storage';
import { useWorkspaceOutput } from './output/useWorkspaceOutput';
import OutputControls from './output/OutputControls';
import './pad.css';

function initialLayout(): LayoutV1 {
  try { return loadLayout(window.localStorage) ?? createDefaultLayout(crypto.randomUUID()); }
  catch { return createDefaultLayout(crypto.randomUUID()); }
}

function savedOutputMode(layout: LayoutV1) {
  try { return profileOutputMode(loadProfile(window.localStorage, layout)); }
  catch { return 'sample' as const; }
}

export default function App() {
  const [view, setView] = useState<'layout' | 'bind' | 'play' | 'phase0' | 'practice'>('layout');
  const [practiceVisited, setPracticeVisited] = useState(false);
  const [practiceKeys, setPracticeKeys] = useState<PracticeKeys>({});
  const [layout, setLayout] = useState(initialLayout);
  const [initialOutput] = useState(() => savedOutputMode(layout));
  const output = useWorkspaceOutput(initialOutput);
  const [saveSerial, setSaveSerial] = useState(0);
  const phase2Ref = useRef<Phase2Handle>(null);
  useEffect(() => { output.stop(); }, [view, output.stop]);
  const enableBoundSamples = useCallback(() => phase2Ref.current?.enablePracticeSamples(), []);
  const stopBoundSamples = useCallback(() => phase2Ref.current?.stopPracticeSamples(), []);
  return <>
    <nav className="app-nav" aria-label="SYNQit 功能">
      <div className="app-nav-inner">
        <strong>SYNQit</strong>
        <button className={view === 'layout' ? 'current' : ''} aria-current={view === 'layout' ? 'page' : undefined} onClick={() => setView('layout')}>Layout 編輯</button>
        <button className={view === 'bind' ? 'current' : ''} aria-current={view === 'bind' ? 'page' : undefined} onClick={() => setView('bind')}>綁定與聲音</button>
        <button className={view === 'play' ? 'current' : ''} aria-current={view === 'play' ? 'page' : undefined} onClick={() => setView('play')}>Play</button>
        <button className={view === 'practice' ? 'current' : ''} aria-current={view === 'practice' ? 'page' : undefined}
          onClick={() => {
            setPracticeKeys(phase2Ref.current?.getPracticeKeys() ?? {});
            setPracticeVisited(true);
            setView('practice');
          }}>Practice</button>
        <button className={view === 'phase0' ? 'current' : ''} aria-current={view === 'phase0' ? 'page' : undefined} onClick={() => setView('phase0')}>Phase 0 測試</button>
      </div>
    </nav>
    {(view === 'bind' || view === 'play' || view === 'practice') && <OutputControls output={output} />}
    <div hidden={view !== 'layout'}><LayoutEditor active={view === 'layout'} layout={layout} onLayoutChange={setLayout} saveSerial={saveSerial}
      onSaveWorkspace={() => phase2Ref.current?.saveWorkspace() ?? false}
      onLoadWorkspace={(loaded) => {
        phase2Ref.current?.loadWorkspace(loaded);
        output.changeMode(savedOutputMode(loaded));
      }}
      isProfileDirty={() => phase2Ref.current?.isDirty() ?? false} /></div>
    <div hidden={view !== 'bind' && view !== 'play'}><Phase2 ref={phase2Ref} layout={layout} mode={view === 'bind' || view === 'play' ? view : null}
      output={output} onSaved={() => setSaveSerial((value) => value + 1)} /></div>
    {view === 'phase0' && <Phase0 />}
    {practiceVisited && <div hidden={view !== 'practice'}><Practice active={view === 'practice'} keyboardBindings={practiceKeys} output={output}
      getDrumOutput={drum => phase2Ref.current?.getDrumOutput(drum)}
      playBoundHit={(input, velocity) => phase2Ref.current?.playPracticeHit(input, velocity) ?? false}
      enableBoundSamples={enableBoundSamples} stopBoundSamples={stopBoundSamples}
      onOpenBindings={() => setView('bind')} /></div>}
  </>;
}
