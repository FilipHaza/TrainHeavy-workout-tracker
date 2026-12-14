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
  it('pairs working sets independently of warmup sets in both current and previous workouts', () => {
    // Previous workout had 1 warmup + 3 working sets
    const previous = [
      makeSet({ setType: 'warmup', weightKg: 40, reps: 10 }),
      makeSet({ setType: 'working', weightKg: 80, reps: 8, rpe: 8 }),
      makeSet({ setType: 'working', weightKg: 80, reps: 8, rpe: 8.5 }),
      makeSet({ setType: 'dropset', weightKg: 60, reps: 12 }),
    ];

    // Current workout has 2 warmups + 3 working sets
    const current = [
      makeSet({ id: 'cw1', setType: 'warmup' }),
      makeSet({ id: 'cw2', setType: 'warmup' }),
      makeSet({ id: 'c1', setType: 'working' }),
      makeSet({ id: 'c2', setType: 'working' }),
      makeSet({ id: 'c3', setType: 'failure' }),
    ];

    const paired = pairSetsWithPrevious(current, previous);

    expect(paired[0]?.weightKg).toBe(40); // warmup 1 -> prev warmup 1
    expect(paired[1]).toBeNull(); // warmup 2 -> no second warmup in previous
    expect(paired[2]?.weightKg).toBe(80); // working 1 -> prev working 1!
    expect(paired[3]?.rpe).toBe(8.5); // working 2 -> prev working 2!
    expect(paired[4]?.weightKg).toBe(60); // failure 3 -> prev non-warmup 3 (dropset)!
  });

  it('numbers working sets sequentially ignoring warmup sets', () => {
    const sets = [
      makeSet({ setType: 'warmup' }),
      makeSet({ setType: 'warmup' }),
      makeSet({ setType: 'working' }),
      makeSet({ setType: 'working' }),
      makeSet({ setType: 'dropset' }),
      makeSet({ setType: 'failure' }),
    ];

    expect(sets.map((_, i) => getSetDisplayLabel(sets, i))).toEqual(['W', 'W', '1', '2', 'D', 'F']);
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
