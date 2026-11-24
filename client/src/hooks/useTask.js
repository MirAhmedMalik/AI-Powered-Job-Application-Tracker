import { useCallback, useEffect, useRef, useState } from "react";
import { agentApi } from "../services/agent";

// Follow a background task. start(taskId) begins polling; onDone(task) runs once when it ends.
export default function useTask(onDone) {
  const [task, setTask] = useState(null); // { id, status, progress, error, result }
  const [id, setId] = useState(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!id) return;
    let active = true;
    let timer;
    let misses = 0;
    const tick = async () => {
      try {
        const t = await agentApi.task(id);
        if (!active) return;
        misses = 0;
        setTask(t);
        if (t.status === "done" || t.status === "failed") {
          setId(null);
          done.current?.(t);
          return;
        }
      } catch {
        // a short network problem must not end the wait
        if (!active) return;
        if (++misses >= 8) {
          const lost = { id, status: "failed", error: "Lost contact with the server. Reload the page." };
          setTask(lost);
          setId(null);
          done.current?.(lost);
          return;
        }
      }
      timer = setTimeout(tick, 1500);
    };
    tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id]);

  const start = useCallback((taskId) => {
    setTask({ id: taskId, status: "queued", progress: { done: 0, total: 0 } });
    setId(taskId);
  }, []);

  return { task, running: Boolean(id), start };
}
