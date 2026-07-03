import { API_BASE_URL } from './constants'

export function authHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

export function bearerHeader(token: string) {
  return {
    Authorization: `Bearer ${token}`,
  }
}

/**
 * Thin wrapper around fetch that:
 * - prefixes API_BASE_URL
 * - parses JSON
 * - throws with the backend's message/error field on non-2xx responses
 *
 * Kept intentionally simple (no generics gymnastics) so each caller can
 * still type its own expected response shape via `as`.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, options)
  const data = (await response.json().catch(() => ({}))) as T & {
    message?: string
    error?: string
  }

  if (!response.ok) {
    throw new Error(data.message || data.error || 'Request failed')
  }

  return data
}