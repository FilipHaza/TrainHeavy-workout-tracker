import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('strength');
  const [trackingType, setTrackingType] = useState<TrackingType>('weight_reps');
  const [primaryMuscle, setPrimaryMuscle] = useState<MuscleGroup>('lower_chest');
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>([]);
  const [equipment, setEquipment] = useState<Equipment>('barbell');
  const [defaultRestSec, setDefaultRestSec] = useState<number | null>(90);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingExercise) {
      setName(editingExercise.name);
      setCategory(editingExercise.category);
      setTrackingType(editingExercise.trackingType);
      setPrimaryMuscle(editingExercise.primaryMuscle);
      setSecondaryMuscles(editingExercise.secondaryMuscles ?? []);
      setEquipment(editingExercise.equipment);
      setDefaultRestSec(editingExercise.defaultRestSec);
      setNotes(editingExercise.notes);
    } else {
      setName('');
      setCategory('strength');
      setTrackingType('weight_reps');
      setPrimaryMuscle('lower_chest');
      setSecondaryMuscles([]);
      setEquipment('barbell');
      setDefaultRestSec(90);
      setNotes('');
    }
  }, [open, editingExercise]);

  const toggleSecondaryMuscle = (muscle: MuscleGroup) => {
    setSecondaryMuscles((prev) =>
      prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      pushToast('Please enter an exercise name.', 'warning');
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
        pushToast(`Updated "${trimmed}"`, 'success');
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
        pushToast(`Created "${trimmed}"`, 'success');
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
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Exercise Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ring Muscle-Up"
            required
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3.5 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Category
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['strength', 'calisthenics'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`h-10 rounded-xl border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                  category === cat
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#60A5FA]'
                    : 'border-white/[0.08] bg-[#1B1B24] text-[#8E8EA0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Tracking Type
          </label>
          <select
            value={trackingType}
            onChange={(e) => setTrackingType(e.target.value as TrackingType)}
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus:outline-none"
          >
            {TRACKING_TYPES.map((t) => (
              <option key={t} value={t} className="bg-[#121217]">
                {TRACKING_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Primary Muscle
            </label>
            <select
              value={primaryMuscle}
              onChange={(e) => setPrimaryMuscle(e.target.value as MuscleGroup)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus:outline-none"
            >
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

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Equipment
            </label>
            <select
              value={equipment}
              onChange={(e) => setEquipment(e.target.value as Equipment)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus:outline-none"
            >
              {EQUIPMENTS.map((eq) => (
                <option key={eq} value={eq} className="bg-[#121217]">
                  {EQUIPMENT_LABELS[eq]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {primaryMuscle !== 'full_body' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Secondary Muscles (optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLES.filter((m) => m !== primaryMuscle && m !== 'full_body').map((m) => {
                const selected = secondaryMuscles.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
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
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Default Rest Timer (seconds)
          </label>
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
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
            Notes (optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Setup cues, grip width, progression notes..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus:outline-none"
          />
        </div>

        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? 'Saving...' : editingExercise ? 'Save Changes' : 'Create Exercise'}
          </Button>
        </div>

        {editingExercise?.isCustom && (
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Custom Exercise
          </Button>
        )}
      </form>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Custom Exercise?"
        description={`"${editingExercise?.name ?? ''}" will be removed from your exercise library. Logged history remains intact.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!editingExercise) return;
          await exerciseRepo.softDelete(editingExercise.id);
          pushToast(`Deleted "${editingExercise.name}"`, 'info');
          setDeleteConfirmOpen(false);
          onClose();
          onDeleted?.();
        }}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </BottomSheet>
  );
}
