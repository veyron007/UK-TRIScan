/**
 * UK-TRIScan — useAsync hook
 * --------------------------
 * Reusable async data hook with consistent loading / error state and stale-
 * result cancellation. Pages use this so every screen handles loading and
 * failure the same way.
 *
 *   const { data, loading, error, reload } = useAsync(() => getSummary(), []);
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAsyncResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useAsync<T>(
  fn: () => Promise<T>,
  deps: unknown[],
): UseAsyncResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Bumped on each run; a settled run only commits if it is still the latest.
  const runIdRef = useRef(0);
  // Manual reload trigger.
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    const runId = ++runIdRef.current;
    let active = true;

    setLoading(true);
    setError(null);

    fn()
      .then((result) => {
        if (!active || runId !== runIdRef.current) return;
        setData(result);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (!active || runId !== runIdRef.current) return;
        const msg =
          e instanceof Error ? e.message : 'Something went wrong loading data.';
        setError(msg);
        setLoading(false);
      });

    return () => {
      active = false;
    };
    // fn intentionally omitted: callers pass an inline closure each render;
    // deps + nonce control re-execution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { data, loading, error, reload };
}

export default useAsync;
