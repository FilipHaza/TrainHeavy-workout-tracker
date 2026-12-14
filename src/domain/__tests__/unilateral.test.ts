import { describe, expect, it } from 'vitest';
import { getSetDisplayLabel, pairSetsWithPrevious } from '../previousPairing';
import type { WorkoutSet } from '../types';
import {
  convertSetsToBilateral,
  convertSetsToUnilateral,
  countLogicalSets,
  createUnilateralPair,
  groupUnilateralSets,
  isPairCompleted,
} from '../unilateral';

function makeSet(overrides: Partial<WorkoutSet>): WorkoutSet {
  return {
    id: Math.random().toString(),
    setType: 'working',
    weightKg: null,
    reps: null,
    durationSec: null,
    rpe: null,
    completed: false,
    completedAt: null,
    prFlags: [],
    ...overrides,
  };
}

describe('unilateral R/L set pairs', () => {
  it('converts bilateral sets into R/L pairs and back cleanly', () => {
    const bilateral: WorkoutSet[] = [
      makeSet({ id: 'b1', setType: 'warmup', weightKg: 10, reps: 12, completed: true }),
      makeSet({ id: 'b2', setType: 'working', weightKg: 20, reps: 10, completed: true }),
    ];

    const uni = convertSetsToUnilateral(bilateral);
    expect(uni).toHaveLength(4);
    expect(uni.map((s) => s.side)).toEqual(['R', 'L', 'R', 'L']);
    expect(uni[0].pairId).toBe(uni[1].pairId);
    expect(uni[2].pairId).toBe(uni[3].pairId);
    expect(uni[2].completed).toBe(true); // preserved on R
    expect(uni[3].completed).toBe(false); // new L twin starts unchecked with copied target weight/reps
    expect(uni[3].weightKg).toBe(20);
    expect(uni[3].reps).toBe(10);

    const groups = groupUnilateralSets(uni);
    expect(groups).toHaveLength(2);
    expect(countLogicalSets(uni)).toBe(2);

    const roundTrip = convertSetsToBilateral(uni);
    expect(roundTrip).toHaveLength(2);
    expect(roundTrip[0].side).toBeUndefined();
    expect(roundTrip[0].pairId).toBeUndefined();
    expect(roundTrip[1].weightKg).toBe(20);
  });

  it('tracks pair completion only when both R and L sides are completed', () => {
    const [r, l] = createUnilateralPair({ weightKg: 16, reps: 12 });
    expect(isPairCompleted([r, l], 0)).toBe(false);

    const rDone = { ...r, completed: true };
    expect(isPairCompleted([rDone, l], 0)).toBe(false);

    const lDone = { ...l, completed: true };
    expect(isPairCompleted([rDone, lDone], 0)).toBe(true);
    expect(isPairCompleted([rDone, lDone], 1)).toBe(true);
  });

  it('generates sided display labels WR/WL, 1R/1L, 2R/2L, DR/DL, FR/FL', () => {
    const [wr, wl] = createUnilateralPair({ setType: 'warmup' });
    const [r1, l1] = createUnilateralPair({ setType: 'working' });
    const [r2, l2] = createUnilateralPair({ setType: 'working' });
    const [dr, dl] = createUnilateralPair({ setType: 'dropset' });
    const [fr, fl] = createUnilateralPair({ setType: 'failure' });

    const sets = [wr, wl, r1, l1, r2, l2, dr, dl, fr, fl];
    expect(sets.map((_, i) => getSetDisplayLabel(sets, i))).toEqual([
      'WR',
      'WL',
      '1R',
      '1L',
      '2R',
      '2L',
      'DR',
      'DL',
      'FR',
      'FL',
    ]);
  });

  it('pairs unilateral sets against previous unilateral R/L sets and handles bilateral fallbacks', () => {
    const prevUni: WorkoutSet[] = [
      makeSet({ setType: 'warmup', side: 'R', pairId: 'pw', weightKg: 8, reps: 12, completed: true }),
      makeSet({ setType: 'warmup', side: 'L', pairId: 'pw', weightKg: 8, reps: 12, completed: true }),
      makeSet({ setType: 'working', side: 'R', pairId: 'p1', weightKg: 18, reps: 10, completed: true }),
      makeSet({ setType: 'working', side: 'L', pairId: 'p1', weightKg: 18, reps: 9, completed: true }),
      makeSet({ setType: 'working', side: 'R', pairId: 'p2', weightKg: 18, reps: 9, completed: true }),
      makeSet({ setType: 'working', side: 'L', pairId: 'p2', weightKg: 18, reps: 8, completed: true }),
    ];

    const curUni: WorkoutSet[] = [
      ...createUnilateralPair({ setType: 'working' }),
      ...createUnilateralPair({ setType: 'working' }),
    ];

    // Current has 0 warmups, should still match working 1R/1L -> previous working 1R/1L
    const pairedUni = pairSetsWithPrevious(curUni, prevUni);
    expect(pairedUni[0]?.reps).toBe(10); // 1R -> prev 1R
    expect(pairedUni[1]?.reps).toBe(9); // 1L -> prev 1L
    expect(pairedUni[2]?.reps).toBe(9); // 2R -> prev 2R
    expect(pairedUni[3]?.reps).toBe(8); // 2L -> prev 2L

    // Bilateral current vs previous unilateral -> collapses pairs cleanly (preferring R)
    const curBi = [makeSet({ setType: 'working' }), makeSet({ setType: 'working' })];
    const pairedBiToUni = pairSetsWithPrevious(curBi, prevUni);
    expect(pairedBiToUni.map((s) => s?.reps)).toEqual([10, 9]);

    // Unilateral current vs previous bilateral -> pairs both R and L with matching bilateral ordinal
    const prevBi = [
      makeSet({ setType: 'working', weightKg: 20, reps: 11, completed: true }),
      makeSet({ setType: 'working', weightKg: 20, reps: 10, completed: true }),
    ];
    const pairedUniToBi = pairSetsWithPrevious(curUni, prevBi);
    expect(pairedUniToBi.map((s) => s?.reps)).toEqual([11, 11, 10, 10]);
  });
});
