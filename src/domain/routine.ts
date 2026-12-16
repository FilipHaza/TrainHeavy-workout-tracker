import { getMondayOfWeek, toLocalDateKey } from './calendar';
import type {
  RestDayRecord,
  Settings,
  Template,
  WeekdayIndex,
  WeeklyRoutine,
  Workout,
} from './types';

export const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const WEEKDAY_SHORT = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

export function createDefaultWeeklyRoutine(): WeeklyRoutine {
  return {
    enabled: false,
    days: [
      { kind: 'workout', templateId: 'tpl-upper-a' },
      { kind: 'workout', templateId: 'tpl-lower-a' },
      { kind: 'rest' },
      { kind: 'workout', templateId: 'tpl-calisthenics-core' },
      { kind: 'rest' },
      { kind: 'rest' },
      { kind: 'rest' },
    ],
    lastEvaluatedDate: null,
  };
}

export function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function getWeekdayIndex(dateKey: string): WeekdayIndex {
  return ((parseDateKeyLocal(dateKey).getDay() + 6) % 7) as WeekdayIndex;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKeyLocal(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

export function diffDaysBetweenDateKeys(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

export function getEffectiveWeeklyGoal(
  settings: Pick<Settings, 'weeklyRoutine' | 'weeklyGoalWorkouts'>,
): number {
  if (settings.weeklyRoutine?.enabled) {
    const workoutDays = settings.weeklyRoutine.days.filter((s) => s.kind === 'workout').length;
    return Math.max(1, workoutDays);
  }
  return Math.min(7, Math.max(1, Math.round(settings.weeklyGoalWorkouts ?? 3)));
}

export function materializeScheduledRestDays(params: {
  routine: WeeklyRoutine | undefined;
  restDayLog: Record<string, RestDayRecord> | undefined;
  completedDateKeys: Set<string>;
  todayKey: string;
  nowIso: string;
}): {
  nextRoutine: WeeklyRoutine | undefined;
  nextRestDayLog: Record<string, RestDayRecord>;
  changed: boolean;
} {
  const { routine, restDayLog, completedDateKeys, todayKey, nowIso } = params;
  if (!routine || !routine.enabled) {
    return {
      nextRoutine: routine,
      nextRestDayLog: restDayLog ?? {},
      changed: false,
    };
  }

  if (routine.lastEvaluatedDate === null) {
    return {
      nextRoutine: {
        ...routine,
        lastEvaluatedDate: todayKey,
      },
      nextRestDayLog: { ...(restDayLog ?? {}) },
      changed: true,
    };
  }

  if (routine.lastEvaluatedDate >= todayKey) {
    return {
      nextRoutine: routine,
      nextRestDayLog: restDayLog ?? {},
      changed: false,
    };
  }

  const minStartKey = addDaysToDateKey(todayKey, -365);
  const startKey =
    routine.lastEvaluatedDate > minStartKey ? routine.lastEvaluatedDate : minStartKey;
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  const nextLog: Record<string, RestDayRecord> = { ...(restDayLog ?? {}) };
  let cur = startKey;
  while (cur <= yesterdayKey) {
    const slot = routine.days[getWeekdayIndex(cur)];
    if (
      slot.kind === 'rest' &&
      !completedDateKeys.has(cur) &&
      nextLog[cur] === undefined
    ) {
      nextLog[cur] = {
        active: true,
        source: 'routine',
        updatedAt: nowIso,
      };
    }
    cur = addDaysToDateKey(cur, 1);
  }

  return {
    nextRoutine: {
      ...routine,
      lastEvaluatedDate: todayKey,
    },
    nextRestDayLog: nextLog,
    changed: true,
  };
}

export function isEffectiveRestDay(
  dateKey: string,
  params: {
    restDayLog?: Record<string, RestDayRecord>;
    routine?: WeeklyRoutine;
    todayKey: string;
  },
): boolean {
  const rec = params.restDayLog?.[dateKey];
  if (rec !== undefined) {
    return rec.active === true;
  }
  if (dateKey >= params.todayKey && params.routine?.enabled) {
    return params.routine.days[getWeekdayIndex(dateKey)].kind === 'rest';
  }
  return false;
}

export type DayPlanStatus =
  | 'completed'
  | 'rest_logged'
  | 'rest_scheduled'
  | 'workout_scheduled'
  | 'none';

export interface DayPlan {
  status: DayPlanStatus;
  template: Template | null;
  templateId: string | null;
  isManualRest: boolean;
  isScheduledRest: boolean;
}

export function getDayPlan(
  dateKey: string,
  params: {
    completedDateKeys: Set<string>;
    restDayLog?: Record<string, RestDayRecord>;
    routine?: WeeklyRoutine;
    templatesById: Map<string, Template>;
    todayKey: string;
  },
): DayPlan {
  const { completedDateKeys, restDayLog, routine, templatesById, todayKey } = params;

  if (completedDateKeys.has(dateKey)) {
    return {
      status: 'completed',
      template: null,
      templateId: null,
      isManualRest: false,
      isScheduledRest: false,
    };
  }

  const rec = restDayLog?.[dateKey];
  if (rec?.active === true) {
    return {
      status: 'rest_logged',
      template: null,
      templateId: null,
      isManualRest: rec.source === 'manual',
      isScheduledRest: rec.source === 'routine',
    };
  }

  if (dateKey >= todayKey && routine?.enabled) {
    const slot = routine.days[getWeekdayIndex(dateKey)];
    if (slot.kind === 'rest') {
      if (rec?.active === false) {
        return {
          status: 'none',
          template: null,
          templateId: null,
          isManualRest: false,
          isScheduledRest: false,
        };
      }
      return {
        status: 'rest_scheduled',
        template: null,
        templateId: null,
        isManualRest: false,
        isScheduledRest: true,
      };
    }

    const template = slot.templateId ? (templatesById.get(slot.templateId) ?? null) : null;
    return {
      status: 'workout_scheduled',
      template,
      templateId: template ? template.id : null,
      isManualRest: false,
      isScheduledRest: false,
    };
  }

  return {
    status: 'none',
    template: null,
    templateId: null,
    isManualRest: false,
    isScheduledRest: false,
  };
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  isRestBridgedToday: boolean;
  weeklyCompleted: number;
  weeklyGoal: number;
  weeklyStreak: number;
  avgWorkoutsPerWeek: number;
}

export function computeStreakStats(params: {
  completedWorkouts: Workout[];
  settings: Pick<Settings, 'weeklyRoutine' | 'weeklyGoalWorkouts' | 'restDayLog'>;
  todayKey: string;
}): StreakStats {
  const { completedWorkouts, settings, todayKey } = params;
  const valid = completedWorkouts.filter((w) => w.status === 'completed' && w.deletedAt === null);

  const completedDateKeys = new Set<string>();
  const sessionsByMonday = new Map<string, number>();

  for (const w of valid) {
    const dateKey = toLocalDateKey(w.startedAt);
    completedDateKeys.add(dateKey);
    const mondayKey = toLocalDateKey(getMondayOfWeek(new Date(w.startedAt)));
    sessionsByMonday.set(mondayKey, (sessionsByMonday.get(mondayKey) ?? 0) + 1);
  }

  const weeklyGoal = getEffectiveWeeklyGoal(settings);
  const currentMondayKey = toLocalDateKey(getMondayOfWeek(parseDateKeyLocal(todayKey)));
  const weeklyCompleted = sessionsByMonday.get(currentMondayKey) ?? 0;

  if (completedDateKeys.size === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      isRestBridgedToday: false,
      weeklyCompleted,
      weeklyGoal,
      weeklyStreak: 0,
      avgWorkoutsPerWeek: 0,
    };
  }

  let earliestKey = '';
  for (const key of completedDateKeys) {
    if (!earliestKey || key < earliestKey) {
      earliestKey = key;
    }
  }

  const restParams = {
    restDayLog: settings.restDayLog,
    routine: settings.weeklyRoutine,
    todayKey,
  };

  // Current streak (with today grace period)
  const todayHasWorkout = completedDateKeys.has(todayKey);
  const todayIsRest = !todayHasWorkout && isEffectiveRestDay(todayKey, restParams);

  let cur = todayHasWorkout || todayIsRest ? todayKey : addDaysToDateKey(todayKey, -1);
  let currentStreak = 0;
  let consecutiveRest = 0;

  while (cur >= earliestKey) {
    if (completedDateKeys.has(cur)) {
      currentStreak += 1;
      consecutiveRest = 0;
    } else if (isEffectiveRestDay(cur, restParams)) {
      consecutiveRest += 1;
      if (consecutiveRest >= 7) {
        break;
      }
    } else {
      break;
    }
    cur = addDaysToDateKey(cur, -1);
  }

  const isRestBridgedToday = !todayHasWorkout && todayIsRest && currentStreak > 0;

  // Longest streak (chronological scan from earliest workout through todayKey)
  let longestStreak = 0;
  let running = 0;
  let runningRest = 0;
  let scanKey = earliestKey;
  while (scanKey <= todayKey) {
    if (completedDateKeys.has(scanKey)) {
      running += 1;
      runningRest = 0;
      if (running > longestStreak) {
        longestStreak = running;
      }
    } else if (isEffectiveRestDay(scanKey, restParams)) {
      runningRest += 1;
      if (runningRest >= 7) {
        running = 0;
      }
    } else {
      running = 0;
      runningRest = 0;
    }
    scanKey = addDaysToDateKey(scanKey, 1);
  }

  // Weekly streak (consecutive Mon-Sun weeks meeting weeklyGoal)
  const earliestMondayKey = toLocalDateKey(getMondayOfWeek(parseDateKeyLocal(earliestKey)));
  let weeklyStreak = 0;
  let wk =
    weeklyCompleted >= weeklyGoal
      ? currentMondayKey
      : addDaysToDateKey(currentMondayKey, -7);

  while (wk >= earliestMondayKey) {
    if ((sessionsByMonday.get(wk) ?? 0) >= weeklyGoal) {
      weeklyStreak += 1;
      wk = addDaysToDateKey(wk, -7);
    } else {
      break;
    }
  }

  // 8-week average (or active span if newer)
  const activeWeeks = Math.min(
    8,
    Math.max(1, Math.floor(diffDaysBetweenDateKeys(earliestMondayKey, currentMondayKey) / 7) + 1),
  );
  let totalInWindow = 0;
  for (let i = 0; i < activeWeeks; i += 1) {
    const bucketKey = addDaysToDateKey(currentMondayKey, -i * 7);
    totalInWindow += sessionsByMonday.get(bucketKey) ?? 0;
  }
  const avgWorkoutsPerWeek = Math.round((totalInWindow / activeWeeks) * 10) / 10;

  return {
    currentStreak,
    longestStreak,
    isRestBridgedToday,
    weeklyCompleted,
    weeklyGoal,
    weeklyStreak,
    avgWorkoutsPerWeek,
  };
}
