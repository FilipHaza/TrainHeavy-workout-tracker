import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Dumbbell, Trash2, Trophy } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { toLocalDateKey } from '../../domain/calendar';
import { formatMonthYear, formatShortWeekdayDate } from '../../domain/dates';
import { calculateSetVolume } from '../../domain/metrics';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import { getActiveRoutine, isEffectiveRestDay } from '../../domain/routine';
import type { Workout } from '../../domain/types';
import { countLogicalSets } from '../../domain/unilateral';
import { useAppUiStore } from '../../stores/useAppUiStore';

const AnalyticsView = lazy(() =>
  import('./AnalyticsView').then((m) => ({ default: m.AnalyticsView })),
);

const WEEKDAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

export function HistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const pushToast = useAppUiStore((s) => s.pushToast);

  const monthParam = searchParams.get('month');
  const parsedMonth = monthParam && /^\d{4}-\d{2}$/.test(monthParam)
    ? {
        year: Number(monthParam.slice(0, 4)),
        month: Math.min(11, Math.max(0, Number(monthParam.slice(5, 7)) - 1)),
      }
    : null;

  const [fallbackDate] = useState(() => new Date());
  const viewYear = parsedMonth?.year ?? fallbackDate.getFullYear();
  const viewMonth = parsedMonth?.month ?? fallbackDate.getMonth();
  const selectedDayKey = searchParams.get('day');
  const activeTab = searchParams.get('tab') === 'analytics' ? 'analytics' : 'log';
  const [deletingWorkout, setDeletingWorkout] = useState<Workout | null>(null);

  const setActiveTab = (nextTab: 'log' | 'analytics') => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'log') next.delete('tab');
        else next.set('tab', 'analytics');
        return next;
      },
      { replace: true },
    );
  };

  const setViewMonthYear = (nextYear: number, nextMonth: number) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('month', `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}`);
        return next;
      },
      { replace: true },
    );
  };

  const setSelectedDayKey = (dayKey: string | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!dayKey) next.delete('day');
        else next.set('day', dayKey);
        return next;
      },
      { replace: true },
    );
  };

  const completedWorkouts = useLiveQuery(async () => {
    return workoutRepo.listCompleted();
  }, []);
  const settings = useLiveQuery(async () => settingsRepo.get(), []);

  const workoutCountByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of completedWorkouts ?? []) {
      const key = toLocalDateKey(w.startedAt);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [completedWorkouts]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday-first grid (0 = Mon ... 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ day: number | null; key: string | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ day: null, key: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const filteredWorkouts = useMemo(() => {
    const list = completedWorkouts ?? [];
    if (!selectedDayKey) return list;
    return list.filter((w) => toLocalDateKey(w.startedAt) === selectedDayKey);
  }, [completedWorkouts, selectedDayKey]);

  const prevMonth = () => {
    if (viewMonth === 0) setViewMonthYear(viewYear - 1, 11);
    else setViewMonthYear(viewYear, viewMonth - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) setViewMonthYear(viewYear + 1, 0);
    else setViewMonthYear(viewYear, viewMonth + 1);
  };

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const monthTitle = formatMonthYear(viewYear, viewMonth);
  const activeRoutine = useMemo(() => getActiveRoutine(settings), [settings]);

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-balance text-xl font-extrabold tracking-tight text-[#F4F4F7]">History</h1>
          <p className="text-xs text-[#8E8EA0]">
            {completedWorkouts
              ? `${completedWorkouts.length} completed ${completedWorkouts.length === 1 ? 'workout' : 'workouts'}`
              : 'Loading…'}
          </p>
        </div>
        {activeTab === 'log' && selectedDayKey && (
          <button
            type="button"
            onClick={() => setSelectedDayKey(null)}
            className="rounded-lg bg-[#3B82F6]/15 px-2.5 py-1 text-xs font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 cursor-pointer"
          >
            Clear filter ({formatShortWeekdayDate(selectedDayKey)})
          </button>
        )}
      </header>

      {/* Segmented Log | Analytics Toggle */}
      <div
        role="tablist"
        aria-label="History view"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#121217] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'log'}
          onClick={() => setActiveTab('log')}
          className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            activeTab === 'log'
              ? 'bg-[#3B82F6] text-white'
              : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
          }`}
        >
          Log
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'analytics'}
          onClick={() => setActiveTab('analytics')}
          className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            activeTab === 'analytics'
              ? 'bg-[#3B82F6] text-white'
              : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
          }`}
        >
          Analytics
        </button>
      </div>

      {activeTab === 'analytics' ? (
        completedWorkouts && settings ? (
          <Suspense
            fallback={
              <div className="flex min-h-[30dvh] items-center justify-center text-xs font-semibold text-[#8E8EA0]">
                Loading analytics…
              </div>
            }
          >
            <AnalyticsView completedWorkouts={completedWorkouts} settings={settings} />
          </Suspense>
        ) : (
          <div className="flex min-h-[30dvh] items-center justify-center text-xs font-semibold text-[#8E8EA0]">
            Loading analytics…
          </div>
        )
      ) : (
        <>

      {/* Compact Monthly Calendar */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-[#F4F4F7]">{monthTitle}</span>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-[#555568]">
          {WEEKDAY_HEADERS.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.key) {
              return <div key={`empty-${idx}`} className="h-9" />;
            }
            const count = workoutCountByDay.get(cell.key) ?? 0;
            const isSelected = selectedDayKey === cell.key;
            const isToday = todayKey === cell.key;
            const isRest =
              count === 0 &&
              isEffectiveRestDay(cell.key, {
                restDayLog: settings?.restDayLog,
                activeRoutine,
                todayKey,
              });

            return (
              <button
                key={cell.key}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${formatShortWeekdayDate(cell.key!)}${
                  count > 0
                    ? `, ${count} ${count === 1 ? 'workout' : 'workouts'}`
                    : isRest
                      ? ', rest day'
                      : ''
                }`}
                onClick={() => setSelectedDayKey(isSelected ? null : cell.key)}
                className={`relative flex h-9 flex-col items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#3B82F6] text-white'
                    : count > 0
                      ? 'bg-[#3B82F6]/15 text-[#F4F4F7] hover:bg-[#3B82F6]/25'
                      : isToday
                        ? 'border border-white/20 text-[#F4F4F7]'
                        : 'text-[#8E8EA0] hover:bg-white/[0.04]'
                }`}
              >
                <span>{cell.day}</span>
                {count > 0 ? (
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      isSelected ? 'bg-white' : 'bg-[#3B82F6]'
                    }`}
                  />
                ) : isRest ? (
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      isSelected ? 'bg-white/80' : 'bg-[#F59E0B]/70'
                    }`}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Workouts Feed */}
      {filteredWorkouts.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
          title={selectedDayKey ? 'No workouts on this date' : 'No workouts logged yet'}
          description={
            selectedDayKey
              ? 'Tap another highlighted date or clear the filter to view all workouts.'
              : 'Start your first workout from the Train tab or import your history in Settings.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredWorkouts.map((w) => {
            let volume = 0;
            let setsCount = 0;
            let prCount = 0;
            for (const ex of w.exercises) {
              for (const s of ex.sets) {
                if (s.prFlags.length > 0) prCount += 1;
                if (!s.completed || s.setType === 'warmup') continue;
                setsCount += 1;
                volume += calculateSetVolume(s, ex.trackingTypeSnapshot);
              }
            }
            const dateLabel = formatShortWeekdayDate(w.startedAt);

            return (
              <div
                key={w.id}
                className="content-auto w-full rounded-2xl border border-white/[0.08] bg-[#121217] p-4 transition-colors hover:border-white/[0.15]"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/history/${w.id}`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <h2 className="truncate text-base font-bold text-[#F4F4F7]">{w.name}</h2>
                    <p className="mt-0.5 text-xs text-[#8E8EA0]">{dateLabel}</p>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {prCount > 0 && (
                      <Badge tone="amber">
                        <Trophy className="h-3 w-3" aria-hidden="true" />
                        {prCount} PR{prCount > 1 ? 's' : ''}
                      </Badge>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${w.name}`}
                      onClick={() => setDeletingWorkout(w)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-[#EF4444]/15 hover:text-[#F87171] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <Link
                  to={`/history/${w.id}`}
                  className="mt-3 block w-full text-left"
                >
                  <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums text-[#C4C4D0]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
                      {formatDuration(w.durationSec)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Dumbbell className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
                      {setsCount} working {setsCount === 1 ? 'set' : 'sets'}
                    </span>
                    {volume > 0 && (
                      <span className="font-semibold text-[#60A5FA]">{formatDecimal(volume)} kg</span>
                    )}
                  </div>

                  <div className="mt-3 space-y-1 border-t border-white/[0.06] pt-2.5 text-xs text-[#8E8EA0]">
                    {w.exercises.slice(0, 4).map((ex) => {
                      const working = ex.sets.filter((s) => s.completed && s.setType !== 'warmup');
                      const count =
                        working.length > 0 ? countLogicalSets(working) : countLogicalSets(ex.sets);
                      return (
                        <div key={ex.id} className="truncate">
                          {count}× {ex.exerciseNameSnapshot}
                        </div>
                      );
                    })}
                    {w.exercises.length > 4 && (
                      <div className="text-[11px] text-[#555568]">
                        +{w.exercises.length - 4} more exercises
                      </div>
                    )}
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingWorkout)}
        title="Delete Workout?"
        description={`“${deletingWorkout?.name ?? ''}” will be permanently removed from your workout history.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deletingWorkout) return;
          await workoutRepo.softDeleteWorkout(deletingWorkout.id);
          pushToast(`Deleted “${deletingWorkout.name}”`, 'info');
          setDeletingWorkout(null);
        }}
        onCancel={() => setDeletingWorkout(null)}
      />
        </>
      )}
    </div>
  );
}
