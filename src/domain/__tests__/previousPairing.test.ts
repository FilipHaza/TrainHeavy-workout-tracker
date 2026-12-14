import { describe, expect, it } from 'vitest';
import {
  didBeatPreviousSet,
  formatPreviousSetText,
  getSetDisplayLabel,
  pairSetsWithPrevious,
} from '../previousPairing';
import type { WorkoutSet } from '../types';

function makeSet(overrides: Partial<WorkoutSet>): WorkoutSet {
  return {
    id: Math.random().toString(),
    setType: 'working',
    weightKg: null,
    reps: null,
    durationSec: null,
    rpe: null,
    completed: true,
    completedAt: null,
    prFlags: [],
    ...overrides,
  };
}

describe('pairSetsWithPrevious', () => {
  it('pairs working sets independently of warmup and dropset sets', () => {
    // Previous workout had 1 warmup + 2 working sets + 1 dropset
    const previous = [
      makeSet({ setType: 'warmup', weightKg: 40, reps: 10 }),
      makeSet({ setType: 'working', weightKg: 80, reps: 8, rpe: 8 }),
      makeSet({ setType: 'working', weightKg: 82.5, reps: 8, rpe: 9 }),
      makeSet({ setType: 'dropset', weightKg: 60, reps: 12 }),
    ];

    // Current workout has 2 warmups + working 1 + dropset + working 2
    const current = [
      makeSet({ id: 'cw1', setType: 'warmup' }),
      makeSet({ id: 'cw2', setType: 'warmup' }),
      makeSet({ id: 'c1', setType: 'working' }),
      makeSet({ id: 'cd1', setType: 'dropset' }),
      makeSet({ id: 'c2', setType: 'working' }),
    ];

    const paired = pairSetsWithPrevious(current, previous);

    expect(paired[0]?.weightKg).toBe(40); // warmup 1 -> prev warmup 1
    expect(paired[1]).toBeNull(); // warmup 2 -> no second warmup in previous
    expect(paired[2]?.weightKg).toBe(80); // working 1 -> prev working 1!
    expect(paired[3]?.weightKg).toBe(60); // dropset 1 -> prev dropset 1!
    expect(paired[4]?.weightKg).toBe(82.5); // working 2 -> prev working 2 (unshifted by dropset)!
  });

  it('numbers working sets sequentially ignoring warmup and dropset rows', () => {
    const sets = [
      makeSet({ setType: 'warmup' }),
      makeSet({ setType: 'warmup' }),
      makeSet({ setType: 'working' }),
      makeSet({ setType: 'dropset' }),
      makeSet({ setType: 'working' }),
      makeSet({ setType: 'failure' }),
    ];

    expect(sets.map((_, i) => getSetDisplayLabel(sets, i))).toEqual(['W', 'W', '1', 'D', '2', 'F']);
  });

  it('formats previous set labels for BW, weighted BW, assisted BW, and duration', () => {
    expect(
      formatPreviousSetText(makeSet({ weightKg: 15, reps: 6, rpe: 8.5 }), 'weighted_bodyweight', 'rpe'),
    ).toBe('+15×6 @8.5');
    expect(
      formatPreviousSetText(makeSet({ weightKg: 20, reps: 8, rpe: 8 }), 'assisted_bodyweight', 'rir'),
    ).toBe('-20×8 2 RIR');
    expect(formatPreviousSetText(makeSet({ durationSec: 75 }), 'duration', 'rpe')).toBe('1:15');
  });

  it('detects beating previous sets including lower assistance magnitude', () => {
    const prevAssist = makeSet({ weightKg: 25, reps: 8 });
    expect(
      didBeatPreviousSet(makeSet({ weightKg: 20, reps: 8 }), prevAssist, 'assisted_bodyweight'),
    ).toBe(true);
    expect(
      didBeatPreviousSet(makeSet({ weightKg: 30, reps: 8 }), prevAssist, 'assisted_bodyweight'),
    ).toBe(false);
  });
});
