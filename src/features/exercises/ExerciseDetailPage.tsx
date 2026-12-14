import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, BarChart3, History, Info, Pencil, Trash2, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { exerciseRepo } from '../../data/repositories/exerciseRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { formatEffortBadge } from '../../domain/effort';
import {
  buildExerciseChartSeries,
  getAvailableChartMetrics,
  type ChartMetricKey,
} from '../../domain/metrics';
import { computeExerciseMuscles } from '../../domain/muscles';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import { getSetDisplayLabel } from '../../domain/previousPairing';
import { extractExercisePRSummary } from '../../domain/prEngine';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, TRACKING_TYPE_LABELS } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { ExerciseFormSheet } from './ExerciseFormSheet';

type DetailTab = 'progress' | 'history' | 'info';

export function ExerciseDetailPage() {
  const { exerciseId } = useParams();
  const navigate = useNavigate();
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [tab, setTab] = useState<DetailTab>('progress');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const exercise = useLiveQuery(async () => {
    if (!exerciseId) return undefined;
    return exerciseRepo.getById(exerciseId);
  }, [exerciseId]);

  const completedWorkouts = useLiveQuery(async () => workoutRepo.listCompleted(), []);
  const settings = useLiveQuery(async () => settingsRepo.get(), []);

  const sessions = useMemo(() => {
    if (!completedWorkouts || !exerciseId) return [];
    return completedWorkouts
      .map((w) => {
        const match = w.exercises.find((item) => item.exerciseId === exerciseId);
        if (!match || !match.sets.some((s) => s.completed)) return null;
        return {
          workoutId: w.id,
          workoutName: w.name,
          startedAt: w.startedAt,
          exercise: match,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [completedWorkouts, exerciseId]);

  const availableMetrics = useMemo(
    () => (exercise ? getAvailableChartMetrics(exercise.trackingType) : []),
    [exercise],
  );

  const [selectedMetric, setSelectedMetric] = useState<ChartMetricKey | null>(null);

  useEffect(() => {
    if (availableMetrics.length > 0) {
      setSelectedMetric((prev) =>
        prev && availableMetrics.some((m) => m.key === prev) ? prev : availableMetrics[0].key,
      );
    }
  }, [availableMetrics]);

  const prSummary = useMemo(() => {
    if (!exercise || !completedWorkouts) return null;
    return extractExercisePRSummary(completedWorkouts, exercise.id, exercise.trackingType);
  }, [exercise, completedWorkouts]);

  const activeMetricOption =
    availableMetrics.find((m) => m.key === selectedMetric) ?? availableMetrics[0];

  const chartData = useMemo(() => {
    if (!exercise || !activeMetricOption) return [];
    return buildExerciseChartSeries(sessions, activeMetricOption.key, exercise.trackingType);
  }, [sessions, activeMetricOption, exercise]);

  if (!exercise) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#121217] px-3 text-xs font-semibold text-[#C4C4D0] border border-white/[0.08] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-6 text-center text-sm text-[#8E8EA0]">
          Exercise not found.
        </div>
      </div>
    );
  }

  const effortScale = settings?.effortScale ?? 'rpe';

  const renderPRCards = () => {
    if (!prSummary) return null;
    const cards: Array<{ label: string; value: string; date?: string }> = [];

    switch (exercise.trackingType) {
      case 'weight_reps':
        cards.push({
          label: 'Best Weight',
          value: prSummary.bestWeight ? `${formatDecimal(prSummary.bestWeight.value)} kg` : '—',
          date: prSummary.bestWeight?.date,
        });
        cards.push({
          label: 'Est. 1RM (Epley)',
          value: prSummary.best1RM ? `${formatDecimal(prSummary.best1RM.value)} kg` : '—',
          date: prSummary.best1RM?.date,
        });
        cards.push({
          label: 'Best Reps',
          value: prSummary.bestReps ? `${prSummary.bestReps.value}` : '—',
          date: prSummary.bestReps?.date,
        });
        cards.push({
          label: 'Best Set Volume',
          value: prSummary.bestSetVolume ? `${formatDecimal(prSummary.bestSetVolume.value)} kg` : '—',
          date: prSummary.bestSetVolume?.date,
        });
        break;

      case 'weighted_bodyweight':
        cards.push({
          label: 'Max Added Weight',
          value: prSummary.bestWeight ? `+${formatDecimal(prSummary.bestWeight.value)} kg` : '—',
          date: prSummary.bestWeight?.date,
        });
        cards.push({
          label: 'Max Reps',
          value: prSummary.bestReps ? `${prSummary.bestReps.value}` : '—',
          date: prSummary.bestReps?.date,
        });
        break;

      case 'assisted_bodyweight':
        cards.push({
          label: 'Min Assistance',
          value: prSummary.minAssistance ? `-${formatDecimal(prSummary.minAssistance.value)} kg` : '—',
          date: prSummary.minAssistance?.date,
        });
        cards.push({
          label: 'Max Reps',
          value: prSummary.bestReps ? `${prSummary.bestReps.value}` : '—',
          date: prSummary.bestReps?.date,
        });
        break;

      case 'bodyweight_reps':
        cards.push({
          label: 'Max Reps',
          value: prSummary.bestReps ? `${prSummary.bestReps.value}` : '—',
          date: prSummary.bestReps?.date,
        });
        cards.push({
          label: 'Sessions Logged',
          value: `${prSummary.totalSessions}`,
        });
        break;

      case 'duration':
        cards.push({
          label: 'Best Hold',
          value: prSummary.bestDurationSec ? formatDuration(prSummary.bestDurationSec.value) : '—',
          date: prSummary.bestDurationSec?.date,
        });
        cards.push({
          label: 'Sessions Logged',
          value: `${prSummary.totalSessions}`,
        });
        break;

      case 'weighted_duration':
        cards.push({
          label: 'Max Added Weight',
          value: prSummary.bestWeight ? `+${formatDecimal(prSummary.bestWeight.value)} kg` : '—',
          date: prSummary.bestWeight?.date,
        });
        cards.push({
          label: 'Best Hold',
          value: prSummary.bestDurationSec ? formatDuration(prSummary.bestDurationSec.value) : '—',
          date: prSummary.bestDurationSec?.date,
        });
        break;
    }

    return (
      <div className="grid grid-cols-2 gap-2.5">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-2xl border border-white/[0.08] bg-[#121217] p-3.5"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#8E8EA0]">
              <span>{c.label}</span>
              {c.date && <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" />}
            </div>
            <div className="mt-1.5 text-lg font-extrabold tabular-nums text-[#F4F4F7]">
              {c.value}
            </div>
            {c.date && (
              <div className="mt-0.5 text-[11px] text-[#555568]">
                {new Date(c.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#121217] px-3 text-xs font-semibold text-[#C4C4D0] border border-white/[0.08] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex items-center gap-2">
          {exercise.isCustom && (
            <Button size="sm" variant="danger" onClick={() => setDeleteConfirmOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-extrabold tracking-tight text-[#F4F4F7]">{exercise.name}</h1>
          {exercise.isCustom && <Badge tone="cyan">Custom</Badge>}
        </div>
        <p className="mt-1 text-xs text-[#8E8EA0]">
          {MUSCLE_LABELS[exercise.primaryMuscle]} · {EQUIPMENT_LABELS[exercise.equipment]} ·{' '}
          <span className="text-[#60A5FA]">{TRACKING_TYPE_LABELS[exercise.trackingType]}</span>
        </p>
      </div>

      {(() => {
        const muscles = computeExerciseMuscles(exercise);
        return (
          <MuscleBodyMap
            primary={muscles.primary}
            secondary={muscles.secondary}
            title="Muscles Targeted"
          />
        );
      })()}

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#121217] p-1">
        {(
          [
            { key: 'progress', label: 'Progress', icon: BarChart3 },
            { key: 'history', label: 'History', icon: History },
            { key: 'info', label: 'Info', icon: Info },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === key ? 'bg-[#3B82F6] text-white' : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Progress & PRs */}
      {tab === 'progress' && (
        <div className="space-y-4">
          {renderPRCards()}

          <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#F4F4F7]">Progress Chart</h2>
              <div className="flex flex-wrap gap-1.5">
                {availableMetrics.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelectedMetric(m.key)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      activeMetricOption?.key === m.key
                        ? 'bg-[#3B82F6]/20 text-[#60A5FA] ring-1 ring-[#3B82F6]/50'
                        : 'bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8E8EA0]">
                Log at least one workout with this exercise to see your progress curve.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -8, bottom: 4 }}>
                    <defs>
                      <linearGradient id="trainHeavyArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#8E8EA0', fontSize: 11 }}
                      tickMargin={8}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#8E8EA0', fontSize: 11 }}
                      tickMargin={6}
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
                      formatter={(val: number | string) => [
                        `${val} ${activeMetricOption?.unit ?? ''}`,
                        activeMetricOption?.label ?? 'Value',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#3B82F6"
                      strokeWidth={2.5}
                      fill="url(#trainHeavyArea)"
                      dot={{ r: 3.5, fill: '#3B82F6', stroke: '#09090B', strokeWidth: 1.5 }}
                      activeDot={{ r: 5, fill: '#60A5FA' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: History */}
      {tab === 'history' && (
        <div className="space-y-3">
          {sessions.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No history yet"
              description="Completed sets for this exercise will appear here chronologically."
            />
          ) : (
            sessions.map((s) => (
              <button
                key={s.workoutId}
                type="button"
                onClick={() => navigate(`/history/${s.workoutId}`)}
                className="w-full rounded-2xl border border-white/[0.08] bg-[#121217] p-4 text-left hover:bg-[#16161D] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-bold text-sm text-[#F4F4F7]">{s.workoutName}</span>
                    {s.exercise.isUnilateral && <Badge tone="cyan">R/L</Badge>}
                  </div>
                  <span className="shrink-0 text-xs text-[#8E8EA0]">
                    {new Date(s.startedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <div className="mt-2.5 space-y-1.5">
                  {s.exercise.sets
                    .filter((item) => item.completed)
                    .map((setItem, idx, arr) => {
                      const label = getSetDisplayLabel(arr, idx);
                      const sideTint =
                        setItem.setType === 'working' && setItem.side === 'R'
                          ? 'bg-[#3B82F6]/15 text-[#60A5FA]'
                          : setItem.setType === 'working' && setItem.side === 'L'
                            ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                            : 'bg-[#1B1B24] text-[#C4C4D0]';
                      const effort =
                        setItem.rpe !== null ? ` · ${formatEffortBadge(setItem.rpe, effortScale)}` : '';
                      let summary = '';
                      switch (s.exercise.trackingTypeSnapshot) {
                        case 'weight_reps':
                          summary = `${formatDecimal(setItem.weightKg ?? 0)} kg × ${setItem.reps ?? 0}${effort}`;
                          break;
                        case 'weighted_bodyweight':
                          summary = `+${formatDecimal(setItem.weightKg ?? 0)} kg × ${setItem.reps ?? 0}${effort}`;
                          break;
                        case 'assisted_bodyweight':
                          summary = `-${formatDecimal(setItem.weightKg ?? 0)} kg × ${setItem.reps ?? 0}${effort}`;
                          break;
                        case 'bodyweight_reps':
                          summary = `BW × ${setItem.reps ?? 0}${effort}`;
                          break;
                        case 'duration':
                          summary = `${formatDuration(setItem.durationSec)}${effort}`;
                          break;
                        case 'weighted_duration':
                          summary = `+${formatDecimal(setItem.weightKg ?? 0)} kg · ${formatDuration(setItem.durationSec)}${effort}`;
                          break;
                      }

                      return (
                        <div
                          key={setItem.id}
                          className="flex items-center justify-between text-xs tabular-nums"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex h-5 min-w-[26px] items-center justify-center rounded px-1 text-[10px] font-bold ${sideTint}`}
                            >
                              {label}
                            </span>
                            <span className="font-medium text-[#F4F4F7]">{summary}</span>
                          </div>
                          {setItem.prFlags.length > 0 && (
                            <Badge tone="amber">
                              <Trophy className="h-2.5 w-2.5" />
                              PR
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Info */}
      {tab === 'info' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3 text-sm">
          <div className="flex justify-between border-b border-white/[0.06] pb-2.5">
            <span className="text-[#8E8EA0]">Category</span>
            <span className="font-semibold capitalize text-[#F4F4F7]">{exercise.category}</span>
          </div>
          <div className="flex justify-between border-b border-white/[0.06] pb-2.5">
            <span className="text-[#8E8EA0]">Tracking Mode</span>
            <span className="font-semibold text-[#60A5FA]">
              {TRACKING_TYPE_LABELS[exercise.trackingType]}
            </span>
          </div>
          <div className="flex justify-between border-b border-white/[0.06] pb-2.5">
            <span className="text-[#8E8EA0]">Primary Muscle</span>
            <span className="font-semibold text-[#F4F4F7]">
              {MUSCLE_LABELS[exercise.primaryMuscle]}
            </span>
          </div>
          {exercise.secondaryMuscles.length > 0 && (
            <div className="flex justify-between gap-4 border-b border-white/[0.06] pb-2.5">
              <span className="shrink-0 text-[#8E8EA0]">Secondary Muscles</span>
              <span className="text-right font-semibold text-[#38BDF8]">
                {exercise.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')}
              </span>
            </div>
          )}
          <div className="flex justify-between border-b border-white/[0.06] pb-2.5">
            <span className="text-[#8E8EA0]">Equipment</span>
            <span className="font-semibold text-[#F4F4F7]">
              {EQUIPMENT_LABELS[exercise.equipment]}
            </span>
          </div>
          <div className="flex justify-between border-b border-white/[0.06] pb-2.5">
            <span className="text-[#8E8EA0]">Default Rest Timer</span>
            <span className="font-semibold tabular-nums text-[#F4F4F7]">
              {formatDuration(exercise.defaultRestSec)}
            </span>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">Notes</div>
            <p className="mt-1 text-xs leading-relaxed text-[#C4C4D0]">
              {exercise.notes || 'No notes yet. Tap Edit above to add cues.'}
            </p>
          </div>
        </div>
      )}

      <ExerciseFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingExercise={exercise}
        onDeleted={() => navigate('/exercises', { replace: true })}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Custom Exercise?"
        description={`"${exercise.name}" will be removed from your exercise library. Logged history remains intact.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          await exerciseRepo.softDelete(exercise.id);
          pushToast(`Deleted "${exercise.name}"`, 'info');
          setDeleteConfirmOpen(false);
          navigate('/exercises', { replace: true });
        }}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
