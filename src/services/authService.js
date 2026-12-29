import { apiRequest } from './api'
import { signOutFirebase } from './firebaseAuth'

const TOKEN_KEY = 'classpilot.auth.token'
const USERNAME_KEY = 'classpilot.auth.username'

function decodeTokenClaims(token) {
  const segment = token.split('.')[1]
  if (!segment) {
    throw new Error('The saved authentication token is malformed.')
  }
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const bytes = Uint8Array.from(window.atob(padded), (character) => character.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function getAuthContext() {
  const token = window.sessionStorage.getItem(TOKEN_KEY)
  if (!token) return null

  const claims = decodeTokenClaims(token)
  const username = claims.sub || window.sessionStorage.getItem(USERNAME_KEY)
  if (typeof username !== 'string' || username.length === 0) {
    throw new Error('The saved authentication token does not identify a user.')
  }

  return {
    username,
    displayName: typeof claims.displayName === 'string' ? claims.displayName : username,
    userId: typeof claims.userId === 'string' ? claims.userId : null,
    roles: Array.isArray(claims.roles) ? claims.roles.filter((role) => typeof role === 'string') : [],
    organizations: Array.isArray(claims.organizations) ? claims.organizations : [],
    activeOrganizationId: typeof claims.activeOrganizationId === 'string'
      ? claims.activeOrganizationId
      : typeof claims.orgId === 'string'
        ? claims.orgId
        : null,
    mustChangePassword: claims.mustChangePassword === true,
  }
}

function storeTokenResponse(response, fallbackUsername) {
  const token = response.data?.token
  const username = response.data?.username || fallbackUsername
  if (typeof token !== 'string' || token.length === 0 || typeof username !== 'string' || username.length === 0) {
    throw new Error('The server did not return a valid authentication response.')
  }

  window.sessionStorage.setItem(TOKEN_KEY, token)
  window.sessionStorage.setItem(USERNAME_KEY, username)
}

export async function registerUser({ username, email, displayName, password }) {
  return apiRequest('/api/v1/auth/register', {
    method: 'POST',
    authenticated: false,
    body: JSON.stringify({ username, email, displayName, password }),
  })
}

export async function signIn(username, password) {
  const response = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    authenticated: false,
    body: JSON.stringify({ username, password }),
  })
  storeTokenResponse(response, username)
  return response
}

export async function changeTemporaryPassword(newPassword) {
  const response = await apiRequest('/api/v1/auth/password', {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  })
  storeTokenResponse(response)
  return getAuthContext()
}

export async function signInWithFirebaseToken(idToken) {
  const response = await apiRequest('/api/v1/auth/firebase', {
    method: 'POST',
    authenticated: false,
    body: JSON.stringify({ idToken }),
  })
  storeTokenResponse(response)
  getAuthContext()
  return response
}

export async function selectOrganizationContext(organizationId) {
  const response = await apiRequest('/api/v1/auth/organization-context', {
    method: 'POST',
    body: JSON.stringify({ organizationId }),
  })
  storeTokenResponse(response)
  return getAuthContext()
}

export function signOut() {
  window.sessionStorage.removeItem(TOKEN_KEY)
  window.sessionStorage.removeItem(USERNAME_KEY)
  return signOutFirebase()
}
