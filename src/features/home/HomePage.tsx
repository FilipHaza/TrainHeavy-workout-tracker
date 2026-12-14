import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Pencil,
  Plus,
  Scale,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/ui/Button';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { db } from '../../data/db';
import { bodyWeightRepo } from '../../data/repositories/bodyWeightRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { formatWeekRangeLabel, getWeekDays, toLocalDateKey } from '../../domain/calendar';
import { calculateWorkoutTotalVolume } from '../../domain/metrics';
import { computeWorkoutsMuscles } from '../../domain/muscles';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import type { BodyWeightEntry, Workout } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { LogWeightSheet } from './LogWeightSheet';
import { ProfileSheet } from './ProfileSheet';

export function HomePage() {
  const navigate = useNavigate();
  const setWorkoutMinimized = useAppUiStore((s) => s.setWorkoutMinimized);

  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [editingWeight, setEditingWeight] = useState<BodyWeightEntry | null>(null);
  const [showAllWeights, setShowAllWeights] = useState(false);

  const settings = useLiveQuery(async () => settingsRepo.get(), []);
  const activeWorkout = useLiveQuery(async () => workoutRepo.getActiveWorkout(), []);
  const completedWorkouts = useLiveQuery(async () => workoutRepo.listCompleted(), []);
  const bodyWeights = useLiveQuery(async () => bodyWeightRepo.list(), []);
  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const weekDays = useMemo(() => getWeekDays(weekOffset), [weekOffset]);
  const weekDateSet = useMemo(() => new Set(weekDays.map((d) => d.dateKey)), [weekDays]);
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

  const weekWorkouts = useMemo(
    () => (completedWorkouts ?? []).filter((w) => weekDateSet.has(toLocalDateKey(w.startedAt))),
    [completedWorkouts, weekDateSet],
  );

  const weeklyMuscles = useMemo(() => {
    if (!exercisesMap) return null;
    return computeWorkoutsMuscles(weekWorkouts, exercisesMap);
  }, [weekWorkouts, exercisesMap]);

  const selectedDayWorkouts = useMemo(() => {
    if (!selectedDayKey) return [];
    return workoutsByDay.get(selectedDayKey) ?? [];
  }, [selectedDayKey, workoutsByDay]);

  const weightChartData = useMemo(() => {
    if (!bodyWeights || bodyWeights.length === 0) return [];
    return [...bodyWeights]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
      .slice(-20)
      .map((entry) => ({
        label: new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        weight: entry.weightKg,
      }));
  }, [bodyWeights]);

  const latestWeight = bodyWeights?.[0] ?? null;
  const previousWeight = bodyWeights?.[1] ?? null;
  const weightDelta =
    latestWeight && previousWeight
      ? Math.round((latestWeight.weightKg - previousWeight.weightKg) * 10) / 10
      : null;

  const totalWorkouts = completedWorkouts?.length ?? 0;
  const displayedWeights = showAllWeights
    ? (bodyWeights ?? [])
    : (bodyWeights ?? []).slice(0, 5);

  const handleQuickTrain = () => {
    if (activeWorkout) {
      setWorkoutMinimized(false);
    } else {
      navigate('/train');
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
          <h1 className="truncate text-xl font-extrabold tracking-tight text-[#F4F4F7]">
            {greetingTitle}
          </h1>
          <p className="text-xs text-[#8E8EA0]">Weekly overview &amp; profile</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Edit profile"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121217] text-[#C4C4D0] hover:text-[#F4F4F7] cursor-pointer"
          >
            <User className="h-4 w-4" />
          </button>
          <Button size="sm" onClick={handleQuickTrain}>
            <Flame className="h-3.5 w-3.5" />
            {activeWorkout ? 'Resume' : 'Train'}
          </Button>
        </div>
      </header>

      {/* Summary Stats Strip */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => navigate('/history')}
          className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3 text-left hover:bg-[#16161D] cursor-pointer transition-colors"
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            Total Workouts
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F7]">
            {totalWorkouts}
          </div>
          <div className="mt-0.5 text-[10px] text-[#555568]">All-time</div>
        </button>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            {weekOffset === 0 ? 'This Week' : 'In Week'}
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-[#3B82F6]">
            {weekWorkouts.length}
          </div>
          <div className="mt-0.5 text-[10px] text-[#555568]">
            {weekWorkouts.length === 1 ? 'session' : 'sessions'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingWeight(null);
            setWeightSheetOpen(true);
          }}
          className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3 text-left hover:bg-[#16161D] cursor-pointer transition-colors"
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]">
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
                className="rounded-lg bg-[#3B82F6]/15 px-2.5 py-1 text-[11px] font-semibold text-[#60A5FA] cursor-pointer"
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
              <ChevronLeft className="h-4 w-4" />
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
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((day) => {
            const dayWorkouts = workoutsByDay.get(day.dateKey) ?? [];
            const hasWorkout = dayWorkouts.length > 0;
            const isSelected = selectedDayKey === day.dateKey;

            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() =>
                  setSelectedDayKey((prev) => (prev === day.dateKey ? null : day.dateKey))
                }
                className={`flex flex-col items-center justify-center rounded-xl py-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#3B82F6] text-white'
                    : hasWorkout
                      ? 'bg-[#3B82F6]/15 text-[#F4F4F7] border border-[#3B82F6]/30'
                      : day.isToday
                        ? 'border border-white/25 bg-[#1B1B24]/60 text-[#F4F4F7]'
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
              <div className="text-center text-xs text-[#8E8EA0]">
                Rest day ({selectedDayKey})
              </div>
            ) : (
              selectedDayWorkouts.map((w) => {
                const vol = calculateWorkoutTotalVolume(w);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => navigate(`/history/${w.id}`)}
                    className="flex w-full items-center justify-between rounded-xl bg-[#1B1B24]/80 px-3 py-2.5 text-left hover:bg-[#1B1B24] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#F4F4F7]">{w.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-[#8E8EA0]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDuration(w.durationSec)}
                        </span>
                        {vol > 0 && <span>· {formatDecimal(vol)} kg</span>}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#8E8EA0]" />
                  </button>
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
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#3B82F6]" />
            <div>
              <h2 className="text-sm font-bold text-[#F4F4F7]">Profile &amp; Bodyweight</h2>
              <p className="text-[11px] text-[#8E8EA0]">
                {settings?.heightCm ? `${settings.heightCm} cm` : 'Set height'}
                {settings?.targetWeightKg
                  ? ` · Goal: ${formatDecimal(settings.targetWeightKg)} kg`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => setProfileOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingWeight(null);
                setWeightSheetOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Weight
            </Button>
          </div>
        </div>

        {/* Bodyweight trend chart */}
        {weightChartData.length >= 2 && (
          <div className="h-44 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weightChartData} margin={{ top: 8, right: 8, left: -12, bottom: 2 }}>
                <defs>
                  <linearGradient id="bwArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8E8EA0', fontSize: 10 }}
                  tickMargin={6}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#8E8EA0', fontSize: 10 }}
                  tickMargin={4}
                  axisLine={false}
                  tickLine={false}
                  domain={['auto', 'auto']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1B1B24',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F4F4F7',
                  }}
                  formatter={(val: number | string) => [`${val} kg`, 'Bodyweight']}
                />
                <Area
                  type="monotone"
                  dataKey="weight"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#bwArea)"
                  dot={{ r: 3, fill: '#10B981', stroke: '#09090B', strokeWidth: 1.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Weight Entries List */}
        {!bodyWeights || bodyWeights.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#1B1B24]/30 px-4 py-5 text-center text-xs text-[#8E8EA0]">
            No bodyweight entries yet. Tap <strong className="text-[#F4F4F7]">+ Weight</strong> to
            track your weight trend.
          </div>
        ) : (
          <div className="space-y-1.5">
            {displayedWeights.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setEditingWeight(entry);
                  setWeightSheetOpen(true);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#1B1B24]/60 px-3 py-2 text-left hover:bg-[#1B1B24] cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold tabular-nums text-[#F4F4F7]">
                    {new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                  {entry.note && (
                    <div className="truncate text-[11px] text-[#8E8EA0]">{entry.note}</div>
                  )}
                </div>
                <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#10B981]">
                  {formatDecimal(entry.weightKg)} kg
                </span>
              </button>
            ))}

            {bodyWeights.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllWeights((v) => !v)}
                className="w-full py-1.5 text-center text-xs font-semibold text-[#60A5FA] cursor-pointer"
              >
                {showAllWeights ? 'Show less' : `Show all (${bodyWeights.length})`}
              </button>
            )}
          </div>
        )}
      </section>

      {settings && (
        <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} settings={settings} />
      )}

      <LogWeightSheet
        open={weightSheetOpen}
        onClose={() => setWeightSheetOpen(false)}
        editingEntry={editingWeight}
        latestWeightKg={latestWeight?.weightKg ?? null}
      />
    </div>
  );
}
