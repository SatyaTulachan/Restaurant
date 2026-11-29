import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../api/client";

/**
 * Loads data now and again every `interval` ms (paused while the tab is hidden).
 * `fetcher` should return a promise of the data. Keeps the last good data on refresh errors.
 */
export default function usePolling(fetcher, deps = [], interval = 5000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fetchRef = useRef(fetcher);
  useEffect(() => {
    fetchRef.current = fetcher;
  });

  const reload = useCallback(async () => {
    try {
      const result = await fetchRef.current();
      setData(result);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    if (!interval) return undefined;
    const id = setInterval(() => {
      if (!document.hidden) reload();
    }, interval);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, interval]);

  return { data, error, loading, reload, setData };
}
