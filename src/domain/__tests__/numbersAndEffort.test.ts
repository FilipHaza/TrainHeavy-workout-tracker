import { describe, expect, it } from 'vitest';
import {
  formatClockTimer,
  formatDecimal,
  formatDuration,
  formatMinutesSeconds,
  parseDecimalInput,
  parseIntegerInput,
  parseMinutesSeconds,
  splitMinutesSeconds,
} from '../numbers';
import { formatEffortBadge, formatEffortValue, parseEffortInput, rirToRpe, rpeToRir } from '../effort';

describe('numbers & Czech decimal comma support', () => {
  it('parses both comma and dot decimal values', () => {
    expect(parseDecimalInput('72,5')).toBe(72.5);
    expect(parseDecimalInput('72.5')).toBe(72.5);
    expect(parseDecimalInput(' 100,25 ')).toBe(100.25);
    expect(parseDecimalInput(',5')).toBe(0.5);
    expect(parseDecimalInput('0')).toBe(0);
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
  });

  it('validates min/max bounds', () => {
    expect(parseDecimalInput('-5', { min: 0 })).toBeNull();
    expect(parseDecimalInput('10,5', { min: 5, max: 10 })).toBeNull();
    expect(parseIntegerInput('12')).toBe(12);
    expect(parseIntegerInput('12,5')).toBeNull();
  });

  it('formats durations and numbers cleanly', () => {
    expect(formatDecimal(72.5)).toBe('72.5');
    expect(formatDecimal(80)).toBe('80');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(90)).toBe('1:30');
    expect(formatClockTimer(65)).toBe('01:05');
  });

  it('splits, formats, and parses MM:SS durations accurately', () => {
    expect(splitMinutesSeconds(45)).toEqual({ mins: 0, secs: 45 });
    expect(splitMinutesSeconds(90)).toEqual({ mins: 1, secs: 30 });
    expect(splitMinutesSeconds(null)).toBeNull();
    expect(formatMinutesSeconds(45)).toBe('00:45');
    expect(formatMinutesSeconds(90)).toBe('01:30');
    expect(formatMinutesSeconds(null)).toBe('');
    expect(parseMinutesSeconds('', '')).toBeNull();
    expect(parseMinutesSeconds('0', '45')).toBe(45);
    expect(parseMinutesSeconds('01', '30')).toBe(90);
    expect(parseMinutesSeconds('0', '90')).toBe(90);
    expect(parseMinutesSeconds('1a', '10')).toBeNull();
  });
});

describe('effort RPE / RIR conversions', () => {
  it('converts bidirectionally without data loss', () => {
    expect(rpeToRir(10)).toBe(0);
    expect(rpeToRir(8.5)).toBe(1.5);
    expect(rirToRpe(1.5)).toBe(8.5);
    expect(rirToRpe(0)).toBe(10);
  });

  it('parses comma decimals in both RPE and RIR mode', () => {
    expect(parseEffortInput('8,5', 'rpe')).toBe(8.5);
    expect(parseEffortInput('1,5', 'rir')).toBe(8.5);
    expect(parseEffortInput('0', 'rir')).toBe(10);
    expect(parseEffortInput('11', 'rpe')).toBeNull();
  });

  it('formats effort values and badges by active scale', () => {
    expect(formatEffortValue(8.5, 'rpe')).toBe('8.5');
    expect(formatEffortValue(8.5, 'rir')).toBe('1.5');
    expect(formatEffortBadge(8.5, 'rpe')).toBe('@8.5');
    expect(formatEffortBadge(8.5, 'rir')).toBe('1.5 RIR');
  });
});
