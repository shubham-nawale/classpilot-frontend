import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, SESSION_EXPIRED_EVENT } from './api'

describe('api request authentication headers', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: {} }),
    }))
  })

  it('omits a saved bearer token for public login requests', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', 'existing-session-token')

    await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      authenticated: false,
      body: JSON.stringify({ username: 'platform-admin', password: 'password' }),
    })

    const [, options] = fetch.mock.calls[0]
    expect(options.headers.Authorization).toBeUndefined()
    expect(options.headers['Content-Type']).toBe('application/json')
  })

  it('sends the saved bearer token for authenticated requests by default', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', 'current-session-token')

    await apiRequest('/api/v1/system/me')

    const [, options] = fetch.mock.calls[0]
    expect(options.headers.Authorization).toBe('Bearer current-session-token')
  })

  it('clears and signals an expired authenticated session on a 401 response', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', 'expired-session-token')
    window.sessionStorage.setItem('classpilot.auth.username', 'sam.student')
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired, { once: true })
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ success: false, message: 'Unauthorized' }),
    })

    await expect(apiRequest('/api/v1/system/me')).rejects.toMatchObject({ status: 401 })

    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
    expect(window.sessionStorage.getItem('classpilot.auth.username')).toBeNull()
    expect(onExpired).toHaveBeenCalledOnce()
  })

  it('does not expire an existing session for a public authentication request', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', 'current-session-token')
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ success: false, message: 'Invalid credentials' }),
    })

    await expect(apiRequest('/api/v1/auth/login', {
      method: 'POST',
      authenticated: false,
      body: JSON.stringify({ username: 'sam.student', password: 'bad-password' }),
    })).rejects.toMatchObject({ status: 401 })

    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe('current-session-token')
  })
})
