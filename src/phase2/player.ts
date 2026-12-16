import { BUILTIN_SAMPLES, decodeSample, getSample } from './samples';
import type { TriggerSetup } from './core';

export type PlaybackVoice = { stop: () => void };

export class PerformancePlayer {
  private context: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<void>>();
  private voices = new Set<PlaybackVoice>();

  get running(): boolean { return this.context?.state === 'running'; }
  has(id: string): boolean { return this.buffers.has(id); }
  forget(id: string): void { this.buffers.delete(id); }

  async prepare(id: string): Promise<void> {
    if (this.buffers.has(id)) return;
    const existing = this.pending.get(id);
    if (existing) return existing;
    const promise = (async () => {
      const builtin = BUILTIN_SAMPLES.find((item) => item.id === id);
      let blob: Blob;
      if (builtin) {
        const response = await fetch(builtin.url);
        if (!response.ok) throw new Error(`${builtin.name} 載入失敗`);
        blob = await response.blob();
      } else {
        const asset = await getSample(id);
        if (!asset) throw new Error('找不到已指派的 Sample');
        blob = asset.blob;
      }
      this.buffers.set(id, await decodeSample(blob));
    })();
    this.pending.set(id, promise);
    try { await promise; } finally { this.pending.delete(id); }
  }

  async enable(): Promise<void> {
    if (!this.context) this.context = new AudioContext({ latencyHint: 'interactive' });
    await this.context.resume();
    if (!this.running) throw new Error('瀏覽器尚未允許音訊播放');
  }

  play(setup: TriggerSetup, velocity: number): PlaybackVoice | null {
    const context = this.context;
    const buffer = setup.sampleId && this.buffers.get(setup.sampleId);
    if (!context || context.state !== 'running' || !buffer) return null;
    const start = Math.min(setup.trim?.startSeconds ?? 0, buffer.duration);
    const end = Math.min(setup.trim?.endSeconds ?? buffer.duration, buffer.duration);
    if (end <= start) return null;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    const normalized = Math.max(0, Math.min(127, velocity)) / 127;
    gain.gain.value = setup.volume * (0.04 + 0.96 * normalized * normalized);
    source.connect(gain).connect(context.destination);
    let ended = false;
    let stopping = false;
    const voice = { stop: () => {
      if (ended || stopping) return;
      stopping = true;
      const at = context.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, at);
      gain.gain.linearRampToValueAtTime(0, at + 0.006);
      try { source.stop(at + 0.008); } catch { /* The Sample may have ended naturally. */ }
    } };
    source.onended = () => { ended = true; this.voices.delete(voice); source.disconnect(); gain.disconnect(); };
    source.start(0, start, end - start);
    this.voices.add(voice);
    return voice;
  }

  stopAll(): void {
    this.voices.forEach(voice => voice.stop());
    this.voices.clear();
  }

  duration(id: string): number | null { return this.buffers.get(id)?.duration ?? null; }

  async close(): Promise<void> {
    this.stopAll();
    await this.context?.close();
    this.context = null;
    this.buffers.clear();
  }
}
