import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { db } from '../../data/db';
import {
  EQUIPMENT_LABELS,
  MUSCLE_LABELS,
  MUSCLE_OPTGROUPS,
  type Exercise,
  type ExerciseCategory,
  type MuscleGroup,
} from '../../domain/types';
import { ExerciseFormSheet } from './ExerciseFormSheet';

interface ExercisePickerSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  multiSelect?: boolean;
  onSelect: (exercises: Exercise[]) => void;
}

export function ExercisePickerSheet({
  open,
  onClose,
  title = 'Add Exercises',
  multiSelect = true,
  onSelect,
}: ExercisePickerSheetProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExerciseCategory>('all');
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingCustom, setCreatingCustom] = useState(false);

  const deferredSearch = useDeferredValue(search);

  const exercises = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return all
      .filter((e) => e.deletedAt === null && !e.isArchived)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return (exercises ?? []).filter((ex) => {
      if (categoryFilter !== 'all' && ex.category !== categoryFilter) return false;
      if (muscleFilter !== 'all' && ex.primaryMuscle !== muscleFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, deferredSearch, categoryFilter, muscleFilter]);

  const toggleOrPick = (ex: Exercise) => {
    if (!multiSelect) {
      onSelect([ex]);
      setSelectedIds([]);
      setSearch('');
      onClose();
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(ex.id) ? prev.filter((id) => id !== ex.id) : [...prev, ex.id],
    );
  };

  const handleConfirmMulti = () => {
    const map = new Map((exercises ?? []).map((e) => [e.id, e]));
    const picked = selectedIds.map((id) => map.get(id)).filter((e): e is Exercise => Boolean(e));
    if (picked.length > 0) {
      onSelect(picked);
    }
    setSelectedIds([]);
    setSearch('');
    onClose();
  };

  const handleClose = () => {
    setSelectedIds([]);
    setSearch('');
    onClose();
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={handleClose}
        title={title}
        subtitle={multiSelect && selectedIds.length > 0 ? `${selectedIds.length} selected` : 'Select from library'}
        headerRight={
          <button
            type="button"
            onClick={() => setCreatingCustom(true)}
            className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#1B1B24] px-2.5 text-xs font-semibold text-[#60A5FA] border border-white/[0.08] hover:bg-[#23232F] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New
          </button>
        }
        maxHeightClass="max-h-[90dvh]"
        disableBodyScroll
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="shrink-0 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8EA0]" aria-hidden="true" />
              <input
                type="search"
                name="pickerSearch"
                autoComplete="off"
                aria-label="Search exercises"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises…"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] pl-9 pr-3 text-base text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'strength', 'calisthenics'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={categoryFilter === cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#3B82F6] text-white'
                      : 'bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
                  }`}
                >
                  {cat === 'all' ? 'All Types' : cat}
                </button>
              ))}

              <select
                name="pickerMuscleFilter"
                value={muscleFilter}
                onChange={(e) => setMuscleFilter(e.target.value as 'all' | MuscleGroup)}
                aria-label="Filter by muscle group"
                className="shrink-0 rounded-lg border border-white/[0.08] bg-[#1B1B24] px-2.5 py-1.5 text-xs font-semibold text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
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
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
            {filtered.map((ex) => {
              const isSelected = selectedSet.has(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  aria-pressed={multiSelect ? isSelected : undefined}
                  onClick={() => toggleOrPick(ex)}
                  className={`content-auto flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/12'
                      : 'border-white/[0.06] bg-[#1B1B24]/60 hover:bg-[#1B1B24]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[#F4F4F7]">{ex.name}</span>
                      {ex.isCustom && <Badge tone="cyan">Custom</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-[#8E8EA0]">
                      {MUSCLE_LABELS[ex.primaryMuscle]} · {EQUIPMENT_LABELS[ex.equipment]}
                    </p>
                  </div>
                  {multiSelect && (
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                          : 'border-white/20 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </div>
                  )}
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="py-8 text-center text-xs text-[#8E8EA0]">
                No exercises matched. Tap <span className="text-[#60A5FA] font-semibold">+ New</span> above to create one.
              </div>
            )}
          </div>

          {multiSelect && (
            <div className="shrink-0 pt-1">
              <Button
                className="w-full"
                disabled={selectedIds.length === 0}
                onClick={handleConfirmMulti}
              >
                Add {selectedIds.length > 0 ? `${selectedIds.length} Exercise${selectedIds.length > 1 ? 's' : ''}` : 'Selected'}
              </Button>
            </div>
          )}
        </div>
      </BottomSheet>

      {creatingCustom && (
        <ExerciseFormSheet
          key="new"
          open
          onClose={() => setCreatingCustom(false)}
          onSaved={(created) => {
            if (multiSelect) {
              setSelectedIds((prev) => [...prev, created.id]);
            } else {
              onSelect([created]);
              onClose();
            }
          }}
        />
      )}
    </>
  );
}
