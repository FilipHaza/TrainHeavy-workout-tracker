import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Flame, Scale, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { db } from '../../data/db';
import { bodyWeightRepo } from '../../data/repositories/bodyWeightRepo';
import {
  computeMuscleRegionDistribution,
  computeRelativeStrength,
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
  const [showAllStrength, setShowAllStrength] = useState(false);

  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const bodyWeights = useLiveQuery(async () => bodyWeightRepo.list(), []);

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

  const muscleDistribution = useMemo(() => {
    if (!exercisesMap) return { items: [], totalWeightedSets: 0 };
    return computeMuscleRegionDistribution(completedWorkouts, exercisesMap, muscleRange);
  }, [completedWorkouts, exercisesMap, muscleRange]);

  const relativeStrength = useMemo(() => {
    if (!exercisesMap || !bodyWeights) return [];
    return computeRelativeStrength(completedWorkouts, bodyWeights, exercisesMap);
  }, [completedWorkouts, bodyWeights, exercisesMap]);

  const visibleStrength = showAllStrength
    ? relativeStrength
    : relativeStrength.slice(0, 6);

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
            This Week
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#3B82F6]">
            {streakStats.weeklyCompleted}{' '}
            <span className="text-xs font-semibold text-[#8E8EA0]">
              / {streakStats.weeklyGoal}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#8E8EA0]">
            {streakStats.weeklyStreak > 0
              ? `${streakStats.weeklyStreak} wk goal streak`
              : 'Weekly goal'}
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

      {/* 3. Muscle Group Distribution */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
            Muscle Distribution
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

        <MuscleDistributionChart
          items={muscleDistribution.items}
          totalWeightedSets={muscleDistribution.totalWeightedSets}
        />
      </section>

      {/* 4. Relative Strength (x BW) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
              Relative Strength (× BW)
            </h2>
          </div>
          {relativeStrength.length > 0 && (
            <span className="text-[11px] text-[#555568]">Est. 1RM / BW</span>
          )}
        </div>

        {bodyWeights && bodyWeights.length === 0 ? (
          <div className="rounded-xl bg-[#1B1B24]/50 p-4 text-center space-y-2">
            <Scale className="mx-auto h-5 w-5 text-[#8E8EA0]" aria-hidden="true" />
            <p className="text-xs text-[#8E8EA0]">
              Log your bodyweight on Home to unlock strength-to-bodyweight ratios.
            </p>
            <Link
              to="/"
              className="inline-block text-xs font-semibold text-[#60A5FA] hover:underline"
            >
              Go to Home →
            </Link>
          </div>
        ) : relativeStrength.length === 0 ? (
          <div className="rounded-xl bg-[#1B1B24]/50 p-4 text-center text-xs text-[#8E8EA0]">
            Complete a weighted lift to see your strength-to-bodyweight ratios.
          </div>
        ) : (
          <div className="space-y-2">
            {visibleStrength.map((entry) => (
              <Link
                key={entry.exerciseId}
                to={`/exercises/${entry.exerciseId}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#1B1B24]/60 px-3 py-2.5 hover:bg-[#1B1B24] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-sm font-bold text-[#F4F4F7]">
                      {entry.exerciseName}
                    </span>
                    {entry.isBenchmark && <Badge tone="blue">Key</Badge>}
                  </div>
                  <div className="mt-0.5 text-[11px] tabular-nums text-[#8E8EA0]">
                    Est. 1RM {formatDecimal(entry.est1rmKg)} kg @{' '}
                    {formatDecimal(entry.bodyweightKg)} kg BW
                    {entry.trackingType === 'weighted_bodyweight' &&
                      ` (+${formatDecimal(entry.weightKg)} kg × ${entry.reps})`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-sm font-extrabold tabular-nums text-[#10B981]">
                    {entry.ratio.toFixed(2)}×
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#8E8EA0]" aria-hidden="true" />
                </div>
              </Link>
            ))}

            {relativeStrength.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllStrength((prev) => !prev)}
                className="w-full rounded-xl py-2 text-center text-xs font-semibold text-[#60A5FA] hover:bg-white/[0.04] cursor-pointer"
              >
                {showAllStrength
                  ? 'Show top 6'
                  : `Show all (${relativeStrength.length})`}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
