import { buildApiUrl } from '../config';

/**
 * Get backend health (db/cache/queue).
 *
 * @returns {Promise<{ ok: boolean, status: number, data: any }>}
 */
export async function getHealth() {
  const url = buildApiUrl('/api/system/health');
  const res = await fetch(url, { mode: 'cors' });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

/**
 * Get MCP usage stats (for debugging/monitoring UI).
 *
 * @returns {Promise<{ ok: boolean, status: number, data: any }>}
 */
export async function getMcpStats() {
  const url = buildApiUrl('/api/system/mcp-stats');
  const res = await fetch(url, { mode: 'cors' });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}


