import { useEffect, useState } from 'react';
import { getHealth, getMcpStats } from '../api/system';

const initial = {
  loading: true,
  error: null,
  health: null,
  mcp: null,
};

export function useSystemStatus({ pollIntervalMs = 10000 } = {}) {
  const [state, setState] = useState(initial);

  useEffect(() => {
    let cancelled = false;
    let timerId = null;

    const load = async () => {
      try {
        const [healthRes, mcpRes] = await Promise.allSettled([
          getHealth(),
          getMcpStats(),
        ]);

        if (cancelled) return;

        const health =
          healthRes.status === 'fulfilled' && healthRes.value.ok
            ? healthRes.value.data
            : null;
        const mcp =
          mcpRes.status === 'fulfilled' && mcpRes.value.ok
            ? mcpRes.value.data
            : null;

        setState({
          loading: false,
          error: null,
          health,
          mcp,
        });
      } catch (e) {
        if (cancelled) return;
        setState({
          loading: false,
          error: e?.message || String(e),
          health: null,
          mcp: null,
        });
      } finally {
        if (!cancelled && pollIntervalMs > 0) {
          timerId = setTimeout(load, pollIntervalMs);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [pollIntervalMs]);

  return state;
}


