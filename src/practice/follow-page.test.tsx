// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { writeMidi } from 'midi-file';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Practice from './Practice';
import { createFixtureApi } from './fixture-api';
import type { PracticeAudio } from './player';
import type { PlayerFactory } from './usePractice';

afterEach(cleanup);
function factory(): { audio: PracticeAudio; factory: PlayerFactory } {
  const audio = { ready: true, running: false as boolean, prepare: vi.fn(async () => {}), enable: vi.fn(async () => { audio.running = true; }),
    play: vi.fn(), stop: vi.fn(), close: vi.fn(async () => {}), hit: vi.fn(),
    startFollow: vi.fn(() => ({ startPerfMs: performance.now() + 60_000, durationMs: 12000, beatMs: 750, countInBeats: 4, clockSource: 'currentTime' as const })) };
  return { audio, factory: () => audio };
}
function midiFile(): File {
  const bytes = writeMidi({ header: { format: 0, numTracks: 1, ticksPerBeat: 480 }, tracks: [[
    { deltaTime: 0, meta: true, type: 'setTempo', microsecondsPerBeat: 600000 },
    { deltaTime: 0, meta: true, type: 'timeSignature', numerator: 4, denominator: 4, metronome: 24, thirtyseconds: 8 },
    { deltaTime: 0, type: 'noteOn', channel: 9, noteNumber: 36, velocity: 100 },
    { deltaTime: 480, type: 'noteOn', channel: 9, noteNumber: 38, velocity: 90 },
    { deltaTime: 240, type: 'noteOn', channel: 9, noteNumber: 42, velocity: 70 },
    { deltaTime: 0, meta: true, type: 'endOfTrack' },
  ]] });
  return new File([new Uint8Array(bytes)], 'groove.mid', { type: 'audio/midi' });
}

describe('Practice play-along page (fixture mode)', () => {
  it('shows empty history, imports a MIDI selection and gates play-along on audio + pads', async () => {
    const { audio, factory: create } = factory();
    render(<Practice active settings={{ api: createFixtureApi(), mode: 'fixture' }} createPlayer={create} />);
    expect(await screen.findByText('尚無練習紀錄')).toBeTruthy();
    const start = screen.getByRole('button', { name: '開始跟打' }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(screen.getByText(/開始前：先載入、生成或匯入一段節奏/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('MIDI 檔案'), { target: { files: [midiFile()] } });
    expect(await screen.findByText('Format 0')).toBeTruthy();
    expect(screen.getByText(/四捨五入為 100/)).toBeTruthy();
    expect((screen.getByLabelText(/BPM（40–200 整數）/) as HTMLInputElement).value).toBe('100');
    const confirm = screen.getByRole('button', { name: '確認匯入並使用這段節奏' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '未指定者套用 GM 鼓組建議' }));
    expect(screen.getByText(/移動 0 · 合併 0 · 略過 0 · 最終 3 個鼓點/)).toBeTruthy();
    fireEvent.click(confirm);
    expect(await screen.findByText('匯入的四小節節奏')).toBeTruthy();
    expect(screen.getByText('100', { selector: '.practice-tempo strong' })).toBeTruthy();
    // Import preview + main groove grid both show the converted hit.
    expect(screen.getAllByRole('cell', { name: 'Hi-Hat，第 1 小節第 2.5 拍，力度 70' })).toHaveLength(2);

    expect(screen.getByText(/開始前：請先啟用聲音/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '啟用聲音' }));
    await waitFor(() => expect(screen.getByText(/開始前：請先連接 MIDI/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: '播放' }));
    expect(audio.play).toHaveBeenCalledWith(expect.objectContaining({ bpm: 100 }), expect.any(Function));

    fireEvent.click(screen.getByRole('checkbox', { name: /用鍵盤模擬 Pad/ }));
    expect(start.disabled).toBe(false);
    fireEvent.click(start);
    expect(audio.startFollow).toHaveBeenCalledWith(expect.objectContaining({ bpm: 100 }), 4);
    expect(await screen.findByRole('button', { name: '取消跟打' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消跟打' }));
    expect(await screen.findByText(/已取消這次跟打/)).toBeTruthy();
  });
});
