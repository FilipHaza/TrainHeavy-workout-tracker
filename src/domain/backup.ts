import { formatEffortValue } from './effort';
import { normalizeExerciseMuscles } from './muscles';
import { formatDecimal } from './numbers';
import type {
  BackupPayload,
  BodyWeightEntry,
  Equipment,
  Exercise,
  ExerciseCategory,
  RestDayRecord,
  RoutineDaySlot,
  Settings,
  SetSide,
  SetType,
  Template,
  TemplateExercise,
  TemplateSetBlueprint,
  TrackingType,
  WeeklyRoutine,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './types';

export const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

const VALID_TRACKING_TYPES = new Set<TrackingType>([
  'weight_reps',
  'bodyweight_reps',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'duration',
  'weighted_duration',
]);

const VALID_SET_TYPES = new Set<SetType>(['warmup', 'working', 'dropset', 'failure']);
const VALID_CATEGORIES = new Set<ExerciseCategory>(['strength', 'calisthenics']);
const VALID_EQUIPMENTS = new Set<Equipment>([
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'rings',
  'kettlebell',
  'band',
  'other',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function hasValidSyncMetadata(item: Record<string, unknown>): boolean {
  return (
    isNonEmptyString(item.id) &&
    typeof item.createdAt === 'string' &&
    typeof item.updatedAt === 'string' &&
    isNullableString(item.deletedAt)
  );
}

function sanitizeExercise(raw: unknown): Exercise | null {
  if (!isRecord(raw) || !hasValidSyncMetadata(raw)) return null;
  if (!isNonEmptyString(raw.name)) return null;
  if (typeof raw.trackingType !== 'string' || !VALID_TRACKING_TYPES.has(raw.trackingType as TrackingType)) {
    return null;
  }

  const secondaryRaw = Array.isArray(raw.secondaryMuscles)
    ? raw.secondaryMuscles.filter((m): m is string => typeof m === 'string')
    : [];
  const norm = normalizeExerciseMuscles(
    typeof raw.primaryMuscle === 'string' ? raw.primaryMuscle : 'full_body',
    secondaryRaw,
  );

  const category: ExerciseCategory =
    typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category as ExerciseCategory)
      ? (raw.category as ExerciseCategory)
      : 'strength';

  const equipment: Equipment =
    typeof raw.equipment === 'string' && VALID_EQUIPMENTS.has(raw.equipment as Equipment)
      ? (raw.equipment as Equipment)
      : 'other';

  const defaultRestSec =
    typeof raw.defaultRestSec === 'number' && Number.isFinite(raw.defaultRestSec) && raw.defaultRestSec >= 0
      ? Math.round(raw.defaultRestSec)
      : 90;

  return {
    id: raw.id as string,
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
    deletedAt: raw.deletedAt as string | null,
    name: raw.name,
    trackingType: raw.trackingType as TrackingType,
    category,
    primaryMuscle: norm.primaryMuscle,
    secondaryMuscles: norm.secondaryMuscles,
    equipment,
    isCustom: Boolean(raw.isCustom),
    isArchived: Boolean(raw.isArchived),
    defaultRestSec,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
  };
}

function sanitizeTemplateSet(raw: unknown): TemplateSetBlueprint | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id)) return null;
  const setType: SetType =
    typeof raw.setType === 'string' && VALID_SET_TYPES.has(raw.setType as SetType)
      ? (raw.setType as SetType)
      : 'working';
  return {
    id: raw.id,
    setType,
    targetReps: isNullableFiniteNumber(raw.targetReps) ? raw.targetReps : null,
    targetDurationSec: isNullableFiniteNumber(raw.targetDurationSec) ? raw.targetDurationSec : null,
  };
}

function sanitizeTemplateExercise(raw: unknown): TemplateExercise | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.exerciseId)) {
    return null;
  }
  if (!Array.isArray(raw.sets)) return null;
  const sets: TemplateSetBlueprint[] = [];
  for (const s of raw.sets) {
    const clean = sanitizeTemplateSet(s);
    if (!clean) return null;
    sets.push(clean);
  }
  return {
    id: raw.id,
    exerciseId: raw.exerciseId,
    supersetGroupId: isNullableString(raw.supersetGroupId) ? raw.supersetGroupId : null,
    restSecOverride: isNullableFiniteNumber(raw.restSecOverride) ? raw.restSecOverride : null,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    ...(typeof raw.isUnilateral === 'boolean' ? { isUnilateral: raw.isUnilateral } : {}),
    sets,
  };
}

function sanitizeTemplate(raw: unknown): Template | null {
  if (!isRecord(raw) || !hasValidSyncMetadata(raw)) return null;
  if (!isNonEmptyString(raw.name) || !Array.isArray(raw.exercises)) return null;

  const exercises: TemplateExercise[] = [];
  for (const ex of raw.exercises) {
    const clean = sanitizeTemplateExercise(ex);
    if (!clean) return null;
    exercises.push(clean);
  }

  return {
    id: raw.id as string,
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
    deletedAt: raw.deletedAt as string | null,
    name: raw.name,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    sortOrder: typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder) ? raw.sortOrder : 0,
    exercises,
    lastUsedAt: isNullableString(raw.lastUsedAt) ? raw.lastUsedAt : null,
  };
}

function sanitizeWorkoutSet(raw: unknown): WorkoutSet | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id)) return null;
  const setType: SetType =
    typeof raw.setType === 'string' && VALID_SET_TYPES.has(raw.setType as SetType)
      ? (raw.setType as SetType)
      : 'working';
  const side: SetSide | undefined = raw.side === 'R' || raw.side === 'L' ? raw.side : undefined;
  const pairId = typeof raw.pairId === 'string' && raw.pairId.length > 0 ? raw.pairId : undefined;
  const prFlags = Array.isArray(raw.prFlags)
    ? raw.prFlags.filter(
        (f): f is WorkoutSet['prFlags'][number] =>
          f === 'weight' || f === '1rm' || f === 'reps' || f === 'duration' || f === 'volume',
      )
    : [];

  return {
    id: raw.id,
    setType,
    ...(side ? { side } : {}),
    ...(pairId ? { pairId } : {}),
    weightKg: isNullableFiniteNumber(raw.weightKg) ? raw.weightKg : null,
    reps: isNullableFiniteNumber(raw.reps) ? raw.reps : null,
    durationSec: isNullableFiniteNumber(raw.durationSec) ? raw.durationSec : null,
    rpe: isNullableFiniteNumber(raw.rpe) ? raw.rpe : null,
    completed: Boolean(raw.completed),
    completedAt: isNullableString(raw.completedAt) ? raw.completedAt : null,
    prFlags,
  };
}

function sanitizeWorkoutExercise(raw: unknown): WorkoutExercise | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.exerciseId)) {
    return null;
  }
  if (
    typeof raw.trackingTypeSnapshot !== 'string' ||
    !VALID_TRACKING_TYPES.has(raw.trackingTypeSnapshot as TrackingType)
  ) {
    return null;
  }
  if (!Array.isArray(raw.sets)) return null;
  const sets: WorkoutSet[] = [];
  for (const s of raw.sets) {
    const clean = sanitizeWorkoutSet(s);
    if (!clean) return null;
    sets.push(clean);
  }

  return {
    id: raw.id,
    exerciseId: raw.exerciseId,
    exerciseNameSnapshot:
      typeof raw.exerciseNameSnapshot === 'string' && raw.exerciseNameSnapshot.trim().length > 0
        ? raw.exerciseNameSnapshot
        : 'Exercise',
    trackingTypeSnapshot: raw.trackingTypeSnapshot as TrackingType,
    supersetGroupId: isNullableString(raw.supersetGroupId) ? raw.supersetGroupId : null,
    restSecOverride: isNullableFiniteNumber(raw.restSecOverride) ? raw.restSecOverride : null,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    ...(typeof raw.isUnilateral === 'boolean' ? { isUnilateral: raw.isUnilateral } : {}),
    sets,
  };
}

function sanitizeWorkout(raw: unknown): Workout | null {
  if (!isRecord(raw) || !hasValidSyncMetadata(raw)) return null;
  if (typeof raw.name !== 'string' || typeof raw.startedAt !== 'string') return null;
  if (raw.status !== 'active' && raw.status !== 'completed') return null;
  if (!Array.isArray(raw.exercises)) return null;

  const exercises: WorkoutExercise[] = [];
  for (const ex of raw.exercises) {
    const clean = sanitizeWorkoutExercise(ex);
    if (!clean) return null;
    exercises.push(clean);
  }

  return {
    id: raw.id as string,
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
    deletedAt: raw.deletedAt as string | null,
    name: raw.name,
    templateId: isNullableString(raw.templateId) ? raw.templateId : null,
    status: raw.status,
    startedAt: raw.startedAt,
    completedAt: isNullableString(raw.completedAt) ? raw.completedAt : null,
    durationSec:
      typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec >= 0
        ? Math.round(raw.durationSec)
        : 0,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    exercises,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeBodyWeightEntry(raw: unknown): BodyWeightEntry | null {
  if (!isRecord(raw) || !hasValidSyncMetadata(raw)) return null;
  if (typeof raw.date !== 'string' || !ISO_DATE_RE.test(raw.date)) return null;
  if (typeof raw.weightKg !== 'number' || !Number.isFinite(raw.weightKg) || raw.weightKg <= 0) {
    return null;
  }

  return {
    id: raw.id as string,
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
    deletedAt: raw.deletedAt as string | null,
    date: raw.date,
    weightKg: Math.round(raw.weightKg * 100) / 100,
    note: typeof raw.note === 'string' ? raw.note : '',
  };
}

function sanitizeWeeklyRoutines(raw: unknown): WeeklyRoutine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: WeeklyRoutine[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.name)) continue;
    if (seenIds.has(item.id)) continue;
    if (!Array.isArray(item.days) || item.days.length !== 7) continue;
    if (typeof item.createdAt !== 'string' || typeof item.updatedAt !== 'string') continue;

    const days: RoutineDaySlot[] = [];
    let validDays = true;
    for (const slot of item.days) {
      if (!isRecord(slot)) {
        validDays = false;
        break;
      }
      if (slot.kind === 'rest') {
        days.push({ kind: 'rest' });
      } else if (slot.kind === 'workout') {
        days.push({
          kind: 'workout',
          templateId: isNullableString(slot.templateId) ? slot.templateId : null,
        });
      } else {
        validDays = false;
        break;
      }
    }
    if (!validDays) continue;

    seenIds.add(item.id);
    out.push({
      id: item.id,
      name: item.name.trim().slice(0, 80),
      days: days as WeeklyRoutine['days'],
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return out;
}

function sanitizeRestDayLog(raw: unknown): Record<string, RestDayRecord> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, RestDayRecord> = {};
  for (const [dateKey, val] of Object.entries(raw)) {
    if (!ISO_DATE_RE.test(dateKey) || !isRecord(val)) continue;
    if (typeof val.active !== 'boolean') continue;
    if (val.source !== 'manual' && val.source !== 'routine') continue;
    if (typeof val.updatedAt !== 'string') continue;
    out[dateKey] = {
      active: val.active,
      source: val.source,
      updatedAt: val.updatedAt,
    };
  }
  return out;
}

/**
 * Whitelists and validates Settings fields from an untrusted backup payload.
 */
export function sanitizeBackupSettings(raw: unknown): Settings {
  const rec = isRecord(raw) ? raw : {};
  const defaultRestSec =
    typeof rec.defaultRestSec === 'number' &&
    Number.isFinite(rec.defaultRestSec) &&
    rec.defaultRestSec >= 0 &&
    rec.defaultRestSec <= 3600
      ? Math.round(rec.defaultRestSec)
      : 90;

  const workoutsSinceBackup =
    typeof rec.workoutsSinceBackup === 'number' &&
    Number.isFinite(rec.workoutsSinceBackup) &&
    rec.workoutsSinceBackup >= 0
      ? Math.round(rec.workoutsSinceBackup)
      : 0;

  const heightCm =
    typeof rec.heightCm === 'number' && Number.isFinite(rec.heightCm) && rec.heightCm > 0
      ? Math.round(rec.heightCm)
      : null;

  const targetWeightKg =
    typeof rec.targetWeightKg === 'number' &&
    Number.isFinite(rec.targetWeightKg) &&
    rec.targetWeightKg > 0
      ? Math.round(rec.targetWeightKg * 100) / 100
      : null;

  const weeklyRoutines = sanitizeWeeklyRoutines(rec.weeklyRoutines);
  const activeRoutineId =
    rec.activeRoutineId !== undefined || weeklyRoutines !== undefined
      ? typeof rec.activeRoutineId === 'string' &&
        (!weeklyRoutines || weeklyRoutines.some((r) => r.id === rec.activeRoutineId))
        ? rec.activeRoutineId
        : null
      : undefined;
  const routineLastEvaluatedDate =
    rec.routineLastEvaluatedDate !== undefined
      ? typeof rec.routineLastEvaluatedDate === 'string' &&
        ISO_DATE_RE.test(rec.routineLastEvaluatedDate)
        ? rec.routineLastEvaluatedDate
        : null
      : undefined;
  const restDayLog = sanitizeRestDayLog(rec.restDayLog);

  return {
    id: 'app',
    effortScale: rec.effortScale === 'rir' ? 'rir' : 'rpe',
    defaultRestSec,
    autoStartRestTimer: Boolean(rec.autoStartRestTimer),
    wakeLockDuringRest:
      typeof rec.wakeLockDuringRest === 'boolean' ? rec.wakeLockDuringRest : true,
    timerSoundEnabled: typeof rec.timerSoundEnabled === 'boolean' ? rec.timerSoundEnabled : true,
    lastBackupAt: typeof rec.lastBackupAt === 'string' ? rec.lastBackupAt : null,
    workoutsSinceBackup,
    unit: 'kg',
    hasSeededDefaults: true,
    profileName: typeof rec.profileName === 'string' ? rec.profileName.slice(0, 100) : '',
    heightCm,
    targetWeightKg,
    muscleTaxonomyVersion:
      typeof rec.muscleTaxonomyVersion === 'number' && Number.isFinite(rec.muscleTaxonomyVersion)
        ? Math.round(rec.muscleTaxonomyVersion)
        : undefined,
    ...(weeklyRoutines !== undefined ? { weeklyRoutines } : {}),
    ...(activeRoutineId !== undefined ? { activeRoutineId } : {}),
    ...(routineLastEvaluatedDate !== undefined ? { routineLastEvaluatedDate } : {}),
    ...(restDayLog !== undefined ? { restDayLog } : {}),
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
  };
}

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
  if (rawText.length > MAX_IMPORT_FILE_BYTES) {
    return { valid: false, error: 'Backup file exceeds the 20 MB size limit.' };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed)) {
      return { valid: false, error: 'Invalid JSON object.' };
    }
    if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) {
      return { valid: false, error: 'Unsupported backup schema version.' };
    }
    if (
      !Array.isArray(parsed.exercises) ||
      !Array.isArray(parsed.templates) ||
      !Array.isArray(parsed.workouts)
    ) {
      return { valid: false, error: 'Backup is missing exercises, templates, or workouts arrays.' };
    }
    if (!isRecord(parsed.settings)) {
      return { valid: false, error: 'Backup is missing settings metadata.' };
    }

    const normalizedExercises: Exercise[] = [];
    let activeExercises = 0;
    for (let i = 0; i < parsed.exercises.length; i++) {
      const clean = sanitizeExercise(parsed.exercises[i]);
      if (!clean) {
        return { valid: false, error: `Invalid exercise record at index ${i}.` };
      }
      if (clean.deletedAt === null) activeExercises += 1;
      normalizedExercises.push(clean);
    }

    const templates: Template[] = [];
    let activeTemplates = 0;
    for (let i = 0; i < parsed.templates.length; i++) {
      const clean = sanitizeTemplate(parsed.templates[i]);
      if (!clean) {
        return { valid: false, error: `Invalid template record at index ${i}.` };
      }
      if (clean.deletedAt === null) activeTemplates += 1;
      templates.push(clean);
    }

    const workouts: Workout[] = [];
    let completedWorkouts = 0;
    for (let i = 0; i < parsed.workouts.length; i++) {
      const clean = sanitizeWorkout(parsed.workouts[i]);
      if (!clean) {
        return { valid: false, error: `Invalid workout record at index ${i}.` };
      }
      if (clean.deletedAt === null && clean.status === 'completed') completedWorkouts += 1;
      workouts.push(clean);
    }

    const bodyWeightEntries: BodyWeightEntry[] = [];
    let activeWeights = 0;
    if (parsed.bodyWeightEntries !== undefined) {
      if (!Array.isArray(parsed.bodyWeightEntries)) {
        return { valid: false, error: 'Invalid bodyWeightEntries array in backup.' };
      }
      for (let i = 0; i < parsed.bodyWeightEntries.length; i++) {
        const clean = sanitizeBodyWeightEntry(parsed.bodyWeightEntries[i]);
        if (!clean) {
          return { valid: false, error: `Invalid bodyweight entry at index ${i}.` };
        }
        if (clean.deletedAt === null) activeWeights += 1;
        bodyWeightEntries.push(clean);
      }
    }

    const sanitizedSettings = sanitizeBackupSettings(parsed.settings);
    const exportedAt =
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString();

    return {
      valid: true,
      payload: {
        schemaVersion: parsed.schemaVersion,
        appName: 'TrainHeavy',
        exportedAt,
        exercises: normalizedExercises,
        templates,
        workouts,
        bodyWeightEntries,
        settings: sanitizedSettings,
      },
      stats: {
        exercises: activeExercises,
        templates: activeTemplates,
        completedWorkouts,
        bodyWeightEntries: activeWeights,
        exportedAt,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Failed to parse JSON backup.',
    };
  }
}

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const PLAIN_NUMBER_RE = /^-?\d+(\.\d+)?$/;
const CSV_NEEDS_QUOTES_RE = /[",\n\r]/;
const CSV_QUOTE_RE = /"/g;

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Neutralize spreadsheet formula injection for string values while keeping plain numbers intact
  if (typeof value === 'string' && FORMULA_TRIGGER_RE.test(str) && !PLAIN_NUMBER_RE.test(str)) {
    str = `'${str}`;
  }
  if (CSV_NEEDS_QUOTES_RE.test(str)) {
    return `"${str.replace(CSV_QUOTE_RE, '""')}"`;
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
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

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
  const backupMs = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
  const hasValidBackup = Number.isFinite(backupMs);
  let count = 0;

  for (const w of workouts) {
    if (w.status !== 'completed' || w.deletedAt !== null) continue;
    if (!hasValidBackup) {
      count += 1;
      continue;
    }
    const completedMs = Date.parse(w.completedAt ?? w.startedAt);
    const createdMs = Date.parse(w.createdAt);
    if (Math.max(completedMs, createdMs) > backupMs) {
      count += 1;
    }
  }
  return count;
}
