import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Flame,
  Moon,
  Play,
  RefreshCw,
  User,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { db } from '../../data/db';
import { bodyWeightRepo } from '../../data/repositories/bodyWeightRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { templateRepo } from '../../data/repositories/templateRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { formatWeekRangeLabel, getWeekDays, toLocalDateKey } from '../../domain/calendar';
import { formatShortWeekdayDateWithYear } from '../../domain/dates';
import { calculateWorkoutTotalVolume } from '../../domain/metrics';
import { computeWorkoutsMuscles } from '../../domain/muscles';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import {
  computeStreakStats,
  getActiveRoutine,
  getDayPlan,
  getEffectiveWeeklyGoal,
  isEffectiveRestDay,
} from '../../domain/routine';
import type { BodyWeightEntry, Workout } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useSyncStore } from '../../stores/useSyncStore';
import { BodyweightSection } from './BodyweightSection';
import { LogWeightSheet } from './LogWeightSheet';
import { ProfileSheet } from './ProfileSheet';

export function HomePage() {
  const navigate = useNavigate();
  const setWorkoutMinimized = useAppUiStore((s) => s.setWorkoutMinimized);
  const pushToast = useAppUiStore((s) => s.pushToast);
  const syncUser = useSyncStore((s) => s.user);
  const syncStatus = useSyncStore((s) => s.status);
  const triggerSync = useSyncStore((s) => s.triggerSync);

  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [editingWeight, setEditingWeight] = useState<BodyWeightEntry | null>(null);

  const settings = useLiveQuery(async () => settingsRepo.get(), []);
  const activeWorkout = useLiveQuery(async () => workoutRepo.getActiveWorkout(), []);
  const completedWorkouts = useLiveQuery(async () => workoutRepo.listCompleted(), []);
  const templates = useLiveQuery(async () => templateRepo.list(), []);
  const bodyWeights = useLiveQuery(async () => bodyWeightRepo.list(), []);
  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const templatesById = useMemo(
    () => new Map((templates ?? []).map((t) => [t.id, t])),
    [templates],
  );

  const todayKey = toLocalDateKey(new Date());
  const weekDays = useMemo(() => getWeekDays(weekOffset), [weekOffset]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const workoutsByDay = useMemo(() => {
    const map = new Map<string, Workout[]>();
    for (const w of completedWorkouts ?? []) {
      const key = toLocalDateKey(w.startedAt);
      const list = map.get(key) ?? [];
      list.push(w);
      map.set(key, list);
    }
    return map;
  }, [completedWorkouts]);

  const completedDateKeys = useMemo(
    () => new Set(workoutsByDay.keys()),
    [workoutsByDay],
  );

  const streakStats = useMemo(() => {
    if (!settings) {
      return {
        currentStreak: 0,
        longestStreak: 0,
        isRestBridgedToday: false,
        weeklyCompleted: 0,
        weeklyGoal: null,
        weeklyStreak: 0,
        avgWorkoutsPerWeek: 0,
      };
    }
    return computeStreakStats({
      completedWorkouts: completedWorkouts ?? [],
      settings,
      todayKey,
    });
  }, [completedWorkouts, settings, todayKey]);

  const activeRoutine = useMemo(() => getActiveRoutine(settings), [settings]);
  const weeklyGoal = useMemo(() => getEffectiveWeeklyGoal(settings), [settings]);

  const todayPlan = useMemo(
    () =>
      getDayPlan(todayKey, {
        completedDateKeys,
        restDayLog: settings?.restDayLog,
        activeRoutine,
        templatesById,
        todayKey,
      }),
    [todayKey, completedDateKeys, settings?.restDayLog, activeRoutine, templatesById],
  );

  const selectedDayPlan = useMemo(() => {
    if (!selectedDayKey) return null;
    return getDayPlan(selectedDayKey, {
      completedDateKeys,
      restDayLog: settings?.restDayLog,
      activeRoutine,
      templatesById,
      todayKey,
    });
  }, [selectedDayKey, completedDateKeys, settings?.restDayLog, activeRoutine, templatesById, todayKey]);

  const isSelectedEffectiveRest = useMemo(() => {
    if (!selectedDayKey) return false;
    return isEffectiveRestDay(selectedDayKey, {
      restDayLog: settings?.restDayLog,
      activeRoutine,
      todayKey,
    });
  }, [selectedDayKey, settings?.restDayLog, activeRoutine, todayKey]);

  const weekWorkouts = useMemo(
    () => weekDays.flatMap((d) => workoutsByDay.get(d.dateKey) ?? []),
    [weekDays, workoutsByDay],
  );

  const handleEditProfile = useCallback(() => setProfileOpen(true), []);
  const handleCloseProfile = useCallback(() => setProfileOpen(false), []);
  const handleAddWeight = useCallback(() => {
    setEditingWeight(null);
    setWeightSheetOpen(true);
  }, []);
  const handleEditWeight = useCallback((entry: BodyWeightEntry) => {
    setEditingWeight(entry);
    setWeightSheetOpen(true);
  }, []);
  const handleCloseWeight = useCallback(() => setWeightSheetOpen(false), []);

  const weeklyMuscles = useMemo(() => {
    if (!exercisesMap) return null;
    return computeWorkoutsMuscles(weekWorkouts, exercisesMap);
  }, [weekWorkouts, exercisesMap]);

  const selectedDayWorkouts = useMemo(() => {
    if (!selectedDayKey) return [];
    return workoutsByDay.get(selectedDayKey) ?? [];
  }, [selectedDayKey, workoutsByDay]);

  const latestWeight = bodyWeights?.[0] ?? null;
  const previousWeight = bodyWeights?.[1] ?? null;
  const weightDelta =
    latestWeight && previousWeight
      ? Math.round((latestWeight.weightKg - previousWeight.weightKg) * 10) / 10
      : null;

  const totalWorkouts = completedWorkouts?.length ?? 0;

  const handleQuickTrain = () => {
    if (activeWorkout) {
      setWorkoutMinimized(false);
    } else {
      navigate('/train');
    }
  };

  const handleStartScheduledTemplate = async (templateId: string | null) => {
    if (activeWorkout) {
      setWorkoutMinimized(false);
      return;
    }
    if (templateId) {
      await workoutRepo.startFromTemplate(templateId);
      setWorkoutMinimized(false);
    } else {
      navigate('/train');
    }
  };

  const handleToggleManualRestDay = async (dateKey: string, nextActive: boolean) => {
    await settingsRepo.setManualRestDay(dateKey, nextActive);
    pushToast(nextActive ? 'Marked as rest day.' : 'Rest day removed.', 'info');
  };

  const handleQuickSync = async () => {
    try {
      const ok = await triggerSync();
      pushToast(ok ? 'Cloud synced!' : 'Offline — will sync when online.', ok ? 'success' : 'warning');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sync failed.', 'danger');
    }
  };

  const greetingTitle = settings?.profileName?.trim()
    ? `Hi, ${settings.profileName.trim()}`
    : 'TrainHeavy';

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-balance truncate text-xl font-extrabold tracking-tight text-[#F4F4F7]">
            {greetingTitle}
          </h1>
          <p className="text-xs text-[#8E8EA0]">Weekly overview &amp; profile</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {syncUser && (
            <button
              type="button"
              onClick={() => void handleQuickSync()}
              disabled={syncStatus === 'syncing'}
              aria-label="Sync with cloud"
              title="Sync with cloud"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121217] hover:bg-[#1B1B24] cursor-pointer ${
                syncStatus === 'synced'
                  ? 'text-[#10B981]'
                  : syncStatus === 'offline'
                    ? 'text-[#F59E0B]'
                    : syncStatus === 'error'
                      ? 'text-[#EF4444]'
                      : 'text-[#60A5FA]'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <span className="inline-flex motion-safe:animate-spin" aria-hidden="true">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </span>
              ) : syncStatus === 'offline' ? (
                <CloudOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Cloud className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Edit profile"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121217] text-[#C4C4D0] hover:bg-[#1B1B24] hover:text-[#F4F4F7] cursor-pointer"
          >
            <User className="h-4 w-4" aria-hidden="true" />
          </button>
          <Button size="sm" onClick={handleQuickTrain}>
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {activeWorkout ? 'Resume' : 'Train'}
          </Button>
        </div>
      </header>

      {/* Today's Plan Strip */}
      {(() => {
        const todayWorkouts = workoutsByDay.get(todayKey) ?? [];
        if (activeWorkout) {
          return (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#60A5FA]">
                  In Progress
                </div>
                <div className="truncate text-sm font-bold text-[#F4F4F7]">{activeWorkout.name}</div>
              </div>
              <Button size="sm" onClick={() => setWorkoutMinimized(false)}>
                Resume
              </Button>
            </section>
          );
        }
        if (todayWorkouts.length > 0) {
          return (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#34D399]">
                  Done Today
                </div>
                <div className="truncate text-sm font-bold text-[#F4F4F7]">
                  {todayWorkouts[0].name}
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={handleQuickTrain}>
                Train
              </Button>
            </section>
          );
        }
        if (todayPlan.status === 'workout_scheduled') {
          return (
            <section className="flex items-center justify-between gap-2 rounded-2xl border border-[#3B82F6]/30 bg-[#121217] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#60A5FA]">
                  Today&apos;s Plan
                </div>
                <div className="truncate text-sm font-bold text-[#F4F4F7]">
                  {todayPlan.template?.name ?? 'Any Workout'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleToggleManualRestDay(todayKey, true)}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  Rest
                </Button>
                <Button
                  size="sm"
                  onClick={() => void handleStartScheduledTemplate(todayPlan.templateId)}
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Train
                </Button>
              </div>
            </section>
          );
        }
        if (todayPlan.status === 'rest_logged' || todayPlan.status === 'rest_scheduled') {
          return (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/25 bg-[#121217] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#FBBF24]">
                  Today · {todayPlan.isManualRest ? 'Logged' : 'Scheduled'}
                </div>
                <div className="truncate text-sm font-bold text-[#F4F4F7]">Rest Day</div>
              </div>
              <Button size="sm" variant="secondary" onClick={handleQuickTrain}>
                Train
              </Button>
            </section>
          );
        }
        return (
          <section className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#121217] px-4 py-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
                Today
              </div>
              <div className="truncate text-sm font-bold text-[#F4F4F7]">Ready to train</div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void handleToggleManualRestDay(todayKey, true)}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Rest
              </Button>
              <Button size="sm" onClick={handleQuickTrain}>
                Train
              </Button>
            </div>
          </section>
        );
      })()}

      {/* Summary Stats Strip */}
      <section className="grid grid-cols-3 gap-2.5">
        <Link
          to="/history?tab=analytics"
          className="flex flex-col justify-start rounded-2xl border border-white/[0.08] bg-[#121217] p-3 text-left hover:bg-[#16161D] cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase leading-tight tracking-wider text-[#8E8EA0]">
            <Flame className="h-3 w-3 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            Streak
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F7]">
            {streakStats.currentStreak}
            <span className="ml-0.5 text-xs font-semibold text-[#8E8EA0]">d</span>
          </div>
          <div className="mt-0.5 truncate text-[10px] text-[#8E8EA0]">
            {streakStats.isRestBridgedToday
              ? 'Rest day bridged'
              : `Best: ${streakStats.longestStreak}d`}
          </div>
        </Link>

        <div className="flex flex-col justify-start rounded-2xl border border-white/[0.08] bg-[#121217] p-3">
          <div className="text-[10px] font-bold uppercase leading-tight tracking-wider text-[#8E8EA0]">
            {weekOffset === 0 ? 'Workouts This Week' : 'Workouts In Week'}
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#3B82F6]">
            {weekWorkouts.length}
            {weeklyGoal !== null && (
              <span className="text-xs font-semibold text-[#8E8EA0]"> / {weeklyGoal}</span>
            )}
          </div>
          {weeklyGoal !== null ? (
            <>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className={`h-full rounded-full transition-all ${
                    weekWorkouts.length >= weeklyGoal ? 'bg-[#10B981]' : 'bg-[#3B82F6]'
                  }`}
                  style={{ width: `${Math.min(100, Math.round((weekWorkouts.length / weeklyGoal) * 100))}%` }}
                />
              </div>
              <div className="mt-1 text-[10px] text-[#555568]">Total: {totalWorkouts}</div>
            </>
          ) : (
            <div className="mt-0.5 text-[10px] text-[#555568]">
              {weekWorkouts.length === 1 ? 'session' : 'sessions'} · Total: {totalWorkouts}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingWeight(null);
            setWeightSheetOpen(true);
          }}
          className="flex flex-col justify-start rounded-2xl border border-white/[0.08] bg-[#121217] p-3 text-left hover:bg-[#16161D] cursor-pointer transition-colors"
        >
          <div className="text-[10px] font-bold uppercase leading-tight tracking-wider text-[#8E8EA0]">
            Bodyweight
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F7]">
            {latestWeight ? `${formatDecimal(latestWeight.weightKg)}` : '—'}
            {latestWeight && <span className="ml-0.5 text-xs font-semibold text-[#8E8EA0]">kg</span>}
          </div>
          <div className="mt-0.5 text-[10px] tabular-nums text-[#8E8EA0]">
            {weightDelta !== null
              ? `${weightDelta > 0 ? '+' : ''}${formatDecimal(weightDelta)} kg`
              : latestWeight
                ? 'Tap to log'
                : '+ Log weight'}
          </div>
        </button>
      </section>

      {/* Weekly Calendar (Mo - Su) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
              Weekly Calendar
            </h2>
            <p className="mt-0.5 text-sm font-bold text-[#F4F4F7]">{weekRangeLabel}</p>
          </div>

          <div className="flex items-center gap-1.5">
            {weekOffset !== 0 && (
              <button
                type="button"
                onClick={() => {
                  setWeekOffset(0);
                  setSelectedDayKey(null);
                }}
                className="rounded-lg bg-[#3B82F6]/15 px-2.5 py-1 text-[11px] font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 cursor-pointer"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWeekOffset((w) => w - 1);
                setSelectedDayKey(null);
              }}
              aria-label="Previous week"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekOffset((w) => w + 1);
                setSelectedDayKey(null);
              }}
              aria-label="Next week"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((day) => {
            const dayWorkouts = workoutsByDay.get(day.dateKey) ?? [];
            const hasWorkout = dayWorkouts.length > 0;
            const isSelected = selectedDayKey === day.dateKey;
            const dayPlan = getDayPlan(day.dateKey, {
              completedDateKeys,
              restDayLog: settings?.restDayLog,
              activeRoutine,
              templatesById,
              todayKey,
            });
            const isRest = dayPlan.status === 'rest_logged' || dayPlan.status === 'rest_scheduled';
            const isScheduledWorkout = dayPlan.status === 'workout_scheduled';

            const ariaStatus = hasWorkout
              ? `, ${dayWorkouts.length} ${dayWorkouts.length === 1 ? 'workout' : 'workouts'}`
              : isRest
                ? ', rest day'
                : isScheduledWorkout
                  ? `, planned ${dayPlan.template?.name ?? 'workout'}`
                  : '';

            return (
              <button
                key={day.dateKey}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${formatShortWeekdayDateWithYear(day.dateKey)}${ariaStatus}`}
                onClick={() =>
                  setSelectedDayKey((prev) => (prev === day.dateKey ? null : day.dateKey))
                }
                className={`flex flex-col items-center justify-center rounded-xl py-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                    : hasWorkout
                      ? 'bg-[#3B82F6]/15 text-[#F4F4F7] border border-[#3B82F6]/30 hover:bg-[#3B82F6]/25'
                      : isRest
                        ? 'bg-[#F59E0B]/10 text-[#F4F4F7] border border-[#F59E0B]/20 hover:bg-[#F59E0B]/15'
                        : day.isToday
                          ? 'border border-white/25 bg-[#1B1B24]/60 text-[#F4F4F7] hover:bg-[#1B1B24]'
                          : 'bg-[#1B1B24]/40 text-[#8E8EA0] hover:bg-[#1B1B24]'
                }`}
              >
                <span
                  className={`text-[10px] font-bold uppercase ${
                    isSelected ? 'text-white/90' : 'text-[#8E8EA0]'
                  }`}
                >
                  {day.weekdayShort}
                </span>
                <span className="mt-1 text-sm font-bold tabular-nums">{day.dayNum}</span>
                <span
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                    hasWorkout
                      ? isSelected
                        ? 'bg-white'
                        : 'bg-[#10B981]'
                      : isRest
                        ? isSelected
                          ? 'bg-white/80'
                          : 'bg-[#F59E0B]'
                        : isScheduledWorkout
                          ? isSelected
                            ? 'border border-white'
                            : 'border border-[#60A5FA]'
                          : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Selected day detail */}
        {selectedDayKey && (
          <div className="border-t border-white/[0.06] pt-3 space-y-2">
            {selectedDayWorkouts.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#1B1B24]/60 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F4F4F7]">
                    {formatShortWeekdayDateWithYear(selectedDayKey)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8E8EA0]">
                    {selectedDayPlan?.status === 'workout_scheduled'
                      ? `Planned: ${selectedDayPlan.template?.name ?? 'Any Workout'}`
                      : selectedDayPlan?.status === 'rest_logged'
                        ? 'Rest Day (Logged)'
                        : selectedDayPlan?.status === 'rest_scheduled'
                          ? 'Rest Day (Scheduled)'
                          : 'No workout logged'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedDayKey === todayKey &&
                    selectedDayPlan?.status === 'workout_scheduled' &&
                    !activeWorkout && (
                      <Button
                        size="sm"
                        onClick={() => void handleStartScheduledTemplate(selectedDayPlan.templateId)}
                      >
                        Start
                      </Button>
                    )}
                  {selectedDayKey <= todayKey && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void handleToggleManualRestDay(selectedDayKey, !isSelectedEffectiveRest)
                      }
                    >
                      {isSelectedEffectiveRest ? 'Remove Rest Day' : 'Mark Rest Day'}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              selectedDayWorkouts.map((w) => {
                const vol = calculateWorkoutTotalVolume(w);
                return (
                  <Link
                    key={w.id}
                    to={`/history/${w.id}`}
                    className="flex w-full items-center justify-between rounded-xl bg-[#1B1B24]/80 px-3 py-2.5 text-left hover:bg-[#1B1B24] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#F4F4F7]">{w.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-[#8E8EA0]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatDuration(w.durationSec)}
                        </span>
                        {vol > 0 && <span>· {formatDecimal(vol)} kg</span>}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#8E8EA0]" aria-hidden="true" />
                  </Link>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Weekly Muscle Body Map */}
      {weeklyMuscles && (
        <MuscleBodyMap
          primary={weeklyMuscles.primary}
          secondary={weeklyMuscles.secondary}
          intensityByMuscle={weeklyMuscles.intensityByMuscle}
          muscleTags={weeklyMuscles.muscleTags}
          title={weekOffset === 0 ? 'Muscles Trained This Week' : `Muscles (${weekRangeLabel})`}
          emptyNote="No completed workouts in this week yet. Start a workout to light up worked muscles."
        />
      )}

      {/* My Profile & Bodyweight Tracker */}
      <BodyweightSection
        settings={settings}
        bodyWeights={bodyWeights}
        onEditProfile={handleEditProfile}
        onAddWeight={handleAddWeight}
        onEditWeight={handleEditWeight}
      />

      {profileOpen && settings && (
        <ProfileSheet open onClose={handleCloseProfile} settings={settings} />
      )}

      {weightSheetOpen && (
        <LogWeightSheet
          key={editingWeight?.id ?? 'new'}
          open
          onClose={handleCloseWeight}
          editingEntry={editingWeight}
          latestWeightKg={latestWeight?.weightKg ?? null}
        />
      )}
    </div>
  );
}
