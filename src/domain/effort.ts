import type { EffortScale } from './types';
import { formatDecimal, parseDecimalInput } from './numbers';

/**
 * Effort is stored canonically on WorkoutSet as `rpe` in [5.0, 10.0].
 * RIR maps cleanly via RIR = 10 - RPE (so RPE 10 = RIR 0, RPE 8.5 = RIR 1.5, RPE 6 = RIR 4).
 */
export function rpeToRir(rpe: number): number {
  return Math.round((10 - rpe) * 10) / 10;
}

export function rirToRpe(rir: number): number {
  return Math.round((10 - rir) * 10) / 10;
}

export function formatEffortValue(rpe: number | null | undefined, scale: EffortScale): string {
  if (rpe === null || rpe === undefined || !Number.isFinite(rpe)) return '';
  const display = scale === 'rpe' ? rpe : rpeToRir(rpe);
  return formatDecimal(display);
}

export function formatEffortBadge(rpe: number | null | undefined, scale: EffortScale): string {
  if (rpe === null || rpe === undefined || !Number.isFinite(rpe)) return '';
  const val = formatEffortValue(rpe, scale);
  return scale === 'rpe' ? `@${val}` : `${val} RIR`;
}

export function parseEffortInput(raw: string, scale: EffortScale): number | null {
  const val = parseDecimalInput(raw);
  if (val === null) return null;

  if (scale === 'rpe') {
    if (val < 5 || val > 10) return null;
    // Snap cleanly to 0.5 increments or allow exact half/integer values
    return Math.round(val * 2) / 2;
  } else {
    if (val < 0 || val > 5) return null;
    const rpe = rirToRpe(val);
    return Math.round(rpe * 2) / 2;
  }
}
