'use client';

import { apiFetch } from '@/lib/apiFetch';
import { useEffect, useState } from 'react';

interface ClassTotalPracticeProps {
  studentId: string;
  /** Change this to fetch the total again, e.g. after a practice is logged. */
  refreshKey?: number;
}

export default function ClassTotalPractice({ studentId, refreshKey = 0 }: ClassTotalPracticeProps) {
  const [totalPractices, setTotalPractices] = useState<number>(0);
  const [milestone, setMilestone] = useState<number>(500);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchClassTotal() {
      // Only the first load shows a placeholder; refreshes update in place.
      setError(null);

      try {
        const response = await apiFetch(`/api/student/class-total?studentId=${studentId}`);

        if (response.status === 403) {
          setError('Class total access requires opt-in');
          return;
        }

        if (!response.ok) {
          throw new Error(`Failed to fetch class total: ${response.status}`);
        }

        const data = await response.json();
        setTotalPractices(data.total_practices || 0);
        setMilestone(data.milestone || 500);
      } catch (err) {
        console.error('Error fetching class total:', err);
        setError('Failed to load class total');
      } finally {
        setLoading(false);
      }
    }

    if (studentId) {
      fetchClassTotal();
    }
  }, [studentId, refreshKey]);

  if (loading) {
    return (
      <div className="portal-card rounded-3xl p-5 sm:p-8" aria-busy="true">
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-1/2 rounded bg-[var(--portal-line)]"></div>
          <div className="h-3 rounded bg-[var(--portal-line)]"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return null;
  }

  const percent = milestone > 0 ? Math.min(100, Math.round((totalPractices / milestone) * 100)) : 0;
  const reachedGoal = totalPractices >= milestone;
  const remaining = Math.max(0, milestone - totalPractices);

  return (
    <section className="portal-card rounded-3xl p-5 sm:p-8" aria-labelledby="class-goal-heading">
      <h2 id="class-goal-heading" className="text-xl font-semibold portal-ink">
        Class goal
      </h2>
      <p className="mt-1 text-sm portal-muted">Every day anyone in the class logs counts toward it.</p>

      <div className="mt-5 flex items-baseline justify-between gap-4">
        <p className="text-3xl font-bold portal-ink">
          {totalPractices.toLocaleString()}
          <span className="ml-2 text-base font-medium portal-muted">of {milestone.toLocaleString()} days</span>
        </p>
      </div>

      <div
        className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[var(--portal-line)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={milestone}
        aria-valuenow={totalPractices}
        aria-label="Class practice goal"
      >
        <div
          className="h-3 rounded-full bg-[var(--portal-forest)] transition-[width] duration-700 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      <p className="mt-4 text-base portal-ink">
        {reachedGoal
          ? 'Goal reached. Keep logging while a new goal is set.'
          : `${remaining.toLocaleString()} more ${remaining === 1 ? 'day' : 'days'} to reach the goal together.`}
      </p>
    </section>
  );
}
