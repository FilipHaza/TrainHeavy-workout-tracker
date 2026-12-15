const SHORT_DATE_FMT = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const SHORT_DATE_YEAR_FMT = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const SHORT_WEEKDAY_DATE_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const SHORT_WEEKDAY_DATE_YEAR_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const MONTH_YEAR_FMT = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const FULL_DATETIME_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
}

export function formatShortDate(value: string | Date): string {
  return SHORT_DATE_FMT.format(toDate(value));
}

export function formatShortDateWithYear(value: string | Date): string {
  return SHORT_DATE_YEAR_FMT.format(toDate(value));
}

export function formatShortWeekdayDate(value: string | Date): string {
  return SHORT_WEEKDAY_DATE_FMT.format(toDate(value));
}

export function formatShortWeekdayDateWithYear(value: string | Date): string {
  return SHORT_WEEKDAY_DATE_YEAR_FMT.format(toDate(value));
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return MONTH_YEAR_FMT.format(new Date(year, monthIndex, 1));
}

export function formatFullDateTime(value: string | Date): string {
  return FULL_DATETIME_FMT.format(toDate(value));
}
