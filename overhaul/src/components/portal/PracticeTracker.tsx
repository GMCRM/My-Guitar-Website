'use client';

import { useMemo, useRef, useState } from 'react';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import type { PracticeLog } from '@/hooks/usePracticeLog';
import {
  bestStreak,
  countInMonth,
  currentStreak,
  currentWeek,
  dateKey,
  todayKey,
} from '@/lib/practiceStats';

interface Props {
  log: PracticeLog;
  /** Shown under the calendar, e.g. the class total and leaderboard. */
  children?: React.ReactNode;
}

const STRING_REST = 12;

function stringPath(controlY: number) {
  return `M0 ${STRING_REST} Q 200 ${controlY} 400 ${STRING_REST}`;
}

export default function PracticeTracker({ log, children }: Props) {
  const { days, loading, error, readOnly, setDay } = log;
  const scope = useRef<HTMLDivElement>(null);
  const [celebrate, setCelebrate] = useState(0);
  const previousStreak = useRef(0);

  const today = todayKey();
  const loggedToday = days.has(today);
  const streak = useMemo(() => currentStreak(days), [days]);
  const best = useMemo(() => bestStreak(days), [days]);
  const week = useMemo(() => currentWeek(days), [days]);
  const now = new Date();
  const monthCount = countInMonth(days, now.getFullYear(), now.getMonth());

  const { contextSafe } = useGSAP({ scope });

  // The moment of logging: the string rings out, the button settles and the
  // streak counts up. Reduced motion skips straight to the result.
  useGSAP(
    () => {
      if (celebrate === 0 || prefersReducedMotion()) return;

      const string = scope.current?.querySelector<SVGPathElement>('.practice-string');
      const ring = { y: STRING_REST };
      const tl = gsap.timeline();

      tl.fromTo('.practice-button', { scale: 0.94 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)' }, 0);

      if (string) {
        const amplitudes = [-10, 9, -7, 5, -3, 2, 0];
        amplitudes.forEach((amp, index) => {
          tl.to(
            ring,
            {
              y: STRING_REST + amp,
              duration: 0.07 + index * 0.012,
              ease: 'sine.inOut',
              onUpdate: () => string.setAttribute('d', stringPath(ring.y)),
            },
            index === 0 ? 0 : '>'
          );
        });
      }

      tl.from(
        '.streak-number',
        { textContent: previousStreak.current, duration: 0.6, ease: 'power2.out', snap: { textContent: 1 } },
        0.1
      );
      tl.from('.week-dot-today', { scale: 0.3, duration: 0.5, ease: 'back.out(3)' }, 0.1);
    },
    { dependencies: [celebrate], scope }
  );

  const logToday = contextSafe(async () => {
    if (loggedToday || readOnly) return;
    previousStreak.current = streak;
    setCelebrate((c) => c + 1);
    await setDay(today, true);
  });

  const undoToday = async () => {
    if (!loggedToday || readOnly) return;
    await setDay(today, false);
  };

  const message = readOnly
    ? 'Read-only view: practice can only be logged by the student.'
    : loggedToday
    ? streak > 1
      ? `Nice work. That's ${streak} days in a row.`
      : 'Nice work. Come back tomorrow to start a streak.'
    : streak > 0
    ? `Log today to keep your ${streak}-day streak going.`
    : 'Tap after you play to start a streak.';

  return (
    <div ref={scope} className="space-y-6">
      {/* Today */}
      <section className="portal-hero rounded-3xl p-5 sm:p-8" aria-labelledby="today-heading">
        <p id="today-heading" className="text-sm font-medium portal-hero-muted">
          {new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(now)}
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          {loggedToday ? (
            <div
              className="practice-button flex min-h-20 flex-1 items-center justify-center gap-3 rounded-2xl px-6 text-xl font-semibold portal-done"
              role="status"
            >
              <CheckIcon className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
              Practiced today
            </div>
          ) : (
            <button
              type="button"
              onClick={logToday}
              disabled={readOnly || loading}
              className="practice-button min-h-20 flex-1 rounded-2xl px-6 text-xl font-semibold portal-action disabled:opacity-60"
            >
              I practiced today
            </button>
          )}
          {loggedToday && !readOnly && (
            <button
              type="button"
              onClick={undoToday}
              className="self-center rounded-lg px-4 py-2 text-base font-medium underline underline-offset-4 portal-hero-muted hover:text-white"
            >
              Undo
            </button>
          )}
        </div>

        <svg className="mt-4 h-6 w-full" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
          <path className="practice-string" d={stringPath(STRING_REST)} fill="none" strokeWidth="2" />
        </svg>

        <p className="mt-2 text-base portal-hero-text" aria-live="polite">
          {message}
        </p>

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900" role="alert">
            {error}
          </p>
        )}

        <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl portal-hero-tile p-3">
            <dt className="text-xs sm:text-sm portal-hero-muted">Streak</dt>
            <dd className="mt-1 text-2xl sm:text-3xl font-bold">
              <span className="streak-number">{streak}</span>
              <span className="ml-1 text-sm font-medium portal-hero-muted">{streak === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
          <div className="rounded-2xl portal-hero-tile p-3">
            <dt className="text-xs sm:text-sm portal-hero-muted">Best streak</dt>
            <dd className="mt-1 text-2xl sm:text-3xl font-bold">
              {best}
              <span className="ml-1 text-sm font-medium portal-hero-muted">{best === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
          <div className="rounded-2xl portal-hero-tile p-3">
            <dt className="text-xs sm:text-sm portal-hero-muted">This month</dt>
            <dd className="mt-1 text-2xl sm:text-3xl font-bold">
              {monthCount}
              <span className="ml-1 text-sm font-medium portal-hero-muted">{monthCount === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
        </dl>

        <ol className="mt-6 grid grid-cols-7 gap-2" aria-label="This week">
          {week.map((day) => (
            <li key={day.key} className="flex flex-col items-center gap-1.5">
              <span className={`text-xs ${day.isToday ? 'font-bold text-white' : 'portal-hero-muted'}`}>{day.label}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full ${
                  day.practiced ? 'portal-dot-on' : day.isFuture ? 'portal-dot-future' : 'portal-dot-off'
                } ${day.isToday ? 'week-dot-today ring-2 ring-white ring-offset-2 ring-offset-[var(--portal-deep)]' : ''}`}
              >
                {day.practiced && <CheckIcon className="h-5 w-5" strokeWidth={3} aria-hidden="true" />}
                <span className="sr-only">
                  {day.key}: {day.practiced ? 'practiced' : day.isFuture ? 'upcoming' : 'not logged'}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <PracticeCalendar log={log} />

      {children}
    </div>
  );
}

function buildMonthGrid(year: number, monthIndex: number) {
  const start = new Date(year, monthIndex, 1).getDay();
  const total = new Date(year, monthIndex + 1, 0).getDate();
  const grid: (number | null)[] = [];
  for (let i = 0; i < start; i++) grid.push(null);
  for (let day = 1; day <= total; day++) grid.push(day);
  while (grid.length % 7 !== 0) grid.push(null);
  return grid;
}

/** Practice history. Missed days can be added; removing a day asks first. */
function PracticeCalendar({ log }: { log: PracticeLog }) {
  const { days, readOnly, setDay } = log;
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const today = todayKey(now);
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();

  const go = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const onDay = async (key: string) => {
    if (readOnly || key > today) return;
    if (days.has(key)) {
      const label = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(
        new Date(`${key}T12:00:00`)
      );
      if (!window.confirm(`Remove practice on ${label}?`)) return;
      await setDay(key, false);
    } else {
      await setDay(key, true);
    }
  };

  return (
    <section className="portal-card rounded-3xl p-5 sm:p-8" aria-labelledby="calendar-heading">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id="calendar-heading" className="text-xl font-semibold portal-ink">
            Practice history
          </h2>
          {!readOnly && <p className="mt-1 text-sm portal-muted">Forgot to log a day? Tap it to add it.</p>}
        </div>
      </div>

      <div className="mx-auto mt-5 max-w-lg">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => go(-1)}
            className="flex h-11 w-11 items-center justify-center rounded-full portal-icon-button"
            aria-label="Previous month"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <h3 className="text-lg font-semibold portal-ink" aria-live="polite">
            {new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(year, month, 1))}
          </h3>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={isCurrentMonth}
            className="flex h-11 w-11 items-center justify-center rounded-full portal-icon-button disabled:opacity-30"
            aria-label="Next month"
          >
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-2 grid grid-cols-7 gap-1.5 sm:gap-2" aria-hidden="true">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="text-center text-xs font-semibold portal-muted">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {buildMonthGrid(year, month).map((day, index) => {
            if (day === null) return <div key={`empty-${index}`} className="h-11 sm:h-12" />;
            const key = dateKey(new Date(year, month, day));
            const practiced = days.has(key);
            const isToday = key === today;
            const isFuture = key > today;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onDay(key)}
                disabled={readOnly || isFuture}
                aria-pressed={practiced}
                aria-label={`${key}${practiced ? ', practiced' : ''}`}
                className={`h-11 sm:h-12 rounded-xl text-sm font-semibold ${
                  practiced ? 'portal-day-on' : 'portal-day-off'
                } ${isToday ? 'ring-2 ring-[var(--portal-bark)]' : ''} ${isFuture ? 'opacity-35' : ''}`}
              >
                {day}
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-center text-sm portal-muted">
          {countInMonth(days, year, month)} {countInMonth(days, year, month) === 1 ? 'day' : 'days'} practiced this month
        </p>
      </div>
    </section>
  );
}
