const WHITESPACE_RE = /\s+/g;
const DECIMAL_RE = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const INTEGER_RE = /^\d+$/;
const DIGITS_OPT_RE = /^\d*$/;

/**
 * Parses decimal input accepting both comma (Czech mobile keyboard) and dot.
 * Returns null for empty/whitespace or invalid inputs, or clamps to >= 0 if nonNegative.
 */
export function parseDecimalInput(raw: string, opts?: { min?: number; max?: number }): number | null {
  const trimmed = raw.trim().replace(WHITESPACE_RE, '');
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  if (!DECIMAL_RE.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  if (opts?.min !== undefined && num < opts.min) return null;
  if (opts?.max !== undefined && num > opts.max) return null;
  return Math.round(num * 100) / 100;
}

export function parseIntegerInput(raw: string, opts?: { min?: number; max?: number }): number | null {
  const trimmed = raw.trim().replace(WHITESPACE_RE, '');
  if (!trimmed) return null;
  if (!INTEGER_RE.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(num)) return null;
  if (opts?.min !== undefined && num < opts.min) return null;
  if (opts?.max !== undefined && num > opts.max) return null;
  return num;
}

export function formatDecimal(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return String(Math.round(val * 100) / 100);
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  if (mins > 0) {
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }
  return `${secs}s`;
}

export function formatClockTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function splitMinutesSeconds(
  seconds: number | null | undefined,
): { mins: number; secs: number } | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return null;
  }
  const total = Math.max(0, Math.round(seconds));
  return {
    mins: Math.floor(total / 60),
    secs: total % 60,
  };
}

export function formatMinutesSeconds(seconds: number | null | undefined): string {
  const parts = splitMinutesSeconds(seconds);
  if (!parts) return '';
  return `${String(parts.mins).padStart(2, '0')}:${String(parts.secs).padStart(2, '0')}`;
}

export function parseMinutesSeconds(minRaw: string, secRaw: string): number | null {
  const minClean = minRaw.trim();
  const secClean = secRaw.trim();
  if (!minClean && !secClean) return null;
  if (!DIGITS_OPT_RE.test(minClean) || !DIGITS_OPT_RE.test(secClean)) return null;
  const mins = minClean ? Number.parseInt(minClean, 10) : 0;
  const secs = secClean ? Number.parseInt(secClean, 10) : 0;
  if (!Number.isFinite(mins) || !Number.isFinite(secs)) return null;
  return Math.max(0, mins * 60 + secs);
}
