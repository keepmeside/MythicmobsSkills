import { useEffect, useState } from 'react';
import { getJobStatus } from '../api/jobs';

const initial = {
  percent: 0,
  step: '',
  state: 'idle', // idle | waiting | active | completed | failed
  result: null,
  error: null,
};

export function useJobProgress(jobId, { pollIntervalMs = 1500 } = {}) {
  const [info, setInfo] = useState(initial);

  useEffect(() => {
    if (!jobId) {
      setInfo(initial);
      return;
    }

    let cancelled = false;
    let timerId = null;

    const poll = async () => {
      try {
        const { ok, data } = await getJobStatus(jobId);
        if (cancelled) return;
        if (!ok || !data?.job) {
          setInfo((prev) => ({
            ...prev,
            state: 'failed',
            error: data?.error || 'Job not found',
          }));
          return;
        }

        const job = data.job;
        const rawProgress = job.progress;
        let percent = 0;
        let step = '';

        if (typeof rawProgress === 'number') {
          percent = rawProgress;
        } else if (rawProgress && typeof rawProgress === 'object') {
          percent = Number(rawProgress.percent || 0);
          step = String(rawProgress.step || '');
        }

        const next = {
          percent: Math.max(0, Math.min(100, percent)),
          step,
          state: job.state || 'waiting',
          result: null,
          error: null,
        };

        if (job.state === 'completed') {
          next.percent = 100;
          next.step = next.step || 'complete';
          next.result = job.returnvalue || null;
        } else if (job.state === 'failed') {
          next.error = job.failedReason || 'Job failed';
        }

        setInfo(next);

        if (job.state === 'completed' || job.state === 'failed') {
          return;
        }

        timerId = setTimeout(poll, pollIntervalMs);
      } catch (e) {
        if (cancelled) return;
        setInfo((prev) => ({
          ...prev,
          state: 'failed',
          error: e?.message || String(e),
        }));
      }
    };

    poll();

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [jobId, pollIntervalMs]);

  return info;
}


