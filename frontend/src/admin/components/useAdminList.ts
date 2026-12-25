import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import type { Page } from '../api/types';
import { done } from './Toaster';
import { useRefresh } from './usePhone';

/**
 * Loads one page of a staff list and keeps it in step with status changes,
 * edits and deletions. The list views (visit requests, bookings, messages) work
 * the same way, so they share this.
 */
export function useAdminList<T extends { id: number; status: S }, S extends string = T['status']>(
  load: (page: number) => Promise<Page<T>>,
  update: (id: number, status: S) => Promise<T>,
  deps: unknown[] = [],
) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<T> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await load(page));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load the list');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, ...deps]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useRefresh(refresh);

  const changeStatus = async (id: number, status: S) => {
    setBusyId(id);
    setError('');
    try {
      const updated = await update(id, status);
      setData((current) =>
        current ? { ...current, items: current.items.map((item) => (item.id === id ? updated : item)) } : current,
      );
      done('Status changed');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the status');
    } finally {
      setBusyId(null);
    }
  };

  /**
   * Runs an edit or a deletion on one row, says so (`succeeded`), then loads the list again.
   * Returns true when it went through, so a form knows it may close.
   */
  const act = async (id: number, action: () => Promise<unknown>, failed: string, succeeded: string): Promise<boolean> => {
    setBusyId(id);
    setError('');
    try {
      await action();
      done(succeeded);
      await refresh();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failed);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  return { page, setPage, data, error, loading, busyId, refresh, changeStatus, act };
}
