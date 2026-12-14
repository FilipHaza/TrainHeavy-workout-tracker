import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Dumbbell, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { db } from '../../data/db';
import { exerciseRepo } from '../../data/repositories/exerciseRepo';
import {
  EQUIPMENT_LABELS,
  MUSCLE_LABELS,
  MUSCLE_OPTGROUPS,
  TRACKING_TYPE_LABELS,
  type Exercise,
  type ExerciseCategory,
  type MuscleGroup,
} from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { ExerciseFormSheet } from './ExerciseFormSheet';

type FilterChip = 'all' | ExerciseCategory | 'custom';

export function ExercisesPage() {
  const navigate = useNavigate();
  const pushToast = useAppUiStore((s) => s.pushToast);
  const [search, setSearch] = useState('');
  const [chip, setChip] = useState<FilterChip>('all');
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [deletingExercise, setDeletingExercise] = useState<Exercise | null>(null);

  const exercises = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return all
      .filter((e) => e.deletedAt === null && !e.isArchived)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (exercises ?? []).filter((ex) => {
      if (chip === 'custom' && !ex.isCustom) return false;
      if ((chip === 'strength' || chip === 'calisthenics') && ex.category !== chip) return false;
      if (muscleFilter !== 'all' && ex.primaryMuscle !== muscleFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, search, chip, muscleFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#F4F4F7]">Exercises</h1>
          <p className="text-xs text-[#8E8EA0]">
            {exercises ? `${exercises.length} exercises` : 'Loading library...'}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8EA0]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search gym or calisthenics exercises..."
          className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#121217] pl-10 pr-4 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'strength', label: 'Strength' },
            { key: 'calisthenics', label: 'Calisthenics' },
            { key: 'custom', label: 'Custom' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setChip(item.key)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              chip === item.key
                ? 'bg-[#3B82F6] text-white'
                : 'bg-[#121217] text-[#8E8EA0] border border-white/[0.06] hover:text-[#F4F4F7]'
            }`}
          >
            {item.label}
          </button>
        ))}

        <select
          value={muscleFilter}
          onChange={(e) => setMuscleFilter(e.target.value as 'all' | MuscleGroup)}
          aria-label="Filter muscle group"
          className="shrink-0 rounded-lg border border-white/[0.08] bg-[#121217] px-2.5 py-1.5 text-xs font-semibold text-[#F4F4F7] focus:outline-none"
        >
          <option value="all" className="bg-[#121217]">
            All Muscles
          </option>
          {MUSCLE_OPTGROUPS.map((grp) => (
            <optgroup key={grp.label} label={grp.label} className="bg-[#121217]">
              {grp.muscles.map((m) => (
                <option key={m} value={m} className="bg-[#121217]">
                  {MUSCLE_LABELS[m]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Dumbbell className="h-5 w-5" />}
          title="No exercises found"
          description="Try clearing filters or add your own custom exercise."
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Custom Exercise
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121217]">
          {filtered.map((ex) => (
            <div
              key={ex.id}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 hover:bg-white/[0.03] transition-colors"
            >
              <button
                type="button"
                onClick={() => navigate(`/exercises/${ex.id}`)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[#F4F4F7]">{ex.name}</span>
                  {ex.isCustom && <Badge tone="cyan">Custom</Badge>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8E8EA0]">
                  <span>{MUSCLE_LABELS[ex.primaryMuscle]}</span>
                  <span>·</span>
                  <span>{EQUIPMENT_LABELS[ex.equipment]}</span>
                  <span>·</span>
                  <span className="text-[#60A5FA]">{TRACKING_TYPE_LABELS[ex.trackingType]}</span>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {ex.isCustom && (
                  <button
                    type="button"
                    aria-label={`Delete ${ex.name}`}
                    onClick={() => setDeletingExercise(ex)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-[#EF4444]/15 hover:text-[#F87171] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Open ${ex.name}`}
                  onClick={() => navigate(`/exercises/${ex.id}`)}
                  className="flex h-8 w-6 items-center justify-center text-[#555568] hover:text-[#F4F4F7] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ExerciseFormSheet open={createOpen} onClose={() => setCreateOpen(false)} />

      <ConfirmDialog
        open={Boolean(deletingExercise)}
        title="Delete Custom Exercise?"
        description={`"${deletingExercise?.name ?? ''}" will be removed from your exercise library. Logged history remains intact.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deletingExercise) return;
          await exerciseRepo.softDelete(deletingExercise.id);
          pushToast(`Deleted "${deletingExercise.name}"`, 'info');
          setDeletingExercise(null);
        }}
        onCancel={() => setDeletingExercise(null)}
      />
    </div>
  );
}
