import { getMondayOfWeek, toLocalDateKey } from './calendar';
import {
  calculateWorkoutTotalVolume,
  countCompletedWorkingSets,
} from './metrics';
import { addDaysToDateKey, parseDateKeyLocal } from './routine';
import type { Exercise, MuscleGroup, Workout } from './types';
import { countLogicalSets } from './unilateral';

export type AnalyticsRange = '30d' | '90d' | 'all';

export type MacroMuscleRegion =
  | 'legs_glutes'
  | 'back'
  | 'chest'
  | 'shoulders'
  | 'arms'
  | 'core';

export const MACRO_MUSCLE_ORDER: MacroMuscleRegion[] = [
  'legs_glutes',
  'back',
  'chest',
  'shoulders',
  'arms',
  'core',
];

export const MACRO_MUSCLE_META: Record<
  MacroMuscleRegion,
  { label: string; color: string }
> = {
  legs_glutes: { label: 'Legs & Glutes', color: '#3B82F6' },
  back: { label: 'Back', color: '#10B981' },
  chest: { label: 'Chest', color: '#F59E0B' },
  shoulders: { label: 'Shoulders', color: '#8B5CF6' },
  arms: { label: 'Arms', color: '#06B6D4' },
  core: { label: 'Core', color: '#EC4899' },
};

const MUSCLE_TO_MACRO: Record<Exclude<MuscleGroup, 'full_body'>, MacroMuscleRegion> = {
  quads: 'legs_glutes',
  hamstrings: 'legs_glutes',
  glutes: 'legs_glutes',
  adductors: 'legs_glutes',
  calves: 'legs_glutes',
  lats: 'back',
  upper_back: 'back',
  lower_back: 'back',
  upper_chest: 'chest',
  lower_chest: 'chest',
  front_delts: 'shoulders',
  side_delts: 'shoulders',
  rear_delts: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  abs: 'core',
  obliques: 'core',
};

const EN_US_SHORT_DATE = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

export interface WeeklyTrendPoint {
  weekStartKey: string;
  label: string;
  volumeKg: number;
  workingSets: number;
  sessions: number;
}

export function computeWeeklyTrends(
  completedWorkouts: Workout[],
  numWeeks = 12,
  now = new Date(),
): WeeklyTrendPoint[] {
  const currentMonday = getMondayOfWeek(now);
  const currentMondayKey = toLocalDateKey(currentMonday);

  const buckets: WeeklyTrendPoint[] = [];
  const byWeekKey = new Map<string, WeeklyTrendPoint>();

  for (let i = numWeeks - 1; i >= 0; i -= 1) {
    const weekStartKey = addDaysToDateKey(currentMondayKey, -i * 7);
    const point: WeeklyTrendPoint = {
      weekStartKey,
      label: EN_US_SHORT_DATE.format(parseDateKeyLocal(weekStartKey)),
      volumeKg: 0,
      workingSets: 0,
      sessions: 0,
    };
    buckets.push(point);
    byWeekKey.set(weekStartKey, point);
  }

  for (const w of completedWorkouts) {
    if (w.status !== 'completed' || w.deletedAt !== null) continue;
    const mondayKey = toLocalDateKey(getMondayOfWeek(new Date(w.startedAt)));
    const bucket = byWeekKey.get(mondayKey);
    if (!bucket) continue;

    bucket.volumeKg += calculateWorkoutTotalVolume(w);
    bucket.workingSets += countCompletedWorkingSets(w);
    bucket.sessions += 1;
  }

  for (const b of buckets) {
    b.volumeKg = Math.round(b.volumeKg * 10) / 10;
  }

  return buckets;
}

export interface MuscleRegionStat {
  region: MacroMuscleRegion;
  label: string;
  weightedSets: number;
  percentage: number;
  color: string;
}

export function computeMuscleRegionDistribution(
  completedWorkouts: Workout[],
  exerciseMap: Map<string, Exercise>,
  range: AnalyticsRange,
  now = new Date(),
): { items: MuscleRegionStat[]; totalWeightedSets: number } {
  const todayKey = toLocalDateKey(now);
  const minDateKey =
    range === '30d'
      ? addDaysToDateKey(todayKey, -29)
      : range === '90d'
        ? addDaysToDateKey(todayKey, -89)
        : null;

  const totals = new Map<MacroMuscleRegion, number>();

  for (const w of completedWorkouts) {
    if (w.status !== 'completed' || w.deletedAt !== null) continue;
    const dateKey = toLocalDateKey(w.startedAt);
    if (minDateKey && dateKey < minDateKey) continue;

    for (const wEx of w.exercises) {
      const meta = exerciseMap.get(wEx.exerciseId);
      if (!meta) continue;

      const workingCompleted = countLogicalSets(
        wEx.sets.filter((s) => s.completed && s.setType !== 'warmup'),
      );
      const effectiveSets =
        workingCompleted > 0
          ? workingCompleted
          : countLogicalSets(wEx.sets.filter((s) => s.completed));

      if (effectiveSets === 0) continue;

      if (meta.primaryMuscle === 'full_body') {
        const secRegions = new Set<MacroMuscleRegion>();
        for (const sec of meta.secondaryMuscles ?? []) {
          if (sec === 'full_body') continue;
          secRegions.add(MUSCLE_TO_MACRO[sec]);
        }
        for (const reg of secRegions) {
          totals.set(reg, (totals.get(reg) ?? 0) + effectiveSets * 0.5);
        }
        continue;
      }

      const primaryRegion = MUSCLE_TO_MACRO[meta.primaryMuscle];
      totals.set(primaryRegion, (totals.get(primaryRegion) ?? 0) + effectiveSets);

      const secRegions = new Set<MacroMuscleRegion>();
      for (const sec of meta.secondaryMuscles ?? []) {
        if (sec === 'full_body') continue;
        const reg = MUSCLE_TO_MACRO[sec];
        if (reg !== primaryRegion) {
          secRegions.add(reg);
        }
      }
      for (const reg of secRegions) {
        totals.set(reg, (totals.get(reg) ?? 0) + effectiveSets * 0.5);
      }
    }
  }

  let totalRaw = 0;
  for (const val of totals.values()) {
    totalRaw += val;
  }
  const totalWeightedSets = Math.round(totalRaw * 10) / 10;

  const items: MuscleRegionStat[] = MACRO_MUSCLE_ORDER.map((region) => {
    const raw = totals.get(region) ?? 0;
    const weightedSets = Math.round(raw * 10) / 10;
    const percentage =
      totalRaw > 0 ? Math.round((raw / totalRaw) * 1000) / 10 : 0;
    return {
      region,
      label: MACRO_MUSCLE_META[region].label,
      weightedSets,
      percentage,
      color: MACRO_MUSCLE_META[region].color,
    };
  }).sort((a, b) => {
    if (b.weightedSets !== a.weightedSets) {
      return b.weightedSets - a.weightedSets;
    }
    return (
      MACRO_MUSCLE_ORDER.indexOf(a.region) - MACRO_MUSCLE_ORDER.indexOf(b.region)
    );
  });

  return { items, totalWeightedSets };
}
