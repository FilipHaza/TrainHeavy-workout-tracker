import type { EffortScale } from './types';
import { formatDecimal, parseDecimalInput } from './numbers';

/** Canonical RPE value for 4+ RIR / easy warm-up sets. */
export const WARMUP_DEFAULT_RPE = 6;

export interface EffortOption {
  rpe: number;
  rirLabel: string;
  rpeLabel: string;
  description: string;
  accentClass: string;
}

/**
 * Whole-number RPE / RIR scale options presented in the EffortPickerSheet.
 * Ordered from highest effort (0 RIR / RPE 10) to lightest (4+ RIR / RPE ≤6).
 */
export const EFFORT_OPTIONS: EffortOption[] = [
  {
    rpe: 10,
    rirLabel: '0',
    rpeLabel: '10',
    description: 'No reps left (max effort)',
    accentClass: 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/35',
  },
  {
    rpe: 9,
    rirLabel: '1',
    rpeLabel: '9',
    description: '1 rep left in reserve',
    accentClass: 'bg-[#F97316]/15 text-[#FB923C] border-[#F97316]/35',
  },
  {
    rpe: 8,
    rirLabel: '2',
    rpeLabel: '8',
    description: '2 reps left in reserve',
    accentClass: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35',
  },
  {
    rpe: 7,
    rirLabel: '3',
    rpeLabel: '7',
    description: '3 reps left in reserve',
    accentClass: 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/35',
  },
  {
    rpe: 6,
    rirLabel: '4+',
    rpeLabel: '≤6',
    description: '4+ reps left (easy / warm-up)',
    accentClass: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/35',
  },
];

/**
 * Effort is stored canonically on WorkoutSet as `rpe` in [5.0, 10.0].
 * RIR maps cleanly via RIR = 10 - RPE (so RPE 10 = RIR 0, RPE 8 = RIR 2, RPE <=6 = 4+ RIR).
 */
export function rpeToRir(rpe: number): number {
  return Math.round((10 - rpe) * 10) / 10;
}

export function rirToRpe(rir: number): number {
  return Math.round((10 - rir) * 10) / 10;
}

export function formatEffortValue(rpe: number | null | undefined, scale: EffortScale): string {
  if (rpe === null || rpe === undefined || !Number.isFinite(rpe)) return '';
  if (rpe <= WARMUP_DEFAULT_RPE) {
    return scale === 'rir' ? '4+' : '≤6';
  }
  const display = scale === 'rpe' ? rpe : rpeToRir(rpe);
  return formatDecimal(display);
}

export function formatEffortBadge(rpe: number | null | undefined, scale: EffortScale): string {
  if (rpe === null || rpe === undefined || !Number.isFinite(rpe)) return '';
  const val = formatEffortValue(rpe, scale);
  return scale === 'rpe' ? `@${val}` : `${val} RIR`;
}

export function parseEffortInput(raw: string, scale: EffortScale): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (scale === 'rir' && /^4\+$/.test(trimmed)) {
    return WARMUP_DEFAULT_RPE;
  }
  if (scale === 'rpe' && /^(≤|<=)6$/.test(trimmed)) {
    return WARMUP_DEFAULT_RPE;
  }

  const val = parseDecimalInput(trimmed);
  if (val === null) return null;

  if (scale === 'rpe') {
    if (val < 5 || val > 10) return null;
    return Math.round(val * 2) / 2;
  } else {
    if (val < 0 || val > 5) return null;
    const rpe = rirToRpe(val);
    return Math.round(rpe * 2) / 2;
  }
}
