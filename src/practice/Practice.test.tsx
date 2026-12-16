// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeAudio } from './player';
import type { PracticeRequest } from '../../contracts';
import type { PlayerFactory } from './usePractice';
import Practice from './Practice';
import { createFixtureApi } from './fixture-api';
import failure from '../../contracts/examples/generation-failure.json';
import { validateGeneration } from './validation';
import { openAiOptions } from './workspace-test-helpers';

afterEach(cleanup);
function playerSetup() {
  const audio = { ready: true, running: false as boolean, prepare: vi.fn(async () => {}),
    enable: vi.fn(async () => { audio.running = true; }), play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}) } satisfies PracticeAudio;
  const factory: PlayerFactory = () => audio;
  return { audio, factory };
}

describe('Practice workspace interactions', () => {
  it('marks artificial data, draws all fixture events and exposes audio / replay controls', async () => {
    const { audio, factory } = playerSetup();
    const { container } = render(<Practice active settings={{ api: createFixtureApi(), mode: 'fixture' }} createPlayer={factory} />);
    expect(screen.getByText(/人工範例，非 AI 生成/)).toBeTruthy();
    const load = await screen.findByRole('button', { name: /載入人工範例/ });
    expect(screen.queryByRole('button', { name: '聽示範' })).toBeNull();
    fireEvent.click(load);
    await screen.findByRole('heading', { name: '跟著打' });
    expect(screen.getAllByRole('table')).toHaveLength(4);
    expect(container.querySelectorAll('.practice-event')).toHaveLength(48);
    expect(screen.getByRole('cell', { name: 'Kick，第 1 小節第 1 拍，力度 90' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '啟用聲音' }));
    await waitFor(() => expect((screen.getByRole('button', { name: '聽示範' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: '聽示範' }));
    expect(audio.play).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: '停止示範' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '從頭重播' }));
    expect(audio.play).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: '停止示範' }));
    expect((screen.getByRole('button', { name: '聽示範' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('enforces required instruments and valid BPM while preserving the accepted request snapshot', async () => {
    const { audio, factory } = playerSetup();
    render(<Practice active settings={{ api: createFixtureApi(), mode: 'http' }} createPlayer={factory} />);
    await openAiOptions();
    await screen.findByRole('button', { name: /生成練習/ });
    const difficulty = screen.getByLabelText<HTMLSelectElement>('程度');
    fireEvent.change(difficulty, { target: { value: 'advanced' } });
    expect(difficulty.value).toBe('advanced');
    expect(screen.getByText(/須有切分或小節間的節奏變化/)).toBeTruthy();
    fireEvent.change(difficulty, { target: { value: 'beginner' } });
    const focus = screen.getByLabelText('練習重點');
    const hihat = screen.getByRole('checkbox', { name: 'Hi-Hat' });
    fireEvent.click(hihat);
    expect((hihat as HTMLInputElement).checked).toBe(false);
    fireEvent.change(focus, { target: { value: 'offbeat_hihat' } });
    expect((hihat as HTMLInputElement).checked).toBe(true);
    expect((hihat as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(focus, { target: { value: 'steady_backbeat' } });
    fireEvent.change(screen.getByLabelText(/速度/), { target: { value: '39' } });
    expect((screen.getByRole('button', { name: /生成練習/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/速度/), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: /生成練習/ }));
    await screen.findByRole('heading', { name: '跟著打' });
    fireEvent.click(screen.getByRole('button', { name: '試聽 AI 節奏' }));
    await waitFor(() => expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({ bpm: 80 }), expect.any(Function)));
    fireEvent.click(screen.getByRole('button', { name: '停止試聽 AI 節奏' }));
    await openAiOptions();
    fireEvent.change(screen.getByLabelText(/速度/), { target: { value: '100' } });
    expect(screen.getByText('80', { selector: '.practice-tempo strong' })).toBeTruthy();
  });

  it('renders legitimate failure diagnostics, offers retry and never enables playback for failure', async () => {
    const { factory } = playerSetup();
    const api = { ...createFixtureApi(), generate: vi.fn(async (request: PracticeRequest) =>
      validateGeneration({ ...structuredClone(failure), clientRequestId: request.clientRequestId }, request)) };
    render(<Practice active settings={{ api, mode: 'http' }} createPlayer={factory} />);
    await openAiOptions();
    fireEvent.click(await screen.findByRole('button', { name: /生成練習/ }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('候選練習譜不符合練習重點。')).toBeTruthy();
    expect(within(alert).getByText(/缺少 beat=9/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: '聽示範' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
    await waitFor(() => expect(api.generate).toHaveBeenCalledTimes(2));
    expect(api.generate.mock.calls[0][0].clientRequestId).not.toBe(api.generate.mock.calls[1][0].clientRequestId);
  });

  it('retries a sample failure without generating another pattern', async () => {
    const { audio, factory } = playerSetup();
    audio.prepare.mockRejectedValueOnce(new Error('Hi-Hat 無法載入'));
    const api = { ...createFixtureApi(), generate: vi.fn(createFixtureApi().generate) };
    render(<Practice active settings={{ api, mode: 'fixture' }} createPlayer={factory} />);
    fireEvent.click(await screen.findByRole('button', { name: /載入人工範例/ }));
    await screen.findByText('Hi-Hat 無法載入');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '重新載入音檔' })); });
    expect(audio.prepare).toHaveBeenCalledTimes(2);
    expect(api.generate).toHaveBeenCalledOnce();
    expect(screen.queryByText('Hi-Hat 無法載入')).toBeNull();
  });
});
