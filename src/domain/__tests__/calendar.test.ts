import { describe, expect, it } from 'vitest';
import { formatWeekRangeLabel, getWeekDays, toLocalDateKey } from '../calendar';

describe('weekly calendar utilities', () => {
  it('computes Monday-Sunday week days and marks today accurately', () => {
    // Monday Dec 14, 2026
    const anchor = new Date(2026, 11, 16, 14, 30); // Wednesday Dec 16, 2026
    const days = getWeekDays(0, anchor);

    expect(days).toHaveLength(7);
    expect(days.map((d) => d.weekdayShort)).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    expect(days[0].dateKey).toBe('2026-12-14');
    expect(days[6].dateKey).toBe('2026-12-20');
    expect(days[2].isToday).toBe(true);
    expect(days[0].isToday).toBe(false);
    expect(formatWeekRangeLabel(days)).toBe('Dec 14 – Dec 20');
  });

  it('shifts weeks backward and forward across year boundaries', () => {
    const anchor = new Date(2026, 11, 30, 10, 0); // Dec 30, 2026
    const current = getWeekDays(0, anchor);
    expect(current[0].dateKey).toBe('2026-12-28');
    expect(current[6].dateKey).toBe('2027-01-03');
    expect(formatWeekRangeLabel(current)).toBe('Dec 28 – Jan 3');

    const prev = getWeekDays(-1, anchor);
    expect(prev[0].dateKey).toBe('2026-12-21');
    expect(prev[6].dateKey).toBe('2026-12-27');
    expect(toLocalDateKey(prev[0].date)).toBe('2026-12-21');
  });
});
