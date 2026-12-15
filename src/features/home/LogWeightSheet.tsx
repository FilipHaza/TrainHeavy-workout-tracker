import { Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { NumericInput } from '../../components/ui/NumericInput';
import { bodyWeightRepo } from '../../data/repositories/bodyWeightRepo';
import { toLocalDateKey } from '../../domain/calendar';
import type { BodyWeightEntry } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface LogWeightSheetProps {
  open: boolean;
  onClose: () => void;
  editingEntry?: BodyWeightEntry | null;
  latestWeightKg?: number | null;
}

export function LogWeightSheet({
  open,
  onClose,
  editingEntry,
  latestWeightKg,
}: LogWeightSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [weightKg, setWeightKg] = useState<number | null>(
    editingEntry ? editingEntry.weightKg : (latestWeightKg ?? null),
  );
  const [date, setDate] = useState(() => (editingEntry ? editingEntry.date : toLocalDateKey(new Date())));
  const [note, setNote] = useState(editingEntry ? editingEntry.note : '');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const dateInputId = useId();
  const noteInputId = useId();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weightKg === null || weightKg <= 0) {
      pushToast('Enter a valid bodyweight in kg.', 'warning');
      return;
    }

    setSaving(true);
    try {
      if (editingEntry) {
        await bodyWeightRepo.update(editingEntry.id, {
          weightKg,
          date,
          note,
        });
        pushToast('Bodyweight entry updated', 'success');
      } else {
        await bodyWeightRepo.logWeight({
          weightKg,
          date,
          note,
        });
        pushToast(`Logged ${weightKg} kg`, 'success');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingEntry || saving) return;
    setSaving(true);
    try {
      await bodyWeightRepo.softDelete(editingEntry.id);
      pushToast('Weight entry deleted', 'info');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingEntry ? 'Edit Bodyweight' : 'Log Bodyweight'}
      subtitle="Supports comma or dot decimals (e.g. 81,5)"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Weight (kg)
            </label>
            <NumericInput
              mode="decimal"
              value={weightKg}
              onCommit={setWeightKg}
              placeholder="80,5"
              min={20}
              max={350}
              ariaLabel="Bodyweight in kg"
            />
          </div>

          <div>
            <label
              htmlFor={dateInputId}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
            >
              Date
            </label>
            <input
              id={dateInputId}
              name="weightDate"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="h-10 w-full rounded-lg border border-white/[0.06] bg-[#1B1B24]/90 px-2.5 text-sm font-semibold tabular-nums text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={noteInputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Note (optional)
          </label>
          <input
            id={noteInputId}
            name="weightNote"
            autoComplete="off"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Morning fasted…"
            className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
        </div>

        <div className="flex gap-2.5 pt-2">
          {editingEntry && (
            <Button
              type="button"
              variant="danger"
              disabled={saving}
              aria-label="Delete weight entry"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? 'Saving…' : 'Save Weight'}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Weight Entry?"
        description="This bodyweight entry will be removed from your history."
        confirmLabel="Delete"
        variant="danger"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void handleDelete();
        }}
      />
    </BottomSheet>
  );
}
