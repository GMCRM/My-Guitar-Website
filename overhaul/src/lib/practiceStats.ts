// Date and streak helpers for the practice log. A practiced day is stored as a
// local calendar date string (YYYY-MM-DD), one row per day.

const pad2 = (value: number) => value.toString().padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
  return dateKey(now);
}

function shiftDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Days in a row ending today. If today isn't logged yet the streak is still
 * alive and counts back from yesterday, so it doesn't drop to 0 each morning.
 */
export function currentStreak(days: Set<string>, now: Date = new Date()): number {
  let cursor = days.has(dateKey(now)) ? now : shiftDays(now, -1);
  let count = 0;
  while (days.has(dateKey(cursor))) {
    count += 1;
    cursor = shiftDays(cursor, -1);
  }
  return count;
}

/** Longest run of consecutive practiced days. */
export function bestStreak(days: Set<string>): number {
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of sorted) {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    run = previous && dateKey(shiftDays(previous, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }
  return best;
}

export interface WeekDay {
  key: string;
  label: string;
  isToday: boolean;
  isFuture: boolean;
  practiced: boolean;
}

/** The current week, Sunday to Saturday, to match the calendar. */
export function currentWeek(days: Set<string>, now: Date = new Date()): WeekDay[] {
  const start = shiftDays(now, -now.getDay());
  const today = dateKey(now);
  const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return labels.map((label, index) => {
    const key = dateKey(shiftDays(start, index));
    return {
      key,
      label,
      isToday: key === today,
      isFuture: key > today,
      practiced: days.has(key),
    };
  });
}

export function countInMonth(days: Set<string>, year: number, monthIndex: number): number {
  const prefix = `${year}-${pad2(monthIndex + 1)}-`;
  let count = 0;
  for (const key of days) if (key.startsWith(prefix)) count += 1;
  return count;
}
