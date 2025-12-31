// Frontend API configuration
// Uses relative URLs to go through Next.js rewrites/proxy
// This avoids CORS issues in WSL2 environments

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || '';

export function buildApiUrl(path) {
  const base = API_BASE_URL.replace(/\/+$/, '');
  const suffix = String(path || '').startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}


