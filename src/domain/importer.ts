import { generateId } from '../lib/id';
import { rirToRpe } from './effort';
import { parseDecimalInput, parseIntegerInput } from './numbers';
import type {
  Exercise,
  SetType,
  TrackingType,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './types';

export const ARROW_AI_EXTRACTION_PROMPT = `Extract all workouts from the attached screenshots of Arrow (Workout & Macro Tracker) into clean CSV format with these exact column headers:
date,workout_name,exercise,set_type,weight_kg,reps,duration_sec,rir,notes

Rules:
- Use YYYY-MM-DD for date.
- Use kg for weight_kg (convert lbs to kg if needed, or put 0 for pure bodyweight). For assisted exercises write negative weight like -20.
- Use working, warmup, dropset, or failure for set_type.
- Leave duration_sec empty unless it is a timed hold (e.g. plank/hang in seconds).
- Output ONLY the CSV inside a single code block with no extra commentary.`;

export interface ParsedCsvData {
  headers: string[];
  rows: Record<string, string>[];
}

/**
 * Parses CSV or semicolon-delimited text (handling quoted fields and newlines inside quotes).
 */
export function parseCsvText(rawText: string): ParsedCsvData {
  const cleaned = rawText
    .replace(/^\uFEFF/, '') // Strip BOM
    .trim();
  if (!cleaned) return { headers: [], rows: [] };

  // Strip optional markdown code fences (```csv ... ```)
  const unfenced = cleaned
    .replace(/^```(?:csv|txt)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();

  // Detect delimiter from first line (comma vs semicolon vs tab)
  const firstLine = unfenced.split(/\r?\n/)[0] ?? '';
  let delimiter = ',';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  if (semiCount > commaCount && semiCount >= tabCount) delimiter = ';';
  else if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < unfenced.length; i += 1) {
    const ch = unfenced[i];
    const next = unfenced[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    matrix.push(row);
  }

  const nonEmptyMatrix = matrix.filter((r) => r.some((c) => c.length > 0));
  if (nonEmptyMatrix.length === 0) return { headers: [], rows: [] };

  const headers = nonEmptyMatrix[0];
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < nonEmptyMatrix.length; i += 1) {
    const values = nonEmptyMatrix[i];
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = values[idx] ?? '';
    });
    rows.push(record);
  }

  return { headers, rows };
}

export interface CsvColumnMapping {
  date: string | null;
  workoutName: string | null;
  exercise: string | null;
  setType: string | null;
  weight: string | null;
  reps: string | null;
  durationSec: string | null;
  rpe: string | null;
  rir: string | null;
  notes: string | null;
}

const DATE_PATTERNS = [/^date$/, /workout.?date/, /started.?at/, /timestamp/, /datum/];
const WORKOUT_NAME_PATTERNS = [/^workout.?name$/, /^workout$/, /^routine/, /^title$/, /^session/];
const EXERCISE_PATTERNS = [/^exercise$/, /exercise.?name/, /movement/, /lift/, /cvik/];
const SET_TYPE_PATTERNS = [/^set.?type$/, /^type$/];
const WEIGHT_PATTERNS = [/^weight/, /^load/, /kg$/, /lbs?$/, /vaha/];
const REPS_PATTERNS = [/^reps?$/, /repetitions/, /opak/];
const DURATION_PATTERNS = [/duration/, /^seconds?$/, /^sec$/, /^time$/];
const RPE_PATTERNS = [/^rpe$/];
const RIR_PATTERNS = [/^rir$/];
const NOTES_PATTERNS = [/^notes?$/, /exercise.?notes/, /comment/];
const APOSTROPHE_RE = /['’]/g;
const NON_ALNUM_RE = /[^a-z0-9]+/g;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function detectCsvColumnMapping(headers: string[]): CsvColumnMapping {
  const find = (patterns: RegExp[]): string | null => {
    for (const p of patterns) {
      const match = headers.find((h) => p.test(h.toLowerCase()));
      if (match) return match;
    }
    return null;
  };

  return {
    date: find(DATE_PATTERNS),
    workoutName: find(WORKOUT_NAME_PATTERNS),
    exercise: find(EXERCISE_PATTERNS),
    setType: find(SET_TYPE_PATTERNS),
    weight: find(WEIGHT_PATTERNS),
    reps: find(REPS_PATTERNS),
    durationSec: find(DURATION_PATTERNS),
    rpe: find(RPE_PATTERNS),
    rir: find(RIR_PATTERNS),
    notes: find(NOTES_PATTERNS),
  };
}

export function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(APOSTROPHE_RE, '')
    .replace(NON_ALNUM_RE, ' ')
    .trim();
}

export interface ExerciseMatchSuggestion {
  rawName: string;
  matchedExerciseId: string | null; // null means create custom exercise
  customTrackingType: TrackingType;
}

export function matchExercisesToLibrary(
  rawNames: string[],
  library: Exercise[],
  sampleRowsByExercise: Map<string, { hasNegativeWeight: boolean; hasPositiveWeight: boolean; hasDuration: boolean; hasReps: boolean }>,
): ExerciseMatchSuggestion[] {
  const activeLib = library.filter((e) => e.deletedAt === null);
  const byNormalized = new Map<string, Exercise>();
  for (const ex of activeLib) {
    byNormalized.set(normalizeExerciseName(ex.name), ex);
  }

  return rawNames.map((rawName) => {
    const norm = normalizeExerciseName(rawName);
    const exact = byNormalized.get(norm);
    if (exact) {
      return {
        rawName,
        matchedExerciseId: exact.id,
        customTrackingType: exact.trackingType,
      };
    }

    // Token containment fallback over already-normalized library entries
    const tokens = norm.split(' ').filter(Boolean);
    let fuzzy: Exercise | undefined;
    if (tokens.length > 0) {
      for (const [libNorm, ex] of byNormalized.entries()) {
        if (libNorm === norm || (tokens.length >= 2 && tokens.every((t) => libNorm.includes(t)))) {
          fuzzy = ex;
          break;
        }
      }
    }

    if (fuzzy) {
      return {
        rawName,
        matchedExerciseId: fuzzy.id,
        customTrackingType: fuzzy.trackingType,
      };
    }

    // Guess best trackingType for new custom exercise
    const stats = sampleRowsByExercise.get(rawName);
    let guessedType: TrackingType = 'weight_reps';
    if (stats) {
      if (stats.hasDuration && !stats.hasReps) {
        guessedType = stats.hasPositiveWeight ? 'weighted_duration' : 'duration';
      } else if (stats.hasNegativeWeight) {
        guessedType = 'assisted_bodyweight';
      } else if (!stats.hasPositiveWeight && stats.hasReps) {
        guessedType = 'bodyweight_reps';
      }
    }

    return {
      rawName,
      matchedExerciseId: null,
      customTrackingType: guessedType,
    };
  });
}

function normalizeSetType(raw: string | undefined): SetType {
  const val = (raw ?? '').trim().toLowerCase();
  if (val === 'w' || val.includes('warm')) return 'warmup';
  if (val === 'd' || val.includes('drop')) return 'dropset';
  if (val === 'f' || val.includes('fail')) return 'failure';
  return 'working';
}

function parseImportDate(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return new Date().toISOString();
  // Try YYYY-MM-DD directly
  if (ISO_DATE_RE.test(trimmed)) {
    return `${trimmed}T12:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return new Date().toISOString();
}

export interface ImportBuildResult {
  workouts: Workout[];
  newCustomExercises: Exercise[];
  totalSets: number;
  earliestDate: string | null;
  latestDate: string | null;
}

export function buildWorkoutsFromCsvRows(params: {
  rows: Record<string, string>[];
  mapping: CsvColumnMapping;
  suggestions: ExerciseMatchSuggestion[];
  library: Exercise[];
  weightUnit?: 'kg' | 'lbs';
}): ImportBuildResult {
  const { rows, mapping, suggestions, library, weightUnit = 'kg' } = params;
  const libMap = new Map(library.map((e) => [e.id, e]));
  const suggestionMap = new Map(suggestions.map((s) => [s.rawName, s]));
  const now = new Date().toISOString();

  const newCustomMap = new Map<string, Exercise>();

  const resolveExercise = (rawName: string): Exercise => {
    const sug = suggestionMap.get(rawName);
    if (sug?.matchedExerciseId && libMap.has(sug.matchedExerciseId)) {
      return libMap.get(sug.matchedExerciseId)!;
    }
    const norm = normalizeExerciseName(rawName);
    if (newCustomMap.has(norm)) {
      return newCustomMap.get(norm)!;
    }
    const trackingType: TrackingType = sug?.customTrackingType ?? 'weight_reps';
    const created: Exercise = {
      id: generateId(),
      name: rawName.trim() || 'Imported Exercise',
      trackingType,
      category:
        trackingType === 'bodyweight_reps' ||
        trackingType === 'weighted_bodyweight' ||
        trackingType === 'duration' ||
        trackingType === 'weighted_duration'
          ? 'calisthenics'
          : 'strength',
      primaryMuscle: 'full_body',
      secondaryMuscles: [],
      equipment: trackingType === 'bodyweight_reps' || trackingType === 'duration' ? 'bodyweight' : 'other',
      isCustom: true,
      isArchived: false,
      defaultRestSec: 90,
      notes: 'Imported custom exercise',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    newCustomMap.set(norm, created);
    return created;
  };

  // Group rows into workouts by (date_day + workoutName)
  const workoutGroups = new Map<
    string,
    {
      dateIso: string;
      name: string;
      exerciseOrder: string[];
      exercisesByKey: Map<string, { exercise: Exercise; notes: string; sets: WorkoutSet[] }>;
    }
  >();

  let totalSets = 0;

  for (const row of rows) {
    const rawExerciseName = mapping.exercise ? row[mapping.exercise]?.trim() : '';
    if (!rawExerciseName) continue;

    const dateIso = parseImportDate(mapping.date ? row[mapping.date] : undefined);
    const dateKey = dateIso.slice(0, 10);
    const workoutName =
      (mapping.workoutName ? row[mapping.workoutName]?.trim() : '') || `Imported Workout (${dateKey})`;
    const groupKey = `${dateKey}::${workoutName}`;

    let group = workoutGroups.get(groupKey);
    if (!group) {
      group = {
        dateIso,
        name: workoutName,
        exerciseOrder: [],
        exercisesByKey: new Map(),
      };
      workoutGroups.set(groupKey, group);
    }

    const exercise = resolveExercise(rawExerciseName);
    const exKey = exercise.id;
    let exGroup = group.exercisesByKey.get(exKey);
    if (!exGroup) {
      exGroup = {
        exercise,
        notes: mapping.notes ? (row[mapping.notes] ?? '').trim() : '',
        sets: [],
      };
      group.exercisesByKey.set(exKey, exGroup);
      group.exerciseOrder.push(exKey);
    }

    const rawWeight = mapping.weight ? parseDecimalInput(row[mapping.weight] ?? '') : null;
    let weightKg = rawWeight;
    if (weightKg !== null) {
      if (weightUnit === 'lbs') {
        weightKg = Math.round(weightKg * 0.453592 * 10) / 10;
      }
      if (exercise.trackingType === 'assisted_bodyweight') {
        weightKg = Math.abs(weightKg);
      } else if (exercise.trackingType === 'bodyweight_reps' || exercise.trackingType === 'duration') {
        weightKg = null;
      }
    }

    const reps = mapping.reps ? parseIntegerInput(row[mapping.reps] ?? '', { min: 0 }) : null;
    const durationSec = mapping.durationSec
      ? parseIntegerInput(row[mapping.durationSec] ?? '', { min: 0 })
      : null;

    let rpe: number | null = null;
    if (mapping.rpe) {
      const parsedRpe = parseDecimalInput(row[mapping.rpe] ?? '', { min: 5, max: 10 });
      if (parsedRpe !== null) rpe = Math.round(parsedRpe * 2) / 2;
    }
    if (rpe === null && mapping.rir) {
      const parsedRir = parseDecimalInput(row[mapping.rir] ?? '', { min: 0, max: 5 });
      if (parsedRir !== null) rpe = Math.round(rirToRpe(parsedRir) * 2) / 2;
    }

    const setType = normalizeSetType(mapping.setType ? row[mapping.setType] : undefined);

    const workoutSet: WorkoutSet = {
      id: generateId(),
      setType,
      weightKg,
      reps,
      durationSec,
      rpe,
      completed: true,
      completedAt: dateIso,
      prFlags: [],
    };

    exGroup.sets.push(workoutSet);
    totalSets += 1;
  }

  const workouts: Workout[] = [];
  for (const group of workoutGroups.values()) {
    const exercises: WorkoutExercise[] = group.exerciseOrder.map((exKey) => {
      const item = group.exercisesByKey.get(exKey)!;
      return {
        id: generateId(),
        exerciseId: item.exercise.id,
        exerciseNameSnapshot: item.exercise.name,
        trackingTypeSnapshot: item.exercise.trackingType,
        supersetGroupId: null,
        restSecOverride: null,
        notes: item.notes,
        sets: item.sets,
      };
    });

    if (exercises.length === 0) continue;

    const workoutSetCount = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);

    workouts.push({
      id: generateId(),
      name: group.name,
      templateId: null,
      status: 'completed',
      startedAt: group.dateIso,
      completedAt: group.dateIso,
      durationSec: Math.max(1800, workoutSetCount * 120), // reasonable default if CSV had no duration
      notes: 'Imported workout',
      exercises,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  const sortedWorkouts = [...workouts].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt),
  );

  return {
    workouts: sortedWorkouts,
    newCustomExercises: Array.from(newCustomMap.values()),
    totalSets,
    earliestDate: sortedWorkouts[0]?.startedAt.slice(0, 10) ?? null,
    latestDate: sortedWorkouts[sortedWorkouts.length - 1]?.startedAt.slice(0, 10) ?? null,
  };
}
