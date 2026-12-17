'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';

interface Options {
  /** The student whose log is shown. */
  studentId: string | null | undefined;
  /** Teacher or admin viewing a student: uses the admin routes. */
  viewingAsTeacher: boolean;
  /** Teacher read-only view: changes are blocked. */
  readOnly: boolean;
}

export interface PracticeLog {
  days: Set<string>;
  loading: boolean;
  error: string | null;
  /** Increases after every saved change, so other widgets can refresh. */
  version: number;
  readOnly: boolean;
  setDay: (key: string, practiced: boolean) => Promise<boolean>;
  clearError: () => void;
}

/**
 * The practice log for one student. Changes show at once and are saved in the
 * background; if saving fails the change is undone and `error` says so.
 */
export function usePracticeLog({ studentId, viewingAsTeacher, readOnly }: Options): PracticeLog {
  const [days, setDays] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!studentId) {
      setDays(new Set());
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const url = viewingAsTeacher
          ? `/api/admin/habits?studentId=${studentId}&all=1`
          : `/api/student/habits?studentId=${studentId}&all=1`;
        const response = await apiFetch(url, { cache: 'no-store' });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not load');
        if (!cancelled) setDays(new Set((result.data || []).map((row: { date: string }) => row.date)));
      } catch {
        if (!cancelled) setError('Could not load your practice log. Check your connection and refresh.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [studentId, viewingAsTeacher]);

  const setDay = useCallback(
    async (key: string, practiced: boolean) => {
      if (readOnly || !studentId) return false;

      const apply = (value: boolean) =>
        setDays((previous) => {
          const next = new Set(previous);
          if (value) next.add(key);
          else next.delete(key);
          return next;
        });

      apply(practiced);
      setError(null);

      try {
        const response = viewingAsTeacher
          ? await apiFetch('/api/admin/habits', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ studentId, date: key, completed: practiced }),
            })
          : await apiFetch(`/api/student/habits?studentId=${studentId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ date: key, completed: practiced }),
            });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Save failed');
        apply(Boolean(result.completed));
        setVersion((v) => v + 1);
        return true;
      } catch {
        apply(!practiced);
        setError(
          practiced
            ? "That didn't save. Check your connection and tap again."
            : "That change didn't save. Check your connection and try again."
        );
        return false;
      }
    },
    [readOnly, studentId, viewingAsTeacher]
  );

  return {
    days,
    loading,
    error,
    version,
    readOnly,
    setDay,
    clearError: () => setError(null),
  };
}
