import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../lib/format";

// Run an async loader, track loading/error, ignore stale answers.
// deps: reload when these change. Returns { data, setData, loading, error, reload }.
export default function useFetch(loader, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const callId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++callId.current;
      if (!silent) setLoading(true);
      try {
        const result = await run();
        if (id === callId.current) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (id === callId.current) setError(errorMessage(err, "Could not load data"));
      } finally {
        if (id === callId.current) setLoading(false);
      }
    },
    [run]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
}
