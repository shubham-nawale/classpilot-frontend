import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import {
  confirmPhoneVerificationCode,
  requestPhoneVerificationCode,
  signInWithGoogle,
} from './services/firebaseAuth'
import { SESSION_EXPIRED_EVENT } from './services/api'
import { listReviewInbox, listRoleRequests } from './services/roleRequestService'

vi.mock('./services/firebaseAuth', () => ({
  clearPhoneRecaptcha: vi.fn(),
  confirmPhoneVerificationCode: vi.fn(),
  isFirebaseConfigured: true,
  requestPhoneVerificationCode: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutFirebase: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('./services/roleRequestService', () => ({
  addRoleRequestMessage: vi.fn().mockResolvedValue(undefined),
  assignTeacher: vi.fn().mockResolvedValue(undefined),
  createClass: vi.fn().mockResolvedValue(undefined),
  createClassSection: vi.fn().mockResolvedValue(undefined),
  listActiveOrganizations: vi.fn().mockResolvedValue([]),
  listClassSections: vi.fn().mockResolvedValue([]),
  listInstitutionClasses: vi.fn().mockResolvedValue([]),
  listOrganizationAdminRequests: vi.fn().mockResolvedValue([]),
  listOrganizationInstitutions: vi.fn().mockResolvedValue([]),
  listReviewInbox: vi.fn().mockResolvedValue([]),
  listRoleRequests: vi.fn().mockResolvedValue([]),
  reviewRoleRequest: vi.fn().mockResolvedValue(undefined),
  submitRoleRequest: vi.fn().mockResolvedValue(undefined),
  updateRoleRequest: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('./components/InstitutionManager', () => ({
  default: ({ authContext }) => (
    <div data-testid="institution-manager">
      {authContext.activeOrganizationId}
    </div>
  ),
}))

vi.mock('./components/OrganizationCreator', () => ({
  default: () => null,
}))

vi.mock('./components/RoleAssignmentManager', () => ({
  default: () => null,
}))

vi.mock('./components/StudentRecordsManager', () => ({
  default: () => null,
}))

vi.mock('./components/WorkspaceOverview', () => ({
  default: () => <div data-testid="workspace-overview">Workspace analytics</div>,
}))

vi.mock('./components/LearningWorkspace', () => ({
  default: () => <div data-testid="learning-workspace">Class learning</div>,
}))

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  }
}

function testJwt(username, {
  roles = ['ROLE_USER'],
  organizations = [],
  activeOrganizationId = null,
  mustChangePassword = false,
} = {}) {
  const claims = JSON.stringify({
    sub: username,
    roles,
    organizations,
    activeOrganizationId,
    orgId: activeOrganizationId,
    mustChangePassword,
  })
  const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(claims)))
  return `header.${base64.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.signature`
}

function successfulRegistrationResponse() {
  return jsonResponse({
    success: true,
    message: 'User registered successfully',
    data: {
      id: 'user-id',
      username: 'alex.morgan',
      email: 'alex@school.edu',
      displayName: 'Alex Morgan',
      status: 'ACTIVE',
    },
  }, 201)
}

async function fillSignupForm(user, { password = 'good-password-123', confirmPassword = password } = {}) {
  await user.selectOptions(screen.getByLabelText('Role'), 'STUDENT')
  await user.type(screen.getByLabelText('Full name'), 'Alex Morgan')
  await user.type(screen.getByLabelText('Choose a username'), 'alex.morgan')
  await user.type(screen.getByLabelText('School email'), 'alex@school.edu')
  await user.type(screen.getByLabelText('Password'), password)
  await user.type(screen.getByLabelText('Confirm password'), confirmPassword)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.mocked(listReviewInbox).mockResolvedValue([])
  vi.mocked(listRoleRequests).mockResolvedValue([])
  window.sessionStorage.clear()
})

describe('registration entry points', () => {
  it('opens the same signup form from every visible signup CTA', async () => {
    const user = userEvent.setup()
    render(<App />)

    const getStartedButtons = screen.getAllByRole('button', { name: /^get started$/i })
    const signupCtas = [
      ...getStartedButtons,
      screen.getByRole('button', { name: /get started for free/i }),
      screen.getByRole('button', { name: /bring your school on board/i }),
    ]

    expect(signupCtas).toHaveLength(4)

    for (const cta of signupCtas) {
      if (cta.closest('nav')) {
        await user.click(screen.getByRole('button', { name: /open navigation menu/i }))
      }
      await user.click(cta)
      const dialog = screen.getByRole('dialog')
      expect(within(dialog).getByLabelText('Full name')).toBeTruthy()
      expect(within(dialog).getByLabelText('Choose a username')).toBeTruthy()
      expect(within(dialog).getByLabelText('School email')).toBeTruthy()
      expect(within(dialog).getByLabelText('Confirm password')).toBeTruthy()
      expect(within(dialog).getByLabelText('Role').options).toHaveLength(4)
      expect(Array.from(within(dialog).getByLabelText('Role').options).slice(1).map((option) => option.textContent))
        .toEqual(['Student', 'Teacher', 'Guardian'])
      await user.click(within(dialog).getByRole('button', { name: 'Close dialog' }))
    }
  })

  describe('temporary password reset', () => {
    it('requires a new password before showing the workspace', async () => {
      const user = userEvent.setup()
      window.sessionStorage.setItem(
        'classpilot.auth.token',
        testJwt('imported.student', {
          roles: ['ROLE_USER', 'ROLE_STUDENT'],
          mustChangePassword: true,
        }),
      )
      window.sessionStorage.setItem('classpilot.auth.username', 'imported.student')
      const replacementToken = testJwt('imported.student', { roles: ['ROLE_USER', 'ROLE_STUDENT'] })
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
        success: true,
        message: 'Password changed',
        data: { token: replacementToken, username: 'imported.student' },
      }))
      vi.stubGlobal('fetch', fetchMock)
      render(<App />)

      expect(await screen.findByRole('dialog', { name: 'Set a new password' })).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Your ClassPilot account is ready' })).toBeNull()
      await user.type(screen.getByLabelText('New password'), 'new-private-password')
      await user.type(screen.getByLabelText('Confirm new password'), 'new-private-password')
      await user.click(screen.getByRole('button', { name: 'Update password' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      expect(fetchMock.mock.calls[0][0]).toContain('/api/v1/auth/password')
      expect(await screen.findByRole('button', { name: 'Overview' })).toBeTruthy()
      expect(screen.getByTestId('workspace-overview')).toBeTruthy()
      expect(screen.queryByRole('dialog', { name: 'Set a new password' })).toBeNull()
    })
  })

  it('opens registration from the login dialog account-creation link', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    await user.click(screen.getByRole('button', { name: /create an account/i }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Full name')).toBeTruthy()
    expect(within(dialog).getByLabelText('Choose a username')).toBeTruthy()
    expect(within(dialog).getByLabelText('School email')).toBeTruthy()
    expect(within(dialog).getByLabelText('Confirm password')).toBeTruthy()
  })

  it('sends registration fields to the backend and signs the new user in', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(successfulRegistrationResponse())
      .mockResolvedValueOnce(jsonResponse({
        success: true,
        data: { token: testJwt('alex.morgan'), username: 'alex.morgan', tokenType: 'Bearer' },
      }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await fillSignupForm(user, { password: 'good-password-123' })
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/auth/register')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      username: 'alex.morgan',
      email: 'alex@school.edu',
      displayName: 'Alex Morgan',
      password: 'good-password-123',
    })
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/login')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      username: 'alex.morgan',
      password: 'good-password-123',
    })
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe(testJwt('alex.morgan'))
    expect(window.sessionStorage.getItem('classpilot.auth.username')).toBe('alex.morgan')
    expect(screen.getAllByText(/Signed in as/)).toHaveLength(2)
  })

  it('does not call the API when password confirmation does not match', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await fillSignupForm(user, {
      password: 'good-password-123',
      confirmPassword: 'different-password',
    })
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    expect(within(dialog).getByText('Your passwords do not match.')).toBeTruthy()
    expect(within(dialog).getByLabelText('Confirm password').getAttribute('aria-invalid')).toBe('true')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks invalid fields locally and associates messages with the inputs', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'STUDENT')
    await user.type(within(dialog).getByLabelText('Full name'), ' ')
    await user.type(within(dialog).getByLabelText('Choose a username'), 'bad user!')
    await user.type(within(dialog).getByLabelText('School email'), 'not-an-email')
    await user.type(within(dialog).getByLabelText('Password'), 'short')
    await user.type(within(dialog).getByLabelText('Confirm password'), 'different')
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    expect(within(dialog).getByText('Enter your full name.')).toBeTruthy()
    expect(within(dialog).getByText('Use only letters, numbers, dots, underscores, and hyphens.')).toBeTruthy()
    expect(within(dialog).getByText('Enter a valid email address (maximum 254 characters).')).toBeTruthy()
    expect(within(dialog).getByText('Your password must be between 8 and 72 characters.')).toBeTruthy()
    expect(within(dialog).getByText('Your passwords do not match.')).toBeTruthy()
    expect(within(dialog).getByLabelText('School email').getAttribute('aria-describedby')).toBe('email-error')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows backend duplicate-account errors and does not attempt login', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: false,
      message: 'Username is already taken',
      errors: ['Username is already taken'],
    }, 409))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await fillSignupForm(user)
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(within(dialog).getByRole('status').textContent).toContain('Username is already taken')
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
  })

  it('shows field-level validation messages returned by Spring Boot', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: false,
      message: 'Request validation failed',
      errors: [
        'username: size must be between 3 and 80',
        'email: must be a well-formed email address',
      ],
    }, 400))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await fillSignupForm(user)
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(within(dialog).getByText('size must be between 3 and 80')).toBeTruthy()
      expect(within(dialog).getByText('must be a well-formed email address')).toBeTruthy()
    })
    expect(within(dialog).getByLabelText('Choose a username').getAttribute('aria-invalid')).toBe('true')
    expect(within(dialog).getByLabelText('School email').getAttribute('aria-invalid')).toBe('true')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps the created account and reports when automatic login fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(successfulRegistrationResponse())
      .mockResolvedValueOnce(jsonResponse({
        success: false,
        message: 'Invalid username or password',
        errors: ['Invalid username or password'],
      }, 401))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /get started for free/i }))
    const dialog = screen.getByRole('dialog')
    await fillSignupForm(user)
    await user.click(within(dialog).getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(within(dialog).getByRole('status').textContent).toContain('Your account was created')
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
  })
})

describe('login entry point', () => {
  it('shows request badges and notifications for review activity', async () => {
    const organizations = [{
      organizationId: 'org-1',
      name: 'North Academy',
      roles: ['ROLE_INSTITUTION_ADMIN'],
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }],
    }]
    window.sessionStorage.setItem('classpilot.auth.token', testJwt('institution.admin', {
      roles: ['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'],
      organizations,
      activeOrganizationId: 'org-1',
    }))
    window.sessionStorage.setItem('classpilot.auth.username', 'institution.admin')
    vi.mocked(listReviewInbox).mockResolvedValue([{
      id: 'request-1',
      requesterName: 'Sam Student',
      requesterUsername: 'sam.student',
      requestedRole: 'STUDENT',
      status: 'PENDING',
    }])

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('button', { name: /Role requests.*1 unread/i })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Notifications, 1 unread/i }))
    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeTruthy()
    expect(screen.getByText('New role request')).toBeTruthy()
  })

  it('routes teachers to assigned classes instead of the institution-wide student manager', async () => {
    const organizations = [{
      organizationId: 'org-1',
      name: 'North Academy',
      roles: ['ROLE_TEACHER'],
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_TEACHER'],
      }],
    }]
    window.sessionStorage.setItem('classpilot.auth.token', testJwt('teacher.one', {
      roles: ['ROLE_USER', 'ROLE_TEACHER'],
      organizations,
      activeOrganizationId: 'org-1',
    }))
    window.sessionStorage.setItem('classpilot.auth.username', 'teacher.one')

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByTestId('workspace-overview')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'My classes' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Students' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'My classes' }))
    expect(screen.getByTestId('learning-workspace')).toBeTruthy()
  })

  it('opens the app sign-in dialog when an authenticated session expires', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', testJwt('alex.morgan'))
    window.sessionStorage.setItem('classpilot.auth.username', 'alex.morgan')

    render(<App />)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Username')).toBeTruthy()
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
  })

  it('renders the workspace modules from the active bearer-token roles', async () => {
    const token = testJwt('alex.morgan', {
      roles: [
        'ROLE_SUPER_ADMIN',
        'ROLE_ADMIN',
        'ROLE_TEACHER',
        'ROLE_STUDENT',
        'ROLE_PARENT',
      ],
      organizations: [],
    })
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token, username: 'alex.morgan' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByLabelText('Role')).toBeNull()
    await user.type(within(dialog).getByLabelText('Username'), 'alex.morgan')
    await user.type(within(dialog).getByLabelText('Password'), 'good-password-123')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    expect(await screen.findByTestId('workspace-overview')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Role requests' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Students' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'My learning' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'People & roles' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Institutions' })).toBeTruthy()
    expect(screen.getAllByText(/Role: Platform Admin/)).not.toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'My learning' }))
    expect(screen.getByTestId('learning-workspace')).toBeTruthy()
  })

  it('shows the institution admin role and its scoped workspace after login', async () => {
    const organizations = [{
      organizationId: 'org-1',
      name: 'North Academy',
      roles: ['ROLE_INSTITUTION_ADMIN'],
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }],
    }]
    const token = testJwt('sam.admin', {
      roles: ['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'],
      organizations,
      activeOrganizationId: 'org-1',
    })
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: true, data: [] }))
    fetchMock.mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token, username: 'sam.admin' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'sam.admin')
    await user.type(within(dialog).getByLabelText('Password'), 'good-password-123')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    expect(await screen.findByTestId('workspace-overview')).toBeTruthy()
    expect(screen.getAllByText(/Role: Institution Admin/)).not.toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Class learning' }))
    expect(screen.getByTestId('learning-workspace')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Classes & divisions' }))
    expect(screen.getByRole('tab', { name: /Classes/ })).toBeTruthy()
  })

  it('gives an organization admin institution management for their active organization', async () => {
    const organizations = [{
      organizationId: 'org-1',
      name: 'North Academy',
      roles: ['ROLE_ADMIN'],
      institutions: [],
    }]
    const token = testJwt('org.admin', {
      roles: ['ROLE_USER', 'ROLE_ADMIN'],
      organizations,
      activeOrganizationId: 'org-1',
    })
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: true, data: [] }))
    fetchMock.mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token, username: 'org.admin' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'org.admin')
    await user.type(within(dialog).getByLabelText('Password'), 'good-password-123')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    expect(await screen.findByRole('button', { name: 'Institutions' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'People & roles' })).toBeTruthy()
    expect(screen.queryByTestId('institution-manager')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Institutions' }))
    expect(screen.getByTestId('institution-manager').textContent).toBe('org-1')
  })

  it('switches organization using a new backend-issued scoped token', async () => {
    const organizations = [
      { organizationId: 'org-1', name: 'North Academy', roles: ['ROLE_TEACHER'], institutions: [] },
      { organizationId: 'org-2', name: 'South Academy', roles: ['ROLE_STUDENT'], institutions: [] },
    ]
    const initialToken = testJwt('alex.morgan', { organizations })
    const scopedToken = testJwt('alex.morgan', {
      roles: ['ROLE_USER', 'ROLE_STUDENT'],
      organizations,
      activeOrganizationId: 'org-2',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        success: true,
        data: { token: initialToken, username: 'alex.morgan' },
      }))
      .mockResolvedValueOnce(jsonResponse({
        success: true,
        data: { token: scopedToken, username: 'alex.morgan', organizationId: 'org-2' },
      }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'alex.morgan')
    await user.type(within(dialog).getByLabelText('Password'), 'good-password-123')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    expect(await screen.findByText('Choose your organization')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /South Academy/ }))

    expect(await screen.findByTestId('workspace-overview')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Role requests' })).toBeTruthy()
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe(scopedToken)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/organization-context')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ organizationId: 'org-2' })
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${initialToken}`)
  })

  it('exchanges a Google Firebase ID token for a ClassPilot session', async () => {
    const firebaseUser = { getIdToken: vi.fn().mockResolvedValue('google-id-token') }
    vi.mocked(signInWithGoogle).mockResolvedValue(firebaseUser)
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token: testJwt('firebase-google-user'), username: 'firebase-google-user' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    await user.click(screen.getByRole('button', { name: /continue with google/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/firebase', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ idToken: 'google-id-token' }),
    }))
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe(testJwt('firebase-google-user'))
    expect(window.sessionStorage.getItem('classpilot.auth.username')).toBe('firebase-google-user')
  })

  it('sends and verifies a phone OTP before exchanging the Firebase ID token', async () => {
    const confirmation = { id: 'phone-confirmation' }
    vi.mocked(requestPhoneVerificationCode).mockResolvedValue(confirmation)
    const firebaseUser = { getIdToken: vi.fn().mockResolvedValue('phone-id-token') }
    vi.mocked(confirmPhoneVerificationCode).mockResolvedValue(firebaseUser)
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token: testJwt('firebase-phone-user'), username: 'firebase-phone-user' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    await user.click(screen.getByRole('button', { name: /continue with phone/i }))
    await user.type(screen.getByLabelText('Phone number'), '+14155552671')
    await user.click(screen.getByRole('button', { name: /send verification code/i }))
    expect(requestPhoneVerificationCode).toHaveBeenCalledWith(
      '+14155552671',
      'firebase-phone-recaptcha',
    )

    await user.type(screen.getByLabelText('Verification code'), '123456')
    await user.click(screen.getByRole('button', { name: /verify and sign in/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(confirmPhoneVerificationCode).toHaveBeenCalledWith(confirmation, '123456')
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/firebase', expect.objectContaining({
      body: JSON.stringify({ idToken: 'phone-id-token' }),
    }))
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe(testJwt('firebase-phone-user'))
  })

  it('authenticates through the Spring Boot login endpoint and stores its token', async () => {
    const token = testJwt('alex.morgan')
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: true,
      data: { token, username: 'alex.morgan', tokenType: 'Bearer' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'alex.morgan')
    await user.type(within(dialog).getByLabelText('Password'), 'good-password-123')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/login', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ username: 'alex.morgan', password: 'good-password-123' }),
    }))
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBe(token)
    expect(window.sessionStorage.getItem('classpilot.auth.username')).toBe('alex.morgan')
  })

  it('keeps role selection exclusive to registration', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByLabelText('Role')).toBeNull()
  })

  it('shows invalid login errors without creating an authenticated session', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: false,
      message: 'Invalid username or password',
      errors: ['Invalid username or password'],
    }, 401))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'alex.morgan')
    await user.type(within(dialog).getByLabelText('Password'), 'incorrect-password')
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    await waitFor(() => {
      expect(within(dialog).getByRole('status').textContent).toContain('Invalid username or password')
    })
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
  })

  it('blocks login passwords exceeding the backend UTF-8 byte limit', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /^log in$/i })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Username'), 'alex.morgan')
    await user.type(within(dialog).getByLabelText('Password'), 'é'.repeat(37))
    await user.click(within(dialog).getByRole('button', { name: /^sign in/i }))

    expect(within(dialog).getByRole('status').textContent).toContain('72 UTF-8 bytes')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
  })

  it('clears the authenticated session on logout', async () => {
    window.sessionStorage.setItem('classpilot.auth.token', testJwt('alex.morgan'))
    window.sessionStorage.setItem('classpilot.auth.username', 'alex.morgan')
    const user = userEvent.setup()
    render(<App />)

    const logoutButtons = screen.getAllByRole('button', { name: 'Log out' })
    await user.click(logoutButtons[0])

    expect(window.sessionStorage.getItem('classpilot.auth.token')).toBeNull()
    expect(window.sessionStorage.getItem('classpilot.auth.username')).toBeNull()
    expect(screen.getAllByRole('button', { name: /^log in$/i })).toHaveLength(2)
  })
})
