import type { InstrumentId } from '../contracts';

export const GM_DRUMS: Readonly<Partial<Record<number, InstrumentId>>> = {
  35: 'kick', 36: 'kick', 37: 'snare', 38: 'snare', 40: 'snare', 42: 'hihat', 44: 'hihat', 46: 'hihat',
};

// The AD2 map used by this workspace. Toms and cymbals are omitted from three-drum practice.
export const AD2_DRUMS: Readonly<Partial<Record<number, InstrumentId>>> = {
  60: 'kick', 61: 'snare', 62: 'hihat', 63: 'hihat', 64: 'kick', 65: 'snare', 66: 'snare', 67: 'hihat',
};

export const AD2_NOTE_NAMES: Readonly<Partial<Record<number, string>>> = {
  60: 'Kick', 61: 'Snare Open Hit', 62: 'HH Closed1 Tip', 63: 'HH Closed2 Tip', 64: 'Kick',
  65: 'Snare RimShot', 66: 'Snare SideStick', 67: 'HH Open A', 68: 'Tom 1 Open Hit',
  69: 'Tom 2 Open Hit', 70: 'Tom 3 Open Hit', 71: 'Tom 4 Open Hit', 72: 'Cymbal 1',
  73: 'Cymbal 2', 74: 'Ride 1 Tip', 75: 'Ride 1 Bell',
};
