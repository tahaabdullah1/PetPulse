const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Shared fetch wrapper that always includes session cookies (`credentials: 'include'`)
 * and throws a readable Error when the backend responds with 4xx/5xx.
 */
export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(isMutation ? { 'X-PetPulse-Request': '1' } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
