export type AudioObservation = {
  startCallAt: number;
  contextTime: number;
  baseLatency: number | null;
  outputLatency: number | null;
};

export class SamplePlayer {
  private context: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;

  async load(url: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Sample 載入失敗（HTTP ${response.status}）`);
    const bytes = await response.arrayBuffer();
    // Decode before the user enables real-time audio.
    const decoder = new OfflineAudioContext(1, 1, 44100);
    this.buffer = await decoder.decodeAudioData(bytes);
  }

  async enable(): Promise<void> {
    if (!this.buffer) throw new Error('Sample 尚未載入完成');
    if (!this.context) this.context = new AudioContext({ latencyHint: 'interactive' });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.context.resume(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('音訊啟用逾時，請檢查輸出裝置後重試')), 5000);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (this.context.state !== 'running') throw new Error('瀏覽器仍未允許音訊播放');
  }

  get ready(): boolean {
    return this.buffer !== null;
  }

  get running(): boolean {
    return this.context?.state === 'running';
  }

  play(velocity: number): AudioObservation | null {
    const context = this.context;
    const buffer = this.buffer;
    if (!context || context.state !== 'running' || !buffer) return null;

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    const normalized = velocity / 127;
    gain.gain.value = 0.04 + 0.96 * normalized * normalized;
    source.connect(gain).connect(context.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    const contextTime = context.currentTime;
    const startCallAt = performance.now();
    source.start();
    return {
      startCallAt,
      contextTime,
      baseLatency: Number.isFinite(context.baseLatency) ? context.baseLatency : null,
      outputLatency: Number.isFinite(context.outputLatency) ? context.outputLatency : null,
    };
  }

  async close(): Promise<void> {
    await this.context?.close();
    this.context = null;
  }
}
