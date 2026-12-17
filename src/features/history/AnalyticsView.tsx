import { useLiveQuery } from 'dexie-react-hooks';
import { Flame } from 'lucide-react';
import { useMemo, useState } from 'react';
import { db } from '../../data/db';
import {
  computeMuscleRegionDistribution,
  computeWeeklyTrends,
  type AnalyticsRange,
} from '../../domain/analytics';
import { toLocalDateKey } from '../../domain/calendar';
import { formatDecimal } from '../../domain/numbers';
import { computeStreakStats } from '../../domain/routine';
import type { Settings, Workout } from '../../domain/types';
import { MuscleDistributionChart } from './MuscleDistributionChart';
import WeeklyTrendsChart, { type WeeklyTrendMetric } from './WeeklyTrendsChart';

interface AnalyticsViewProps {
  completedWorkouts: Workout[];
  settings: Settings;
}

const TREND_METRICS: Array<{ key: WeeklyTrendMetric; label: string }> = [
  { key: 'volumeKg', label: 'Volume' },
  { key: 'workingSets', label: 'Sets' },
  { key: 'sessions', label: 'Workouts' },
];

const RANGE_OPTIONS: Array<{ key: AnalyticsRange; label: string }> = [
  { key: '30d', label: '30d' },
  { key: '90d', label: '90d' },
  { key: 'all', label: 'All' },
];

export function AnalyticsView({ completedWorkouts, settings }: AnalyticsViewProps) {
  const [trendMetric, setTrendMetric] = useState<WeeklyTrendMetric>('volumeKg');
  const [muscleRange, setMuscleRange] = useState<AnalyticsRange>('30d');

  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const todayKey = toLocalDateKey(new Date());

  const streakStats = useMemo(
    () =>
      computeStreakStats({
        completedWorkouts,
        settings,
        todayKey,
      }),
    [completedWorkouts, settings, todayKey],
  );

  const weeklyTrends = useMemo(
    () => computeWeeklyTrends(completedWorkouts, 12),
    [completedWorkouts],
  );

  const hasTrendData = useMemo(
    () => weeklyTrends.some((t) => t.sessions > 0),
    [weeklyTrends],
  );

  const workDistribution = useMemo(() => {
    const map = exercisesMap ?? new Map();
    return computeMuscleRegionDistribution(completedWorkouts, map, muscleRange);
  }, [completedWorkouts, exercisesMap, muscleRange]);

  return (
    <div className="space-y-4">
      {/* 1. Consistency & Streak */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            <Flame className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
            Current Streak
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F7]">
            {streakStats.currentStreak}{' '}
            <span className="text-xs font-semibold text-[#8E8EA0]">
              {streakStats.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#8E8EA0]">
            {streakStats.isRestBridgedToday ? 'Rest day bridged' : 'Active workout streak'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            Longest Streak
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F7]">
            {streakStats.longestStreak}{' '}
            <span className="text-xs font-semibold text-[#8E8EA0]">
              {streakStats.longestStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#8E8EA0]">All-time best</div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            Workouts This Week
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#3B82F6]">
            {streakStats.weeklyCompleted}
            {streakStats.weeklyGoal !== null ? (
              <span className="text-xs font-semibold text-[#8E8EA0]">
                {' '}
                / {streakStats.weeklyGoal}
              </span>
            ) : (
              <span className="ml-1 text-xs font-semibold text-[#8E8EA0]">
                {streakStats.weeklyCompleted === 1 ? 'session' : 'sessions'}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-[#8E8EA0]">
            {streakStats.weeklyGoal === null
              ? 'No active routine'
              : streakStats.weeklyStreak > 0
                ? `${streakStats.weeklyStreak} wk routine streak`
                : 'Routine target'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            8-Week Avg
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#10B981]">
            {formatDecimal(streakStats.avgWorkoutsPerWeek)}{' '}
            <span className="text-xs font-semibold text-[#8E8EA0]">/ wk</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#8E8EA0]">Sessions per week</div>
        </div>
      </section>

      {/* 2. Weekly Trends (12 Weeks) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
              Weekly Trends (12w)
            </h2>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1B1B24] p-0.5">
            {TREND_METRICS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={trendMetric === opt.key}
                onClick={() => setTrendMetric(opt.key)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                  trendMetric === opt.key
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {hasTrendData ? (
          <WeeklyTrendsChart data={weeklyTrends} metric={trendMetric} />
        ) : (
          <div className="rounded-xl bg-[#1B1B24]/50 p-4 text-center text-xs text-[#8E8EA0]">
            Log a workout to see your 12-week training trends.
          </div>
        )}
      </section>

      {/* 3. Work Distribution (all 6 muscle groups always shown) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
            Work Distribution
          </h2>
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1B1B24] p-0.5">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={muscleRange === opt.key}
                onClick={() => setMuscleRange(opt.key)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                  muscleRange === opt.key
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <MuscleDistributionChart items={workDistribution.items} />
      </section>
    </div>
  );
}
