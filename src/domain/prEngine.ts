import { calculateSetVolume, estimate1RM } from './metrics';
import type { PRType, TrackingType, Workout, WorkoutSet } from './types';

export interface ExerciseBaseline {
  hasPriorHistory: boolean;
  bestWeight: number | null;
  minAssistance: number | null;
  best1RM: number | null;
  bestReps: number | null;
  bestDurationSec: number | null;
  bestSetVolume: number | null;
}

export function createEmptyBaseline(): ExerciseBaseline {
  return {
    hasPriorHistory: false,
    bestWeight: null,
    minAssistance: null,
    best1RM: null,
    bestReps: null,
    bestDurationSec: null,
    bestSetVolume: null,
  };
}

function updateBaselineFromSet(
  baseline: ExerciseBaseline,
  set: WorkoutSet,
  trackingType: TrackingType,
): void {
  if (!set.completed || set.setType === 'warmup') return;
  baseline.hasPriorHistory = true;

  if (set.weightKg !== null && set.weightKg >= 0) {
    if (trackingType === 'assisted_bodyweight') {
      if (baseline.minAssistance === null || set.weightKg < baseline.minAssistance) {
        baseline.minAssistance = set.weightKg;
      }
    } else if (
      trackingType === 'weight_reps' ||
      trackingType === 'weighted_bodyweight' ||
      trackingType === 'weighted_duration'
    ) {
      if (baseline.bestWeight === null || set.weightKg > baseline.bestWeight) {
        baseline.bestWeight = set.weightKg;
      }
    }
  }

  if (set.reps !== null && set.reps > 0) {
    if (baseline.bestReps === null || set.reps > baseline.bestReps) {
      baseline.bestReps = set.reps;
    }
  }

  if (set.durationSec !== null && set.durationSec > 0) {
    if (baseline.bestDurationSec === null || set.durationSec > baseline.bestDurationSec) {
      baseline.bestDurationSec = set.durationSec;
    }
  }

  const e1rm = estimate1RM(set.weightKg, set.reps, trackingType);
  if (e1rm !== null && (baseline.best1RM === null || e1rm > baseline.best1RM)) {
    baseline.best1RM = e1rm;
  }

  if (trackingType === 'weight_reps') {
    const vol = calculateSetVolume(set, trackingType);
    if (vol > 0 && (baseline.bestSetVolume === null || vol > baseline.bestSetVolume)) {
      baseline.bestSetVolume = vol;
    }
  }
}

export function computeBestBaseline(
  priorWorkouts: Workout[],
  exerciseId: string,
  trackingType: TrackingType,
): ExerciseBaseline {
  const baseline = createEmptyBaseline();

  for (const w of priorWorkouts) {
    if (w.status !== 'completed' || w.deletedAt !== null) continue;
    for (const ex of w.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const s of ex.sets) {
        updateBaselineFromSet(baseline, s, trackingType);
      }
    }
  }

  return baseline;
}

/**
 * Evaluates PR flags for a single set against a running baseline.
 * First-ever logged session for an exercise establishes the baseline rather than
 * marking every set as a PR. Strictly beating a prior record earns PR flags,
 * and updates the running baseline so later sets in the same workout only trigger
 * if they beat earlier sets in that same workout too.
 */
export function evaluateSetPRsAgainstBaseline(
  set: WorkoutSet,
  trackingType: TrackingType,
  baseline: ExerciseBaseline,
): PRType[] {
  if (!set.completed || set.setType === 'warmup') return [];

  if (!baseline.hasPriorHistory) {
    return [];
  }

  const flags: PRType[] = [];

  switch (trackingType) {
    case 'weight_reps': {
      if (
        set.weightKg !== null &&
        set.weightKg > 0 &&
        baseline.bestWeight !== null &&
        set.weightKg > baseline.bestWeight
      ) {
        flags.push('weight');
        baseline.bestWeight = set.weightKg;
      }
      const e1rm = estimate1RM(set.weightKg, set.reps, trackingType);
      if (e1rm !== null && baseline.best1RM !== null && e1rm > baseline.best1RM) {
        flags.push('1rm');
        baseline.best1RM = e1rm;
      }
      if (set.reps !== null && set.reps > 0 && baseline.bestReps !== null && set.reps > baseline.bestReps) {
        flags.push('reps');
        baseline.bestReps = set.reps;
      }
      const vol = calculateSetVolume(set, trackingType);
      if (vol > 0 && baseline.bestSetVolume !== null && vol > baseline.bestSetVolume) {
        flags.push('volume');
        baseline.bestSetVolume = vol;
      }
      break;
    }

    case 'weighted_bodyweight': {
      if (
        set.weightKg !== null &&
        set.weightKg > 0 &&
        (baseline.bestWeight === null || set.weightKg > baseline.bestWeight)
      ) {
        if (baseline.bestWeight !== null) {
          flags.push('weight');
        }
        baseline.bestWeight = set.weightKg;
      }
      if (set.reps !== null && set.reps > 0 && baseline.bestReps !== null && set.reps > baseline.bestReps) {
        flags.push('reps');
        baseline.bestReps = set.reps;
      }
      break;
    }

    case 'assisted_bodyweight': {
      // Lower assistance magnitude is stronger!
      if (
        set.weightKg !== null &&
        set.weightKg >= 0 &&
        baseline.minAssistance !== null &&
        set.weightKg < baseline.minAssistance
      ) {
        flags.push('weight');
        baseline.minAssistance = set.weightKg;
      }
      if (set.reps !== null && set.reps > 0 && baseline.bestReps !== null && set.reps > baseline.bestReps) {
        flags.push('reps');
        baseline.bestReps = set.reps;
      }
      break;
    }

    case 'bodyweight_reps': {
      if (set.reps !== null && set.reps > 0 && baseline.bestReps !== null && set.reps > baseline.bestReps) {
        flags.push('reps');
        baseline.bestReps = set.reps;
      }
      break;
    }

    case 'duration': {
      if (
        set.durationSec !== null &&
        set.durationSec > 0 &&
        baseline.bestDurationSec !== null &&
        set.durationSec > baseline.bestDurationSec
      ) {
        flags.push('duration');
        baseline.bestDurationSec = set.durationSec;
      }
      break;
    }

    case 'weighted_duration': {
      if (
        set.weightKg !== null &&
        set.weightKg > 0 &&
        baseline.bestWeight !== null &&
        set.weightKg > baseline.bestWeight
      ) {
        flags.push('weight');
        baseline.bestWeight = set.weightKg;
      }
      if (
        set.durationSec !== null &&
        set.durationSec > 0 &&
        baseline.bestDurationSec !== null &&
        set.durationSec > baseline.bestDurationSec
      ) {
        flags.push('duration');
        baseline.bestDurationSec = set.durationSec;
      }
      break;
    }
  }

  return flags;
}

/**
 * Evaluates and stamps prFlags on a single target workout given prior completed workouts.
 * Returns a new Workout copy with updated prFlags.
 */
export function evaluateWorkoutPRs(workout: Workout, priorCompletedWorkouts: Workout[]): Workout {
  const targetTime = Date.parse(workout.startedAt);
  const targetIds = new Set(workout.exercises.map((ex) => ex.exerciseId));
  const baselines = new Map<string, ExerciseBaseline>();

  // Single pass over strictly prior workouts to build baselines for all exercises in `workout`.
  for (const w of priorCompletedWorkouts) {
    if (w.id === workout.id || w.status !== 'completed' || w.deletedAt !== null) continue;
    if (Date.parse(w.startedAt) > targetTime) continue;

    for (const ex of w.exercises) {
      if (!targetIds.has(ex.exerciseId)) continue;
      let baseline = baselines.get(ex.exerciseId);
      if (!baseline) {
        baseline = createEmptyBaseline();
        baselines.set(ex.exerciseId, baseline);
      }
      for (const s of ex.sets) {
        if (!s.completed || s.setType === 'warmup') continue;
        updateBaselineFromSet(baseline, s, ex.trackingTypeSnapshot);
      }
    }
  }

  const updatedExercises = workout.exercises.map((ex) => {
    let baseline = baselines.get(ex.exerciseId);
    if (!baseline) {
      baseline = createEmptyBaseline();
      baselines.set(ex.exerciseId, baseline);
    }

    // Track whether this exercise had prior history BEFORE this workout started
    const hadPrior = baseline.hasPriorHistory;
    const updatedSets = ex.sets.map((s) => {
      if (!s.completed || s.setType === 'warmup') {
        return { ...s, prFlags: [] as PRType[] };
      }
      const flags = hadPrior
        ? evaluateSetPRsAgainstBaseline(s, ex.trackingTypeSnapshot, baseline!)
        : ([] as PRType[]);
      if (!hadPrior) {
        updateBaselineFromSet(baseline!, s, ex.trackingTypeSnapshot);
      }
      return { ...s, prFlags: flags };
    });

    return { ...ex, sets: updatedSets };
  });

  return {
    ...workout,
    exercises: updatedExercises,
  };
}

/**
 * Chronologically recomputes PR flags across ALL completed workouts.
 */
export function recomputeAllWorkoutPRs(workouts: Workout[]): Workout[] {
  const completed = workouts
    .filter((w) => w.status === 'completed' && w.deletedAt === null)
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

  const baselines = new Map<string, ExerciseBaseline>();
  const result = new Map<string, Workout>();

  for (const w of completed) {
    const updatedExercises = w.exercises.map((ex) => {
      let baseline = baselines.get(ex.exerciseId);
      if (!baseline) {
        baseline = createEmptyBaseline();
        baselines.set(ex.exerciseId, baseline);
      }
      const hadPrior = baseline.hasPriorHistory;

      const updatedSets = ex.sets.map((s) => {
        if (!s.completed || s.setType === 'warmup') {
          return { ...s, prFlags: [] as PRType[] };
        }
        const flags = hadPrior
          ? evaluateSetPRsAgainstBaseline(s, ex.trackingTypeSnapshot, baseline!)
          : ([] as PRType[]);
        updateBaselineFromSet(baseline!, s, ex.trackingTypeSnapshot);
        return { ...s, prFlags: flags };
      });

      return { ...ex, sets: updatedSets };
    });

    result.set(w.id, { ...w, exercises: updatedExercises });
  }

  return workouts.map((w) => result.get(w.id) ?? w);
}

export interface ExercisePRSummary {
  totalSessions: number;
  bestWeight: { value: number; date: string } | null;
  minAssistance: { value: number; date: string } | null;
  best1RM: { value: number; date: string } | null;
  bestReps: { value: number; date: string } | null;
  bestDurationSec: { value: number; date: string } | null;
  bestSetVolume: { value: number; date: string } | null;
}

export function extractExercisePRSummary(
  completedWorkouts: Workout[],
  exerciseId: string,
  trackingType: TrackingType,
): ExercisePRSummary {
  const summary: ExercisePRSummary = {
    totalSessions: 0,
    bestWeight: null,
    minAssistance: null,
    best1RM: null,
    bestReps: null,
    bestDurationSec: null,
    bestSetVolume: null,
  };

  for (const w of completedWorkouts) {
    if (w.status !== 'completed' || w.deletedAt !== null) continue;

    let countedSession = false;
    for (const ex of w.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const s of ex.sets) {
        if (!s.completed || s.setType === 'warmup') continue;
        countedSession = true;

        if (s.weightKg !== null && s.weightKg >= 0) {
          if (trackingType === 'assisted_bodyweight') {
            if (!summary.minAssistance || s.weightKg < summary.minAssistance.value) {
              summary.minAssistance = { value: s.weightKg, date: w.startedAt };
            }
          } else if (
            trackingType === 'weight_reps' ||
            trackingType === 'weighted_bodyweight' ||
            trackingType === 'weighted_duration'
          ) {
            if (!summary.bestWeight || s.weightKg > summary.bestWeight.value) {
              summary.bestWeight = { value: s.weightKg, date: w.startedAt };
            }
          }
        }

        if (s.reps !== null && s.reps > 0) {
          if (!summary.bestReps || s.reps > summary.bestReps.value) {
            summary.bestReps = { value: s.reps, date: w.startedAt };
          }
        }

        if (s.durationSec !== null && s.durationSec > 0) {
          if (!summary.bestDurationSec || s.durationSec > summary.bestDurationSec.value) {
            summary.bestDurationSec = { value: s.durationSec, date: w.startedAt };
          }
        }

        const e1rm = estimate1RM(s.weightKg, s.reps, trackingType);
        if (e1rm !== null && (!summary.best1RM || e1rm > summary.best1RM.value)) {
          summary.best1RM = { value: e1rm, date: w.startedAt };
        }

        if (trackingType === 'weight_reps') {
          const vol = calculateSetVolume(s, trackingType);
          if (vol > 0 && (!summary.bestSetVolume || vol > summary.bestSetVolume.value)) {
            summary.bestSetVolume = { value: vol, date: w.startedAt };
          }
        }
      }
    }

    if (countedSession) {
      summary.totalSessions += 1;
    }
  }

  return summary;
}
