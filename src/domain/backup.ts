import { formatEffortValue } from './effort';
import { normalizeExerciseMuscles } from './muscles';
import { formatDecimal } from './numbers';
import type { BackupPayload, BodyWeightEntry, Exercise, Settings, Template, Workout } from './types';

export function buildBackupPayload(params: {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  bodyWeightEntries?: BodyWeightEntry[];
  settings: Settings;
}): BackupPayload {
  return {
    schemaVersion: 2,
    appName: 'TrainHeavy',
    exportedAt: new Date().toISOString(),
    exercises: params.exercises,
    templates: params.templates,
    workouts: params.workouts,
    bodyWeightEntries: params.bodyWeightEntries ?? [],
    settings: params.settings,
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  stats?: {
    exercises: number;
    templates: number;
    completedWorkouts: number;
    bodyWeightEntries: number;
    exportedAt: string;
  };
}

export function validateBackupPayload(rawText: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Invalid JSON object.' };
    }
    if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) {
      return { valid: false, error: 'Unsupported backup schema version.' };
    }
    if (!Array.isArray(parsed.exercises) || !Array.isArray(parsed.templates) || !Array.isArray(parsed.workouts)) {
      return { valid: false, error: 'Backup is missing exercises, templates, or workouts arrays.' };
    }
    if (!parsed.settings || typeof parsed.settings !== 'object') {
      return { valid: false, error: 'Backup is missing settings metadata.' };
    }

    const normalizedExercises: Exercise[] = parsed.exercises.map((ex) => {
      const norm = normalizeExerciseMuscles(ex.primaryMuscle, ex.secondaryMuscles ?? []);
      return {
        ...ex,
        primaryMuscle: norm.primaryMuscle,
        secondaryMuscles: norm.secondaryMuscles,
      };
    });

    const bodyWeightEntries: BodyWeightEntry[] = Array.isArray(parsed.bodyWeightEntries)
      ? parsed.bodyWeightEntries
      : [];

    const activeExercises = normalizedExercises.filter((e) => e && e.deletedAt === null).length;
    const activeTemplates = parsed.templates.filter((t) => t && t.deletedAt === null).length;
    const completedWorkouts = parsed.workouts.filter(
      (w) => w && w.deletedAt === null && w.status === 'completed',
    ).length;
    const activeWeights = bodyWeightEntries.filter((b) => b && b.deletedAt === null).length;

    return {
      valid: true,
      payload: {
        ...(parsed as BackupPayload),
        exercises: normalizedExercises,
        bodyWeightEntries,
      },
      stats: {
        exercises: activeExercises,
        templates: activeTemplates,
        completedWorkouts,
        bodyWeightEntries: activeWeights,
        exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Failed to parse JSON backup.',
    };
  }
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function workoutsToCsv(workouts: Workout[]): string {
  const headers = [
    'Date',
    'Workout Name',
    'Duration (min)',
    'Exercise',
    'Tracking Type',
    'Superset Group',
    'Set Order',
    'Set Type',
    'Side',
    'Weight (kg)',
    'Reps',
    'Duration (s)',
    'RPE',
    'RIR',
    'PR Flags',
    'Exercise Notes',
    'Workout Notes',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  const completed = workouts
    .filter((w) => w.status === 'completed' && w.deletedAt === null)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  for (const w of completed) {
    const dateStr = w.startedAt.slice(0, 10);
    const durationMin = Math.round(w.durationSec / 60);

    for (const ex of w.exercises) {
      ex.sets.forEach((s, idx) => {
        if (!s.completed) return;
        const rpeStr = s.rpe !== null ? formatEffortValue(s.rpe, 'rpe') : '';
        const rirStr = s.rpe !== null ? formatEffortValue(s.rpe, 'rir') : '';
        const row = [
          dateStr,
          w.name,
          durationMin,
          ex.exerciseNameSnapshot,
          ex.trackingTypeSnapshot,
          ex.supersetGroupId ?? '',
          idx + 1,
          s.setType,
          s.side ?? '',
          s.weightKg !== null ? formatDecimal(s.weightKg) : '',
          s.reps ?? '',
          s.durationSec ?? '',
          rpeStr,
          rirStr,
          s.prFlags.join(';'),
          ex.notes,
          w.notes,
        ];
        rows.push(row.map(escapeCsvCell).join(','));
      });
    }
  }

  return rows.join('\n');
}

export function countWorkoutsSinceBackup(
  workouts: Workout[],
  lastBackupAt: string | null,
): number {
  const activeCompleted = workouts.filter(
    (w) => w.status === 'completed' && w.deletedAt === null,
  );
  if (!lastBackupAt) {
    return activeCompleted.length;
  }
  const backupMs = new Date(lastBackupAt).getTime();
  if (!Number.isFinite(backupMs)) {
    return activeCompleted.length;
  }
  return activeCompleted.filter((w) => {
    const completedMs = new Date(w.completedAt ?? w.startedAt).getTime();
    const createdMs = new Date(w.createdAt).getTime();
    return Math.max(completedMs, createdMs) > backupMs;
  }).length;
}
