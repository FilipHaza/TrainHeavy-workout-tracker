import { Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { NumericInput } from '../../components/ui/NumericInput';
import { exerciseRepo } from '../../data/repositories/exerciseRepo';
import {
  EQUIPMENT_LABELS,
  MUSCLE_LABELS,
  MUSCLE_OPTGROUPS,
  TRACKING_TYPE_LABELS,
  type Equipment,
  type Exercise,
  type ExerciseCategory,
  type MuscleGroup,
  type TrackingType,
} from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface ExerciseFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingExercise?: Exercise | null;
  onSaved?: (exercise: Exercise) => void;
  onDeleted?: () => void;
}

const TRACKING_TYPES: TrackingType[] = [
  'weight_reps',
  'bodyweight_reps',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'duration',
  'weighted_duration',
];

const MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleGroup[];
const EQUIPMENTS = Object.keys(EQUIPMENT_LABELS) as Equipment[];

export function ExerciseFormSheet({
  open,
  onClose,
  editingExercise,
  onSaved,
  onDeleted,
}: ExerciseFormSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [name, setName] = useState(editingExercise?.name ?? '');
  const [category, setCategory] = useState<ExerciseCategory>(editingExercise?.category ?? 'strength');
  const [trackingType, setTrackingType] = useState<TrackingType>(
    editingExercise?.trackingType ?? 'weight_reps',
  );
  const [primaryMuscle, setPrimaryMuscle] = useState<MuscleGroup>(
    editingExercise?.primaryMuscle ?? 'lower_chest',
  );
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>(
    editingExercise?.secondaryMuscles ?? [],
  );
  const [equipment, setEquipment] = useState<Equipment>(editingExercise?.equipment ?? 'barbell');
  const [defaultRestSec, setDefaultRestSec] = useState<number | null>(
    editingExercise ? editingExercise.defaultRestSec : 90,
  );
  const [notes, setNotes] = useState(editingExercise?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const trackingId = useId();
  const primaryId = useId();
  const equipmentId = useId();
  const notesId = useId();

  const toggleSecondaryMuscle = (muscle: MuscleGroup) => {
    setSecondaryMuscles((prev) =>
      prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter an exercise name.');
      nameInputRef.current?.focus();
      return;
    }

    const filteredSecondary = secondaryMuscles.filter((m) => m !== primaryMuscle && m !== 'full_body');

    setSaving(true);
    try {
      let saved: Exercise | undefined;
      if (editingExercise) {
        saved = await exerciseRepo.update(editingExercise.id, {
          name: trimmed,
          category,
          trackingType,
          primaryMuscle,
          secondaryMuscles: filteredSecondary,
          equipment,
          defaultRestSec: defaultRestSec ?? 90,
          notes: notes.trim(),
        });
        pushToast(`Updated “${trimmed}”`, 'success');
      } else {
        saved = await exerciseRepo.createCustom({
          name: trimmed,
          category,
          trackingType,
          primaryMuscle,
          secondaryMuscles: filteredSecondary,
          equipment,
          defaultRestSec: defaultRestSec ?? 90,
          notes: notes.trim(),
        });
        pushToast(`Created “${trimmed}”`, 'success');
      }
      if (saved) onSaved?.(saved);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingExercise ? 'Edit Exercise' : 'New Custom Exercise'}
      subtitle="English name & tracking mode"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor={nameId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Exercise Name
          </label>
          <input
            ref={nameInputRef}
            id={nameId}
            name="exerciseName"
            autoComplete="off"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="e.g. Ring Muscle-Up…"
            aria-invalid={Boolean(nameError)}
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3.5 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
          {nameError && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#F87171]">
              {nameError}
            </p>
          )}
        </div>

        <fieldset>
          <legend className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Category
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(['strength', 'calisthenics'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                className={`h-10 rounded-xl border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                  category === cat
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#60A5FA]'
                    : 'border-white/[0.08] bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor={trackingId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Tracking Type
          </label>
          <select
            id={trackingId}
            name="trackingType"
            value={trackingType}
            onChange={(e) => setTrackingType(e.target.value as TrackingType)}
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            {TRACKING_TYPES.map((t) => (
              <option key={t} value={t} className="bg-[#121217] text-[#F4F4F7]">
                {TRACKING_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={primaryId}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
            >
              Primary Muscle
            </label>
            <select
              id={primaryId}
              name="primaryMuscle"
              value={primaryMuscle}
              onChange={(e) => setPrimaryMuscle(e.target.value as MuscleGroup)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              {MUSCLE_OPTGROUPS.map((grp) => (
                <optgroup key={grp.label} label={grp.label} className="bg-[#121217] text-[#F4F4F7]">
                  {grp.muscles.map((m) => (
                    <option key={m} value={m} className="bg-[#121217] text-[#F4F4F7]">
                      {MUSCLE_LABELS[m]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={equipmentId}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
            >
              Equipment
            </label>
            <select
              id={equipmentId}
              name="equipment"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value as Equipment)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              {EQUIPMENTS.map((eq) => (
                <option key={eq} value={eq} className="bg-[#121217] text-[#F4F4F7]">
                  {EQUIPMENT_LABELS[eq]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {primaryMuscle !== 'full_body' && (
          <fieldset>
            <legend className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Secondary Muscles (optional)
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLES.filter((m) => m !== primaryMuscle && m !== 'full_body').map((m) => {
                const selected = secondaryMuscles.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSecondaryMuscle(m)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                        : 'border-white/[0.08] bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
                    }`}
                  >
                    {MUSCLE_LABELS[m]}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Default Rest Timer (seconds)
          </span>
          <NumericInput
            mode="integer"
            value={defaultRestSec}
            onCommit={setDefaultRestSec}
            placeholder="90"
            min={10}
            max={600}
            ariaLabel="Default rest seconds"
          />
        </div>

        <div>
          <label
            htmlFor={notesId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Notes (optional)
          </label>
          <textarea
            id={notesId}
            name="exerciseNotes"
            autoComplete="off"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Setup cues, grip width, progression notes…"
            className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
        </div>

        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? 'Saving…' : editingExercise ? 'Save Changes' : 'Create Exercise'}
          </Button>
        </div>

        {editingExercise?.isCustom && (
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete Custom Exercise
          </Button>
        )}
      </form>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Custom Exercise?"
        description={`“${editingExercise?.name ?? ''}” will be removed from your exercise library. Logged history remains intact.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!editingExercise) return;
          await exerciseRepo.softDelete(editingExercise.id);
          pushToast(`Deleted “${editingExercise.name}”`, 'info');
          setDeleteConfirmOpen(false);
          onClose();
          onDeleted?.();
        }}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </BottomSheet>
  );
}
