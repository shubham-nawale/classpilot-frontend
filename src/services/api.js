const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'classpilot.auth.token'
const USERNAME_KEY = 'classpilot.auth.username'

export const SESSION_EXPIRED_EVENT = 'classpilot:session-expired'

export class ApiRequestError extends Error {
  constructor(message, { status, errors = [], payload } = {}) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.errors = errors
    this.payload = payload
  }
}

export async function apiRequest(path, options = {}) {
  const { authenticated = true, ...requestOptions } = options
  const token = window.sessionStorage.getItem('classpilot.auth.token')
  const isFormData = typeof FormData !== 'undefined' && requestOptions.body instanceof FormData
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...requestOptions,
    headers: {
      Accept: 'application/json',
      ...(requestOptions.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(authenticated && token ? { Authorization: `Bearer ${token}` } : {}),
      ...requestOptions.headers,
    },
  })

  if (
    response.status === 401
    && authenticated
    && token
    && window.sessionStorage.getItem(TOKEN_KEY) === token
  ) {
    window.sessionStorage.removeItem(TOKEN_KEY)
    window.sessionStorage.removeItem(USERNAME_KEY)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new ApiRequestError(`The server returned an unreadable response (${response.status}).`, {
      status: response.status,
    })
  }

  if (!response.ok || payload.success === false) {
    throw new ApiRequestError(payload.message || `The request failed (${response.status}).`, {
      status: response.status,
      errors: Array.isArray(payload.errors) ? payload.errors : [],
      payload,
    })
  }

  return payload
}
