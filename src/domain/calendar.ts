export function toLocalDateKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMondayOfWeek(anchorDate: Date): Date {
  const copy = new Date(anchorDate);
  copy.setHours(0, 0, 0, 0);
  const dayOfWeek = copy.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = (dayOfWeek + 6) % 7;
  copy.setDate(copy.getDate() - diffToMonday);
  return copy;
}

export interface WeekDayInfo {
  dateKey: string;
  weekdayShort: 'Mo' | 'Tu' | 'We' | 'Th' | 'Fr' | 'Sa' | 'Su';
  dayNum: number;
  isToday: boolean;
  date: Date;
}

const WEEKDAY_LABELS: WeekDayInfo['weekdayShort'][] = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function getWeekDays(weekOffset = 0, now = new Date()): WeekDayInfo[] {
  const monday = getMondayOfWeek(now);
  monday.setDate(monday.getDate() + weekOffset * 7);
  const todayKey = toLocalDateKey(now);

  return WEEKDAY_LABELS.map((weekdayShort, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dateKey = toLocalDateKey(d);
    return {
      dateKey,
      weekdayShort,
      dayNum: d.getDate(),
      isToday: dateKey === todayKey,
      date: d,
    };
  });
}

const EN_US_SHORT_DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

export function formatWeekRangeLabel(days: WeekDayInfo[]): string {
  if (days.length === 0) return '';
  const start = days[0].date;
  const end = days[days.length - 1].date;
  return `${EN_US_SHORT_DATE.format(start)} – ${EN_US_SHORT_DATE.format(end)}`;
}
