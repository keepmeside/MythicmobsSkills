import { buildApiUrl } from '../config';

/**
 * Get BullMQ job status from backend.
 *
 * @param {string} jobId
 * @returns {Promise<{ ok: boolean, status: number, data: any }>}
 */
export async function getJobStatus(jobId) {
  if (!jobId) throw new Error('jobId is required');
  const url = buildApiUrl(`/api/jobs/${encodeURIComponent(jobId)}`);

  const res = await fetch(url);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}


