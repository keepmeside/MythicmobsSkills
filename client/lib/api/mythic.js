import { buildApiUrl } from '../config';

/**
 * Call backend Mythic generator.
 * If asyncPreferred = true, backend may return 202 + { jobId, statusUrl }.
 *
 * @param {import('../types').GenerationPayload|Object} payload
 * @param {{ asyncPreferred?: boolean }} [options]
 * @returns {Promise<{ ok: boolean, status: number, data: import('../types').GenerationResult|any }>}
 */
export async function generateMythic(payload, { asyncPreferred = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (asyncPreferred) {
    headers['Prefer'] = 'respond-async';
  }

  const url = buildApiUrl(
    `/api/mythic/generate${asyncPreferred ? '?async=1' : ''}`
  );

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    mode: 'cors',
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return { ok: res.ok, status: res.status, data };
}

/**
 * Send review/feedback for generated YAML to learning system.
 *
 * @param {{ skillName: string, userFeedback: string, query: string, generatedYaml: string, score: number }} params
 * @returns {Promise<{ ok: boolean, status: number, data: any }>}
 */
export async function reviewMythic({
  skillName,
  userFeedback,
  query,
  generatedYaml,
  score,
}) {
  const url = buildApiUrl('/api/mythic/review');

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      skillName,
      userFeedback,
      query,
      generatedYaml,
      score,
    }),
    mode: 'cors',
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return { ok: res.ok, status: res.status, data };
}

/**
 * Fetch MythicMobs dictionary (mechanics, targeters, etc.).
 *
 * @returns {Promise<{ ok: boolean, status: number, data: any }>}
 */
export async function getDictionary() {
  const url = buildApiUrl('/api/mythic/dictionary');
  const res = await fetch(url);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}


