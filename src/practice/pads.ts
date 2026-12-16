import type { InstrumentId, PerformanceEvent, PracticePattern } from '../../contracts';
import type { PracticeKeys } from '../phase2/practice-keyboard';
import { INSTRUMENTS } from './validation';

/** One physical input: device + channel (1–16) + note. Each input maps to exactly one drum. */
export type PadBinding = { inputId: string; inputName: string; channel: number; note: number; instrumentId: InstrumentId };
export type PadNote = { inputId: string; channel: number; note: number; velocity: number; timeStamp: number };

const STORAGE_KEY = 'synqit.practice.padBindings.v1';

export const sameInput = (a: Pick<PadBinding, 'inputId' | 'channel' | 'note'>, b: Pick<PadBinding, 'inputId' | 'channel' | 'note'>) =>
  a.inputId === b.inputId && a.channel === b.channel && a.note === b.note;

/** Learn: binding an input already used by another drum moves it, so one input never maps to two drums. */
export function bindPad(bindings: PadBinding[], next: PadBinding): { bindings: PadBinding[]; movedFrom: InstrumentId | null } {
  const owner = bindings.find((item) => sameInput(item, next));
  if (owner?.instrumentId === next.instrumentId) return { bindings, movedFrom: null };
  return { bindings: [...bindings.filter((item) => !sameInput(item, next)), next], movedFrom: owner?.instrumentId ?? null };
}

export function resolvePad(bindings: readonly PadBinding[], note: Pick<PadNote, 'inputId' | 'channel' | 'note'>): InstrumentId | null {
  return bindings.find((item) => sameInput(item, note))?.instrumentId ?? null;
}

export function requiredInstruments(pattern: PracticePattern): InstrumentId[] {
  const used = new Set(pattern.events.map((event) => event.instrumentId));
  return INSTRUMENTS.filter((id) => used.has(id));
}

export function missingInstruments(bindings: readonly PadBinding[], inputId: string, pattern: PracticePattern): InstrumentId[] {
  return requiredInstruments(pattern).filter((id) => !bindings.some((item) => item.inputId === inputId && item.instrumentId === id));
}

/** Capture rule: only bound, positive-velocity Note On inside the half-open window [0, durationMs). */
export function captureTime(timeStamp: number, startPerfMs: number, durationMs: number): number | null {
  const timeMs = timeStamp - startPerfMs;
  return Number.isFinite(timeMs) && timeMs >= 0 && timeMs < durationMs ? timeMs : null;
}

export function capture(performance: PerformanceEvent[], instrumentId: InstrumentId | null, velocity: number, timeStamp: number,
  startPerfMs: number, durationMs: number): boolean {
  if (!instrumentId || velocity <= 0) return false;
  const timeMs = captureTime(timeStamp, startPerfMs, durationMs);
  if (timeMs === null) return false;
  performance.push({ instrumentId, timeMs });
  return true;
}

function isBinding(value: unknown): value is PadBinding {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.inputId === 'string' && typeof item.inputName === 'string' && Number.isInteger(item.channel) &&
    (item.channel as number) >= 1 && (item.channel as number) <= 16 && Number.isInteger(item.note) && (item.note as number) >= 0 &&
    (item.note as number) <= 127 && INSTRUMENTS.includes(item.instrumentId as InstrumentId);
}

/** Per-browser convenience only; a failed read simply starts with no bindings. */
export function loadBindings(storage: Storage | undefined = globalThis.localStorage): PadBinding[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter(isBinding).reduce<PadBinding[]>((list, item) => bindPad(list, item).bindings, []);
  } catch { return []; }
}

export function saveBindings(bindings: PadBinding[], storage: Storage | undefined = globalThis.localStorage): boolean {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(bindings)); return true; } catch { return false; }
}

/** Development stand-in when no pad is connected. Only offered in fixture mode and labelled as such. */
export const KEYBOARD_PADS: PracticeKeys = { KeyF: 'kick', KeyJ: 'snare', KeyK: 'hihat' };

const SPECIAL_KEYS: Readonly<Partial<Record<string, string>>> = { Space: '空白鍵', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };

export function keysForDrum(bindings: PracticeKeys, drum: InstrumentId): string[] {
  return Object.entries(bindings).filter(([, instrument]) => instrument === drum)
    .map(([code]) => SPECIAL_KEYS[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, '數字鍵盤 '));
}
