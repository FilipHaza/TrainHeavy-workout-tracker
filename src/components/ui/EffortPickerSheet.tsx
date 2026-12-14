import { Check, X } from 'lucide-react';
import { EFFORT_OPTIONS, WARMUP_DEFAULT_RPE } from '../../domain/effort';
import type { EffortScale } from '../../domain/types';
import { BottomSheet } from './BottomSheet';

interface EffortPickerSheetProps {
  open: boolean;
  onClose: () => void;
  effortScale: EffortScale;
  valueRpe: number | null;
  setLabel?: string;
  onSelect: (nextRpe: number | null) => void;
}

export function EffortPickerSheet({
  open,
  onClose,
  effortScale,
  valueRpe,
  setLabel,
  onSelect,
}: EffortPickerSheetProps) {
  const title =
    effortScale === 'rir'
      ? `Select RIR${setLabel ? ` · Set ${setLabel}` : ''}`
      : `Select RPE${setLabel ? ` · Set ${setLabel}` : ''}`;

  const subtitle =
    effortScale === 'rir'
      ? 'Reps in Reserve (0 = max effort, 4+ = light / warm-up)'
      : 'Rate of Perceived Exertion (10 = max effort, ≤6 = warm-up)';

  const isSelectedOption = (optionRpe: number): boolean => {
    if (valueRpe === null) return false;
    if (optionRpe === WARMUP_DEFAULT_RPE) {
      return valueRpe <= WARMUP_DEFAULT_RPE;
    }
    return Math.round(valueRpe) === optionRpe;
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-2">
        {EFFORT_OPTIONS.map((opt) => {
          const selected = isSelectedOption(opt.rpe);
          const primaryLabel = effortScale === 'rir' ? opt.rirLabel : opt.rpeLabel;
          const secondaryLabel =
            effortScale === 'rir' ? `RPE ${opt.rpeLabel}` : `${opt.rirLabel} RIR`;

          return (
            <button
              key={opt.rpe}
              type="button"
              onClick={() => {
                onSelect(opt.rpe);
                onClose();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                selected
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15'
                  : 'border-white/[0.08] bg-[#1B1B24]/70 hover:bg-[#1B1B24]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border text-sm font-extrabold tabular-nums ${opt.accentClass}`}
                >
                  {primaryLabel}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#F4F4F7]">{opt.description}</div>
                  <div className="text-[11px] font-medium text-[#8E8EA0]">{secondaryLabel}</div>
                </div>
              </div>

              {selected && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#3B82F6] text-white">
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                </span>
              )}
            </button>
          );
        })}

        {valueRpe !== null && (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              onClose();
            }}
            className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#1B1B24]/50 text-xs font-semibold text-[#8E8EA0] hover:bg-[#1B1B24] hover:text-[#F4F4F7] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            Clear {effortScale.toUpperCase()}
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
