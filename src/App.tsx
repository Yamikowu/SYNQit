import { useState } from 'react';
import LayoutEditor from './layout/LayoutEditor';
import Phase0 from './Phase0';

export default function App() {
  const [view, setView] = useState<'layout' | 'phase0'>('layout');
  return <>
    <nav className="app-nav" aria-label="MiDiD 功能">
      <div className="app-nav-inner">
        <strong>MiDiD</strong>
        <button className={view === 'layout' ? 'current' : ''} aria-current={view === 'layout' ? 'page' : undefined} onClick={() => setView('layout')}>Layout 編輯</button>
        <button className={view === 'phase0' ? 'current' : ''} aria-current={view === 'phase0' ? 'page' : undefined} onClick={() => setView('phase0')}>Phase 0 測試</button>
      </div>
    </nav>
    <div hidden={view !== 'layout'}><LayoutEditor active={view === 'layout'} /></div>
    {view === 'phase0' && <Phase0 />}
  </>;
}
