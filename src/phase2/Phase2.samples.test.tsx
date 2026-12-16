// @vitest-environment jsdom
import { createRef, type Ref } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDefaultLayout } from '../layout/core';
import { useWorkspaceOutput } from '../output/useWorkspaceOutput';
import { bindKeyboard, createProfile, updateSetup } from './core';
import Phase2, { type Phase2Handle } from './Phase2';
import { PerformancePlayer } from './player';
import { saveWorkspace } from './storage';

vi.mock('./samples', async importOriginal => ({
  ...await importOriginal<typeof import('./samples')>(),
  listSamples: vi.fn(async () => []),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const layout = createDefaultLayout('sample-test');

function Play({ handle }: { handle?: Ref<Phase2Handle> }) {
  const output = useWorkspaceOutput('sample');
  return <Phase2 ref={handle} layout={layout} mode="play" output={output} onSaved={() => {}} />;
}

function mockPlayer() {
  vi.spyOn(PerformancePlayer.prototype, 'prepare').mockResolvedValue();
  vi.spyOn(PerformancePlayer.prototype, 'enable').mockResolvedValue();
  vi.spyOn(PerformancePlayer.prototype, 'running', 'get').mockReturnValue(true);
  return vi.spyOn(PerformancePlayer.prototype, 'play').mockReturnValue({ stop: () => {} });
}

it('makes an empty Sample layout playable from the Play screen', async () => {
  const play = mockPlayer();
  render(<Play />);
  expect(screen.getByRole('button', { name: 'Pad 01，未指派聲音' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: '使用內建鼓組' }));
  await screen.findByText('聲音已啟用');
  for (const pad of ['Pad 01', 'Pad 02', 'Pad 03']) fireEvent.click(screen.getByRole('button', { name: pad }));

  expect(play.mock.calls.map(([setup]) => setup.sampleId)).toEqual(['builtin:kick', 'builtin:snare', 'builtin:hat']);
});

it('allows Practice to supply audio when a bound key has no playable sample', async () => {
  const play = mockPlayer().mockReturnValue(null);
  let profile = bindKeyboard(createProfile(layout.id), 'default-1', 'KeyA');
  profile = bindKeyboard(profile, 'default-2', 'KeyS');
  profile = updateSetup(profile, 'default-2', { sampleId: 'builtin:snare' });
  saveWorkspace(localStorage, layout, profile);
  const handle = createRef<Phase2Handle>();
  render(<Play handle={handle} />);
  expect(handle.current?.playPracticeHit('KeyA', 100)).toBe(false);
  expect(handle.current?.playPracticeHit('KeyS', 100)).toBe(false);
  expect(play).toHaveBeenCalledOnce();
  play.mockReturnValueOnce({ stop: () => {} });
  expect(handle.current?.playPracticeHit('KeyS', 100)).toBe(true);
});
