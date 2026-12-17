export type TrackingType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'weighted_bodyweight'
  | 'assisted_bodyweight'
  | 'duration'
  | 'weighted_duration';

export type SetType = 'warmup' | 'working' | 'dropset' | 'failure';

export type SetSide = 'R' | 'L';

export type EffortScale = 'rpe' | 'rir';

export type PRType = 'weight' | '1rm' | 'reps' | 'duration' | 'volume';

export type ExerciseCategory = 'strength' | 'calisthenics';

export type MuscleGroup =
  | 'upper_chest'
  | 'lower_chest'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'calves'
  | 'full_body';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'rings'
  | 'kettlebell'
  | 'band'
  | 'other';

export interface SyncMetadata {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Exercise extends SyncMetadata {
  name: string;
  trackingType: TrackingType;
  category: ExerciseCategory;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  isCustom: boolean;
  isArchived: boolean;
  defaultRestSec: number;
  notes: string;
}

export interface TemplateSetBlueprint {
  id: string;
  setType: SetType;
  targetReps: number | null;
  targetDurationSec: number | null;
}

export interface TemplateExercise {
  id: string;
  exerciseId: string;
  supersetGroupId: string | null;
  restSecOverride: number | null;
  notes: string;
  isUnilateral?: boolean;
  sets: TemplateSetBlueprint[];
}

export interface Template extends SyncMetadata {
  name: string;
  notes: string;
  sortOrder: number;
  exercises: TemplateExercise[];
  lastUsedAt: string | null;
}

export interface WorkoutSet {
  id: string;
  setType: SetType;
  side?: SetSide;
  pairId?: string;
  /**
   * weight_reps: total external load in kg.
   * weighted_bodyweight / weighted_duration: added load (+kg).
   * assisted_bodyweight: positive assistance magnitude in kg (rendered as -kg).
   * bodyweight_reps / duration: null.
   */
  weightKg: number | null;
  reps: number | null;
  durationSec: number | null;
  /** Stored canonically as RPE (5.0 - 10.0). RIR views convert via 10 - rpe. */
  rpe: number | null;
  completed: boolean;
  completedAt: string | null;
  prFlags: PRType[];
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exerciseNameSnapshot: string;
  trackingTypeSnapshot: TrackingType;
  supersetGroupId: string | null;
  restSecOverride: number | null;
  notes: string;
  isUnilateral?: boolean;
  sets: WorkoutSet[];
}

export type WorkoutStatus = 'active' | 'completed';

export interface Workout extends SyncMetadata {
  name: string;
  templateId: string | null;
  status: WorkoutStatus;
  startedAt: string;
  completedAt: string | null;
  durationSec: number;
  notes: string;
  exercises: WorkoutExercise[];
}

export interface BodyWeightEntry extends SyncMetadata {
  date: string; // YYYY-MM-DD local date
  weightKg: number;
  note: string;
}

/** Monday = 0 ... Sunday = 6 */
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type RoutineDaySlot =
  | { kind: 'rest' }
  | { kind: 'workout'; templateId: string | null };

export interface WeeklyRoutine {
  id: string;
  name: string;
  days: [
    RoutineDaySlot,
    RoutineDaySlot,
    RoutineDaySlot,
    RoutineDaySlot,
    RoutineDaySlot,
    RoutineDaySlot,
    RoutineDaySlot,
  ];
  createdAt: string;
  updatedAt: string;
}

export interface RestDayRecord {
  active: boolean;
  source: 'manual' | 'routine';
  updatedAt: string;
}

export interface Settings {
  id: 'app';
  effortScale: EffortScale;
  defaultRestSec: number;
  autoStartRestTimer: boolean;
  wakeLockDuringRest: boolean;
  timerSoundEnabled: boolean;
  lastBackupAt: string | null;
  workoutsSinceBackup: number;
  unit: 'kg';
  hasSeededDefaults: boolean;
  profileName?: string;
  heightCm?: number | null;
  targetWeightKg?: number | null;
  muscleTaxonomyVersion?: number;
  weeklyRoutines?: WeeklyRoutine[];
  activeRoutineId?: string | null;
  routineLastEvaluatedDate?: string | null;
  restDayLog?: Record<string, RestDayRecord>;
  updatedAt: string;
}

export interface BackupPayload {
  schemaVersion: 1 | 2;
  appName: 'TrainHeavy';
  exportedAt: string;
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  bodyWeightEntries?: BodyWeightEntry[];
  settings: Settings;
}

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  upper_chest: 'Upper Chest',
  lower_chest: 'Lower Chest',
  front_delts: 'Front Delts',
  side_delts: 'Side Delts',
  rear_delts: 'Rear Delts',
  lats: 'Lats',
  upper_back: 'Upper Back',
  lower_back: 'Lower Back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Obliques',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  adductors: 'Adductors (Groin)',
  calves: 'Calves',
  full_body: 'Full Body',
};

export const MUSCLE_OPTGROUPS: Array<{ label: string; muscles: MuscleGroup[] }> = [
  { label: 'Chest', muscles: ['upper_chest', 'lower_chest'] },
  { label: 'Shoulders', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  { label: 'Back', muscles: ['lats', 'upper_back', 'lower_back'] },
  { label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { label: 'Core', muscles: ['abs', 'obliques'] },
  { label: 'Legs & Hips', muscles: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
  { label: 'Other', muscles: ['full_body'] },
];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
  bodyweight: 'Bodyweight',
  rings: 'Gymnastic Rings',
  kettlebell: 'Kettlebell',
  band: 'Resistance Band',
  other: 'Other',
};

export const TRACKING_TYPE_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight & Reps (kg)',
  bodyweight_reps: 'Bodyweight Reps',
  weighted_bodyweight: 'Weighted Bodyweight (+kg)',
  assisted_bodyweight: 'Assisted Bodyweight (-kg)',
  duration: 'Timed Hold (sec)',
  weighted_duration: 'Weighted Hold (+kg & sec)',
};
