import type { InstrumentId, PracticePattern } from '../../contracts';
import { BUILTIN_SAMPLES, decodeSample } from '../phase2/samples';
import { beatSeconds, patternSeconds } from './timeline';

/** Where the first counted beat (0 ms) sits on the browser's monotonic clock (`performance.now()` / MIDI timeStamp). */
export type FollowClock = {
  startPerfMs: number;
  durationMs: number;
  beatMs: number;
  countInBeats: number;
  clockSource: 'outputTimestamp' | 'currentTime';
};

export interface PracticeAudio {
  readonly ready: boolean;
  readonly running: boolean;
  prepare(): Promise<void>;
  enable(): Promise<void>;
  play(pattern: PracticePattern, onComplete: () => void): void;
  stop(): void;
  close(): Promise<void>;
  /** Schedules count-in + metronome (no drum demo) and returns the shared clock. */
  startFollow?(pattern: PracticePattern, countInBeats: number): FollowClock;
  /** Immediate pad feedback sound. */
  hit?(instrument: InstrumentId, velocity: number): void;
}

type Dependencies = {
  createContext: () => AudioContext;
  fetcher: typeof fetch;
  decode: (blob: Blob) => Promise<AudioBuffer>;
  now: () => number;
};
type Voice = { source: AudioScheduledSourceNode; gain: GainNode };

/**
 * Map an AudioContext time to performance.now() milliseconds. Prefer the paired
 * contextTime/performanceTime from getOutputTimestamp(); otherwise sample currentTime and now() together.
 */
export function contextToPerformance(context: AudioContext, contextTime: number, now: () => number = () => performance.now()): { perfMs: number; source: FollowClock['clockSource'] } {
  const stamp = typeof context.getOutputTimestamp === 'function' ? context.getOutputTimestamp() : undefined;
  if (stamp && Number.isFinite(stamp.contextTime) && Number.isFinite(stamp.performanceTime) && (stamp.performanceTime ?? 0) > 0) {
    return { perfMs: stamp.performanceTime! + (contextTime - stamp.contextTime!) * 1000, source: 'outputTimestamp' };
  }
  return { perfMs: now() + (contextTime - context.currentTime) * 1000, source: 'currentTime' };
}
const sampleIds: Record<InstrumentId, string> = { kick: 'builtin:kick', snare: 'builtin:snare', hihat: 'builtin:hat' };

export class PracticePlayer implements PracticeAudio {
  private context: AudioContext | null = null;
  private buffers = new Map<InstrumentId, AudioBuffer>();
  private preparing: Promise<void> | null = null;
  private controller = new AbortController();
  private voices = new Set<Voice>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private session = 0;
  private disposed = false;
  private dependencies: Dependencies;

  constructor(private onContextChange: (running: boolean) => void = () => {}, dependencies: Partial<Dependencies> = {}) {
    this.dependencies = {
      createContext: () => new AudioContext({ latencyHint: 'interactive' }),
      fetcher: (...args) => fetch(...args), decode: decodeSample, now: () => performance.now(), ...dependencies,
    };
  }

  get ready(): boolean { return this.buffers.size === Object.keys(sampleIds).length; }
  get running(): boolean { return this.context?.state === 'running'; }

  async prepare(): Promise<void> {
    this.controller.signal.throwIfAborted();
    if (this.ready) return;
    if (this.preparing) return this.preparing;
    const task = (async () => {
      const entries = await Promise.all((Object.keys(sampleIds) as InstrumentId[]).map(async (instrument) => {
        const sample = BUILTIN_SAMPLES.find((item) => item.id === sampleIds[instrument])!;
        const response = await this.dependencies.fetcher(sample.url, { signal: this.controller.signal });
        if (!response.ok) throw new Error(`${sample.name} 音檔載入失敗，請重試。`);
        const buffer = await this.dependencies.decode(await response.blob());
        this.controller.signal.throwIfAborted();
        return [instrument, buffer] as const;
      }));
      this.buffers = new Map(entries);
    })();
    this.preparing = task;
    try { await task; } finally { if (this.preparing === task) this.preparing = null; }
  }

  async enable(): Promise<void> {
    if (this.disposed) throw new DOMException('播放器已關閉', 'AbortError');
    if (!this.context) {
      const context = this.dependencies.createContext();
      this.context = context;
      context.onstatechange = () => {
        if (this.disposed || this.context !== context) return;
        if (context.state !== 'running') this.stop();
        this.onContextChange(context.state === 'running');
      };
    }
    const context = this.context;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        context.resume(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('音訊啟用逾時，請檢查輸出裝置後重試。')), 5000); }),
      ]);
    } finally { clearTimeout(timer); }
    if (this.disposed || this.context !== context) throw new DOMException('播放器已關閉', 'AbortError');
    if (!this.running) throw new Error('瀏覽器尚未允許聲音，請再次按「啟用聲音」。');
    this.onContextChange(true);
  }

  play(pattern: PracticePattern, onComplete: () => void): void {
    this.stop();
    const context = this.context;
    if (!context || !this.running || !this.ready) throw new Error('請等待音檔載入，並先啟用聲音。');
    const session = this.session;
    const startAt = context.currentTime + 0.05;
    let endAt = startAt + patternSeconds(pattern);
    try {
      for (const event of pattern.events) {
        const buffer = this.buffers.get(event.instrumentId);
        const eventAt = startAt + beatSeconds(event.beat, pattern.bpm);
        if (!buffer || !Number.isFinite(eventAt) || !Number.isFinite(endAt)) throw new Error('鼓譜無法排程播放。');
        const source = context.createBufferSource();
        const gain = context.createGain();
        const voice = { source, gain };
        this.voices.add(voice);
        source.buffer = buffer;
        const velocity = event.velocity / 127;
        gain.gain.value = 0.04 + 0.96 * velocity * velocity;
        source.connect(gain).connect(context.destination);
        source.onended = () => {
          this.voices.delete(voice);
          source.disconnect();
          gain.disconnect();
        };
        source.start(eventAt);
        endAt = Math.max(endAt, eventAt + buffer.duration);
      }
      const finish = () => {
        if (session !== this.session || this.disposed) return;
        if (context.state !== 'running') { this.stop(); this.onContextChange(false); return; }
        const remaining = endAt - context.currentTime;
        if (remaining > 0.001) { this.timer = setTimeout(finish, remaining * 1000); return; }
        this.stop();
        onComplete();
      };
      this.timer = setTimeout(finish, Math.max(0, endAt - context.currentTime) * 1000);
    } catch (error) { this.stop(); throw error; }
  }

  startFollow(pattern: PracticePattern, countInBeats: number): FollowClock {
    this.stop();
    const context = this.context;
    if (!context || !this.running || !this.ready) throw new Error('請等待音檔載入，並先啟用聲音。');
    const beat = 60 / pattern.bpm;
    const totalBeats = pattern.bars * pattern.timeSignature[0];
    const firstBeatAt = context.currentTime + 0.1 + countInBeats * beat;
    const { perfMs, source } = contextToPerformance(context, firstBeatAt, this.dependencies.now);
    for (let index = -countInBeats; index < totalBeats; index += 1) {
      this.click(context, firstBeatAt + index * beat, index === -countInBeats || (index >= 0 && index % pattern.timeSignature[0] === 0));
    }
    return { startPerfMs: perfMs, durationMs: totalBeats * beat * 1000, beatMs: beat * 1000, countInBeats, clockSource: source };
  }

  hit(instrument: InstrumentId, velocity: number): void {
    const context = this.context;
    const buffer = this.buffers.get(instrument);
    if (!context || !this.running || !buffer) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const voice = { source, gain };
    this.voices.add(voice);
    source.buffer = buffer;
    const level = Math.max(1, Math.min(127, velocity)) / 127;
    gain.gain.value = 0.04 + 0.96 * level * level;
    source.connect(gain).connect(context.destination);
    source.onended = () => { this.voices.delete(voice); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private click(context: AudioContext, at: number, accent: boolean): void {
    const source = context.createOscillator();
    const gain = context.createGain();
    const voice = { source, gain };
    this.voices.add(voice);
    source.frequency.value = accent ? 1760 : 1175;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.45 : 0.25, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    source.connect(gain).connect(context.destination);
    source.onended = () => { this.voices.delete(voice); source.disconnect(); gain.disconnect(); };
    source.start(at);
    source.stop(at + 0.06);
  }

  stop(): void {
    this.session += 1;
    clearTimeout(this.timer);
    this.timer = undefined;
    for (const { source, gain } of this.voices) {
      source.onended = null;
      try { source.stop(); } catch { /* A partially scheduled or finished source can already be stopped. */ }
      source.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
  }

  async close(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.abort();
    this.stop();
    const context = this.context;
    this.context = null;
    this.buffers.clear();
    if (context) {
      context.onstatechange = null;
      if (context.state !== 'closed') await context.close();
    }
  }
}
