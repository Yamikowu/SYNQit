// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./layout/LayoutEditor', () => ({ default: () => <p>既有 Layout 編輯器</p> }));
vi.mock('./phase2/Phase2', () => ({ default: () => <p>既有 Bind / Play</p> }));
vi.mock('./Phase0', () => ({ default: () => <p>既有 Phase 0</p> }));
vi.mock('./practice/Practice', () => ({ default: ({ active }: { active: boolean }) => {
  const [draft, setDraft] = useState('保留的練習');
  return <section data-testid="practice-mount" data-active={active}><input aria-label="保留狀態測試" value={draft} onChange={(event) => setDraft(event.target.value)} /></section>;
} }));
afterEach(cleanup);

it('mounts Practice on first navigation and retains its state with explicit active updates', () => {
  render(<App />);
  expect(screen.queryByTestId('practice-mount')).toBeNull();
  for (const name of ['Layout 編輯', '綁定與 Sample', 'Play', 'Phase 0 測試']) expect(screen.getByRole('button', { name })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  const mount = screen.getByTestId('practice-mount');
  expect(mount.getAttribute('data-active')).toBe('true');
  fireEvent.change(screen.getByLabelText('保留狀態測試'), { target: { value: '不遺失的條件' } });
  fireEvent.click(screen.getByRole('button', { name: 'Layout 編輯' }));
  expect(mount.getAttribute('data-active')).toBe('false');
  expect(mount.parentElement!.hidden).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  expect(screen.getByTestId('practice-mount')).toBe(mount);
  expect((screen.getByLabelText('保留狀態測試') as HTMLInputElement).value).toBe('不遺失的條件');
});
