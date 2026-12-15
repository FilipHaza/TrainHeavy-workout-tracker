import { formatShortDate } from './dates';
import { formatEffortBadge } from './effort';
import { formatDecimal, formatDuration } from './numbers';
import type { EffortScale, TrackingType, Workout, WorkoutExercise, WorkoutSet } from './types';
import { countLogicalSets } from './unilateral';

/**
 * Epley 1RM estimation.
 * Only calculated for `weight_reps` exercises where external weight > 0 and reps > 0.
 * Never calculated for weighted_bodyweight / assisted_bodyweight (without bodyweight it is meaningless)
 * or bodyweight / duration exercises.
 */
export function estimate1RM(
  weightKg: number | null,
  reps: number | null,
  trackingType: TrackingType,
): number | null {
  if (trackingType !== 'weight_reps') return null;
  if (weightKg === null || reps === null || weightKg <= 0 || reps <= 0) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  // Cap reliable Epley display at reasonable rep range <= 30, still compute cleanly
  const estimated = weightKg * (1 + reps / 30);
  return Math.round(estimated * 10) / 10;
}

export function calculateSetVolume(set: WorkoutSet, trackingType: TrackingType): number {
  if (!set.completed || set.setType === 'warmup') return 0;

  switch (trackingType) {
    case 'weight_reps':
    case 'weighted_bodyweight': {
      const w = set.weightKg ?? 0;
      const r = set.reps ?? 0;
      return w > 0 && r > 0 ? Math.round(w * r * 10) / 10 : 0;
    }
    default:
      return 0;
  }
}

export function calculateExerciseVolume(ex: WorkoutExercise): number {
  return ex.sets.reduce((sum, s) => sum + calculateSetVolume(s, ex.trackingTypeSnapshot), 0);
}

export function calculateWorkoutTotalVolume(workout: Workout): number {
  const total = workout.exercises.reduce((sum, ex) => sum + calculateExerciseVolume(ex), 0);
  return Math.round(total * 10) / 10;
}

export function countCompletedWorkingSets(workout: Workout): number {
  return workout.exercises.reduce(
    (sum, ex) => sum + countLogicalSets(ex.sets.filter((s) => s.completed && s.setType !== 'warmup')),
    0,
  );
}

export type ChartMetricKey =
  | 'est1rm'
  | 'maxWeight'
  | 'sessionVolume'
  | 'maxAddedWeight'
  | 'minAssistance'
  | 'maxReps'
  | 'totalReps'
  | 'maxDuration'
  | 'totalDuration';

export interface ChartMetricOption {
  key: ChartMetricKey;
  label: string;
  unit: string;
}

export function getAvailableChartMetrics(trackingType: TrackingType): ChartMetricOption[] {
  switch (trackingType) {
    case 'weight_reps':
      return [
        { key: 'est1rm', label: 'Est. 1RM', unit: 'kg' },
        { key: 'maxWeight', label: 'Max Weight', unit: 'kg' },
        { key: 'sessionVolume', label: 'Volume', unit: 'kg' },
        { key: 'maxReps', label: 'Max Reps', unit: 'reps' },
      ];
    case 'weighted_bodyweight':
      return [
        { key: 'maxAddedWeight', label: 'Max Added Weight', unit: '+kg' },
        { key: 'maxReps', label: 'Max Reps', unit: 'reps' },
      ];
    case 'assisted_bodyweight':
      return [
        { key: 'minAssistance', label: 'Min Assistance', unit: '-kg' },
        { key: 'maxReps', label: 'Max Reps', unit: 'reps' },
      ];
    case 'bodyweight_reps':
      return [
        { key: 'maxReps', label: 'Max Reps', unit: 'reps' },
        { key: 'totalReps', label: 'Total Reps', unit: 'reps' },
      ];
    case 'duration':
      return [
        { key: 'maxDuration', label: 'Max Hold', unit: 's' },
        { key: 'totalDuration', label: 'Total Hold', unit: 's' },
      ];
    case 'weighted_duration':
      return [
        { key: 'maxAddedWeight', label: 'Max Added Weight', unit: '+kg' },
        { key: 'maxDuration', label: 'Max Hold', unit: 's' },
      ];
  }
}

export interface ExerciseHistorySession {
  workoutId: string;
  workoutName: string;
  startedAt: string;
  exercise: WorkoutExercise;
}

export interface ChartPoint {
  dateIso: string;
  label: string;
  value: number;
  workoutName: string;
}

export function buildExerciseChartSeries(
  sessions: ExerciseHistorySession[],
  metric: ChartMetricKey,
  trackingType: TrackingType,
): ChartPoint[] {
  const sorted = [...sessions].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt),
  );

  const points: ChartPoint[] = [];

  for (const session of sorted) {
    let value: number | null = null;
    let hasWorking = false;

    for (const s of session.exercise.sets) {
      if (!s.completed || s.setType === 'warmup') continue;
      hasWorking = true;
      switch (metric) {
        case 'est1rm': {
          const est = estimate1RM(s.weightKg, s.reps, trackingType);
          if (est !== null && (value === null || est > value)) value = est;
          break;
        }
        case 'maxWeight':
        case 'maxAddedWeight': {
          if (s.weightKg !== null && s.weightKg >= 0 && (value === null || s.weightKg > value)) {
            value = s.weightKg;
          }
          break;
        }
        case 'minAssistance': {
          if (s.weightKg !== null && s.weightKg >= 0 && (value === null || s.weightKg < value)) {
            value = s.weightKg;
          }
          break;
        }
        case 'sessionVolume': {
          value = (value ?? 0) + calculateSetVolume(s, trackingType);
          break;
        }
        case 'maxReps': {
          if (s.reps !== null && s.reps > 0 && (value === null || s.reps > value)) {
            value = s.reps;
          }
          break;
        }
        case 'totalReps': {
          value = (value ?? 0) + (s.reps ?? 0);
          break;
        }
        case 'maxDuration': {
          if (
            s.durationSec !== null &&
            s.durationSec > 0 &&
            (value === null || s.durationSec > value)
          ) {
            value = s.durationSec;
          }
          break;
        }
        case 'totalDuration': {
          value = (value ?? 0) + (s.durationSec ?? 0);
          break;
        }
      }
    }

    if (!hasWorking) continue;
    if (metric === 'sessionVolume' && value !== null) {
      value = value > 0 ? Math.round(value * 10) / 10 : null;
    } else if ((metric === 'totalReps' || metric === 'totalDuration') && value === 0) {
      value = null;
    }

    if (value !== null) {
      const label = formatShortDate(session.startedAt);
      points.push({
        dateIso: session.startedAt,
        label,
        value,
        workoutName: session.workoutName,
      });
    }
  }

  return points;
}

export function formatSetSummary(
  set: Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationSec' | 'rpe'>,
  trackingType: TrackingType,
  effortScale: EffortScale,
): string {
  const effort = set.rpe !== null ? ` · ${formatEffortBadge(set.rpe, effortScale)}` : '';

  switch (trackingType) {
    case 'weight_reps':
      return `${formatDecimal(set.weightKg ?? 0)} kg × ${set.reps ?? 0}${effort}`;
    case 'weighted_bodyweight':
      return `+${formatDecimal(set.weightKg ?? 0)} kg × ${set.reps ?? 0}${effort}`;
    case 'assisted_bodyweight':
      return `-${formatDecimal(set.weightKg ?? 0)} kg × ${set.reps ?? 0}${effort}`;
    case 'bodyweight_reps':
      return `BW × ${set.reps ?? 0}${effort}`;
    case 'duration':
      return `${formatDuration(set.durationSec)}${effort}`;
    case 'weighted_duration':
      return `+${formatDecimal(set.weightKg ?? 0)} kg · ${formatDuration(set.durationSec)}${effort}`;
  }
}
