import { Upload } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { BackupValidationResult } from '../../domain/backup';

interface JsonBackupImportTabProps {
  validation: BackupValidationResult | null;
  mode: 'merge' | 'replace';
  importing: boolean;
  onSelectFile: (file: File | undefined) => void;
  onChangeMode: (mode: 'merge' | 'replace') => void;
  onConfirm: () => void;
}

export function JsonBackupImportTab({
  validation,
  mode,
  importing,
  onSelectFile,
  onChangeMode,
  onConfirm,
}: JsonBackupImportTabProps) {
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  return (
    <div className="space-y-4">
      <label className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/[0.18] bg-[#1B1B24]/50 text-xs font-semibold text-[#C4C4D0] hover:border-[#3B82F6] focus-within:ring-2 focus-within:ring-[#3B82F6]">
        <Upload className="h-5 w-5 text-[#3B82F6]" aria-hidden="true" />
        <span>Select TrainHeavy .json backup file</span>
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            onSelectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {validation && !validation.valid && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#F87171]"
        >
          {validation.error}
        </div>
      )}

      {validation?.valid && validation.stats && (
        <div className="space-y-3 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
          <div className="text-xs font-bold text-[#34D399]">Valid TrainHeavy Backup Found</div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-lg bg-[#121217] p-2">
              <div className="text-[#8E8EA0]">Exercises</div>
              <div className="font-bold tabular-nums text-[#F4F4F7]">
                {validation.stats.exercises}
              </div>
            </div>
            <div className="rounded-lg bg-[#121217] p-2">
              <div className="text-[#8E8EA0]">Templates</div>
              <div className="font-bold tabular-nums text-[#F4F4F7]">
                {validation.stats.templates}
              </div>
            </div>
            <div className="rounded-lg bg-[#121217] p-2">
              <div className="text-[#8E8EA0]">Workouts</div>
              <div className="font-bold tabular-nums text-[#F4F4F7]">
                {validation.stats.completedWorkouts}
              </div>
            </div>
            <div className="rounded-lg bg-[#121217] p-2">
              <div className="text-[#8E8EA0]">Weights</div>
              <div className="font-bold tabular-nums text-[#10B981]">
                {validation.stats.bodyWeightEntries}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              aria-pressed={mode === 'merge'}
              onClick={() => onChangeMode('merge')}
              className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                mode === 'merge'
                  ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                  : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
              }`}
            >
              Merge with Existing
            </button>
            <button
              type="button"
              aria-pressed={mode === 'replace'}
              onClick={() => onChangeMode('replace')}
              className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                mode === 'replace'
                  ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#F87171]'
                  : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
              }`}
            >
              Replace All Data
            </button>
          </div>

          <Button
            variant={mode === 'replace' ? 'danger' : 'success'}
            className="w-full"
            disabled={importing}
            onClick={() => (mode === 'replace' ? setConfirmReplaceOpen(true) : onConfirm())}
          >
            {importing ? 'Restoring…' : mode === 'replace' ? 'Replace All Data' : 'Restore Backup'}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmReplaceOpen}
        title="Replace All Local Data?"
        description="All exercises, templates, workouts and bodyweight entries on this device will be replaced by the backup. This cannot be undone."
        confirmLabel="Replace All Data"
        variant="danger"
        onCancel={() => setConfirmReplaceOpen(false)}
        onConfirm={() => {
          setConfirmReplaceOpen(false);
          onConfirm();
        }}
      />
    </div>
  );
}
