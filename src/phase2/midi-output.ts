import type { MidiOutSetup } from './core';

type ActiveNote = { port: MIDIOutput; channel: number; note: number };

function sameNote(left: ActiveNote, right: ActiveNote): boolean {
  return left.port === right.port && left.channel === right.channel && left.note === right.note;
}

function sendNote(port: MIDIOutput, kind: 'on' | 'off', channel: number, note: number, velocity = 0): void {
  if (port.state !== 'connected') throw new Error('MIDI Output 已斷線');
  port.send([((kind === 'on' ? 0x90 : 0x80) | (channel - 1)), note, velocity]);
}

export class MidiOutputRouter {
  private port: MIDIOutput | null = null;
  private held = new Map<string, ActiveNote>();

  constructor(private readonly onFailure: (message: string) => void) {}

  get armed(): boolean { return this.port !== null; }
  get activeCount(): number { return this.held.size; }

  arm(port: MIDIOutput): void {
    if (port.state !== 'connected') throw new Error('MIDI Output 已斷線');
    if (!this.stopAll()) throw new Error('舊 MIDI Output 的 Note Off 無法送達');
    this.port = port;
  }

  begin(source: string, setup: MidiOutSetup | undefined, velocity: number): void {
    if (!this.port || !setup?.enabled) return;
    const target = { port: this.port, channel: setup.channel, note: setup.note };
    try {
      const previous = this.held.get(source);
      if (previous && !sameNote(previous, target)) this.end(source);
      if (!this.port) return;
      // Re-articulate a shared pitch without leaving an unmatched Note On in the DAW.
      if ([...this.held.values()].some((item) => sameNote(item, target))) {
        sendNote(target.port, 'off', target.channel, target.note);
      }
      sendNote(target.port, 'on', target.channel, target.note, velocity);
      this.held.set(source, target);
    } catch (error) { this.fail(error); }
  }

  end(source: string): void {
    const note = this.held.get(source);
    if (!note) return;
    this.held.delete(source);
    if ([...this.held.values()].some((item) => sameNote(item, note))) return;
    try { sendNote(note.port, 'off', note.channel, note.note); }
    catch (error) { this.fail(error); }
  }

  releaseWhere(prefix: string): void {
    for (const source of [...this.held.keys()]) if (source.startsWith(prefix)) this.end(source);
  }

  stopAll(): boolean {
    const notes: ActiveNote[] = [];
    for (const note of this.held.values()) if (!notes.some((item) => sameNote(item, note))) notes.push(note);
    this.held.clear();
    let failed = false;
    for (const note of notes) {
      try { sendNote(note.port, 'off', note.channel, note.note); }
      catch { failed = true; }
    }
    if (failed) this.fail(new Error('部分 Note Off 無法送達；請在 DAW 停止殘留音符'));
    return !failed;
  }

  disarm(): boolean {
    const clean = this.stopAll();
    this.port = null;
    return clean;
  }

  private fail(error: unknown): void {
    this.held.clear();
    this.port = null;
    this.onFailure(error instanceof Error ? error.message : String(error));
  }
}
