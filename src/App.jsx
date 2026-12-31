import { useEffect, useRef, useState } from 'react'
import {
  getAuthContext,
  changeTemporaryPassword,
  registerUser,
  selectOrganizationContext,
  signIn,
  signInWithFirebaseToken,
  signOut,
} from './services/authService'
import { ApiRequestError, SESSION_EXPIRED_EVENT } from './services/api'
import {
  clearPhoneRecaptcha,
  confirmPhoneVerificationCode,
  isFirebaseConfigured,
  requestPhoneVerificationCode,
  signInWithGoogle,
} from './services/firebaseAuth'
import { validateRegistration } from './services/registrationValidation'
import RoleRequestCenter from './components/RoleRequestCenter'
import RoleAssignmentManager from './components/RoleAssignmentManager'
import InstitutionManager from './components/InstitutionManager'
import OrganizationCreator from './components/OrganizationCreator'
import StudentRecordsManager from './components/StudentRecordsManager'
import WorkspaceOverview from './components/WorkspaceOverview'
import LearningWorkspace from './components/LearningWorkspace'
import {
  listReviewInbox,
  listRoleRequests,
} from './services/roleRequestService'
import './App.css'

const currentYear = new Date().getFullYear()
const selectableAccountRoles = [
  { value: 'STUDENT', label: 'Student' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'PARENT', label: 'Guardian' },
]

const icons = {
  arrow: (
    <path d="M5 12h14m-6-6 6 6-6 6" />
  ),
  book: (
    <>
      <path d="M12 7v14" />
      <path d="M3 18V5a1 1 0 0 1 1-1h4a4 4 0 0 1 4 4 4 4 0 0 1 4-4h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-5a3 3 0 0 0-3 2 3 3 0 0 0-3-2H4a1 1 0 0 1-1-1Z" />
    </>
  ),
  check: (
    <path d="m5 12 4 4L19 6" />
  ),
  close: (
    <path d="m18 6-12 12M6 6l12 12" />
  ),
  menu: (
    <path d="M4 7h16M4 12h16M4 17h16" />
  ),
  spark: (
    <>
      <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
      <path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" />
    </>
  ),
}

function Icon({ name, size = 20, ...props }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {icons[name]}
    </svg>
  )
}

function Brand({ light = false }) {
  return (
    <a className={`brand${light ? ' brand-light' : ''}`} href="#top" aria-label="ClassPilot home">
      <span className="brand-mark">
        <img src="/main.png" alt="" />
      </span>
      <img className="brand-wordmark" src="/name.png" alt="ClassPilot" />
    </a>
  )
}

function FieldError({ errors, field }) {
  if (!errors[field]) return null
  return <span className="field-error" id={`${field}-error`}>{errors[field]}</span>
}

function PasswordChangePrompt({ onChanged, onSignOut }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password.length < 8 || password.length > 72 || new TextEncoder().encode(password).length > 72) {
      setError('Choose a password between 8 and 72 characters and no more than 72 UTF-8 bytes.')
      return
    }
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }
    setSaving(true)
    try {
      await changeTemporaryPassword(password)
      onChanged()
    } catch (changeError) {
      setError(changeError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="dialog-backdrop password-change-backdrop" role="presentation">
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="password-change-title">
        <p className="eyebrow">SECURE YOUR ACCOUNT</p>
        <h2 id="password-change-title">Set a new password</h2>
        <p className="dialog-subtitle">Your school provided a temporary password. Create a personal password to continue.</p>
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-field">
            <label htmlFor="new-password">New password</label>
            <input id="new-password" autoComplete="new-password" maxLength={72} minLength={8}
              onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          </div>
          <div className="auth-field">
            <label htmlFor="confirm-new-password">Confirm new password</label>
            <input id="confirm-new-password" autoComplete="new-password" maxLength={72} minLength={8}
              onChange={(event) => setConfirmation(event.target.value)} required type="password" value={confirmation} />
          </div>
          {error && <p className="form-notice notice-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" disabled={saving} type="submit">
            {saving ? 'Updating…' : 'Update password'}
          </button>
        </form>
        <button className="button button-quiet" onClick={onSignOut} type="button">Sign out</button>
      </section>
    </div>
  )
}

function AuthDialog({ mode, onClose, onModeChange, onAuthenticated }) {
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('info')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [phoneFlow, setPhoneFlow] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [phoneConfirmation, setPhoneConfirmation] = useState(null)

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.classList.add('dialog-open')
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.classList.remove('dialog-open')
      clearPhoneRecaptcha()
    }
  }, [onClose])

  const isSignup = mode === 'signup'

  async function completeFirebaseSignIn(firebaseUser) {
    const response = await signInWithFirebaseToken(await firebaseUser.getIdToken())
    onAuthenticated(response.data.username)
  }

  async function handleGoogleSignIn() {
    setNotice('')
    setIsSubmitting(true)
    try {
      await completeFirebaseSignIn(await signInWithGoogle())
    } catch (error) {
      setNoticeType('error')
      setNotice(error instanceof Error ? error.message : 'Google sign-in failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePhoneSubmit(event) {
    event.preventDefault()
    setNotice('')
    if (phoneConfirmation && !/^\d{6}$/.test(verificationCode.trim())) {
      setNoticeType('error')
      setNotice('Enter the 6-digit verification code sent to your phone.')
      return
    }
    setIsSubmitting(true)
    try {
      if (phoneConfirmation) {
        await completeFirebaseSignIn(
          await confirmPhoneVerificationCode(phoneConfirmation, verificationCode.trim()),
        )
      } else {
        const confirmation = await requestPhoneVerificationCode(
          phoneNumber.trim(),
          'firebase-phone-recaptcha',
        )
        setPhoneConfirmation(confirmation)
        setNoticeType('info')
        setNotice('A verification code has been sent to your phone.')
      }
    } catch (error) {
      setNoticeType('error')
      setNotice(error instanceof Error ? error.message : 'Phone verification failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setNotice('')
    setFieldErrors({})
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const username = formData.get('username')
    const password = formData.get('password')
    const selectedRole = formData.get('role')

    if (isSignup && !selectableAccountRoles.some((role) => role.value === selectedRole)) {
      setFieldErrors({ role: 'Choose Student, Teacher, or Guardian.' })
      setNoticeType('error')
      setNotice('Please choose your role to continue.')
      setIsSubmitting(false)
      return
    }

    if (isSignup) {
      const registration = {
        displayName: formData.get('displayName'),
        username,
        email: formData.get('email'),
        password,
        confirmPassword: formData.get('confirmPassword'),
      }
      const errors = validateRegistration(registration)
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors)
        setNoticeType('error')
        setNotice('Please fix the highlighted fields.')
        setIsSubmitting(false)
        return
      }
    } else if (!username?.trim() || !password) {
      setNoticeType('error')
      setNotice('Enter your username and password.')
      setIsSubmitting(false)
      return
    } else if (password.length > 72 || new TextEncoder().encode(password).length > 72) {
      setNoticeType('error')
      setNotice('Your password must not exceed 72 characters or 72 UTF-8 bytes.')
      setIsSubmitting(false)
      return
    }

    try {
      if (isSignup) {
        await registerUser({
          username,
          email: formData.get('email'),
          displayName: formData.get('displayName'),
          password,
        })

        try {
          await signIn(username, password)
          setNoticeType('success')
          setNotice('Your account is ready. You’re signed in!')
          onAuthenticated(username)
        } catch {
          setNoticeType('info')
          setNotice('Your account was created. Sign in with your new username and password to continue.')
        }
        return
      }

      await signIn(username, password)
      setNoticeType('success')
      setNotice('You’re signed in. Your session is ready for authenticated API requests.')
      onAuthenticated(username)
    } catch (error) {
      setNoticeType('error')
      if (isSignup && error instanceof ApiRequestError) {
        const backendErrors = mapRegistrationErrors(error)
        setFieldErrors(backendErrors)
      }
      setNotice(error instanceof Error ? error.message : 'Unable to sign in. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function mapRegistrationErrors(error) {
    const mapped = {}
    for (const detail of error.errors) {
      const match = detail.match(/^(username|email|displayName|password):\s*(.+)$/i)
      if (match) {
        const field = {
          username: 'username',
          email: 'email',
          displayname: 'displayName',
          password: 'password',
        }[match[1].toLowerCase()]
        mapped[field] = match[2]
      }
    }
    const message = error.message.toLowerCase()
    if (message.includes('username')) {
      mapped.username = error.message
    } else if (message.includes('email')) {
      mapped.email = error.message
    }
    return mapped
  }

  function clearFieldError(field) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function signupFieldProps(field) {
    return isSignup
      ? {
          'aria-invalid': Boolean(fieldErrors[field]),
          'aria-describedby': fieldErrors[field] ? `${field}-error` : undefined,
          onChange: () => clearFieldError(field),
        }
      : {}
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <button className="dialog-close icon-button" type="button" onClick={onClose} aria-label="Close dialog">
          <Icon name="close" />
        </button>
        <div className="dialog-brand"><Brand /></div>
        <p className="eyebrow">{isSignup ? 'YOUR CLASSROOM, ALL IN ONE PLACE' : 'WELCOME BACK'}</p>
        <h2 id="dialog-title">{isSignup ? 'Start your ClassPilot journey' : 'Good to have you back'}</h2>
        <p className="dialog-subtitle">
          {isSignup
            ? 'Set up your account and take the first step with your learning community.'
            : 'Sign in to pick up right where your learning community left off.'}
        </p>

        <div className="provider-actions">
          <button
            className="button provider-button"
            type="button"
            disabled={!isFirebaseConfigured || isSubmitting}
            onClick={handleGoogleSignIn}
          >
            <span className="google-mark" aria-hidden="true">G</span>
            Continue with Google
          </button>
          <button
            className="button provider-button"
            type="button"
            disabled={!isFirebaseConfigured || isSubmitting}
            onClick={() => {
              setPhoneFlow((current) => !current)
              setPhoneConfirmation(null)
              setVerificationCode('')
              setNotice('')
            }}
          >
            Continue with phone
          </button>
        </div>
        {!isFirebaseConfigured && (
          <p className="provider-config-hint">
            Google and phone sign-in will be available after Firebase is configured.
          </p>
        )}
        {phoneFlow && (
          <form className="auth-form phone-auth-form" noValidate onSubmit={handlePhoneSubmit}>
            {!phoneConfirmation ? (
              <div className="auth-field">
                <label htmlFor="phoneNumber">Phone number</label>
                <input
                  id="phoneNumber"
                  autoComplete="tel"
                  inputMode="tel"
                  onChange={(event) => setPhoneNumber(event.target.value)}
                  placeholder="+14155552671"
                  required
                  type="tel"
                  value={phoneNumber}
                />
                <span className="field-hint">Include your country code, for example +1.</span>
              </div>
            ) : (
              <div className="auth-field">
                <label htmlFor="verificationCode">Verification code</label>
                <input
                  id="verificationCode"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={8}
                  onChange={(event) => setVerificationCode(event.target.value)}
                  placeholder="Enter the code sent to your phone"
                  required
                  type="text"
                  value={verificationCode}
                />
              </div>
            )}
            <div id="firebase-phone-recaptcha" />
            <button className="button button-primary auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Verifying…'
                : phoneConfirmation
                  ? 'Verify and sign in'
                  : 'Send verification code'}
            </button>
          </form>
        )}
        <div className="auth-divider"><span>or use your username</span></div>

        <form className="auth-form" noValidate onSubmit={handleSubmit}>
          {isSignup && (
            <div className="auth-field">
              <label htmlFor="displayName">Full name</label>
              <input
                id="displayName"
                autoComplete="name"
                maxLength={150}
                minLength={2}
                name="displayName"
                placeholder="e.g. Alex Morgan"
                required
                {...signupFieldProps('displayName')}
              />
              <FieldError errors={fieldErrors} field="displayName" />
            </div>
          )}
          {isSignup && (
            <div className="auth-field">
              <label htmlFor="accountRole">Role</label>
              <select
                id="accountRole"
                name="role"
                required
                defaultValue=""
                aria-invalid={Boolean(fieldErrors.role)}
                aria-describedby={fieldErrors.role ? 'role-error' : undefined}
                onChange={() => clearFieldError('role')}
              >
                <option value="" disabled>Select your role</option>
                {selectableAccountRoles.map((role) => (
                  <option key={role.value} value={role.value}>{role.label}</option>
                ))}
              </select>
              <FieldError errors={fieldErrors} field="role" />
            </div>
          )}
          <div className="auth-field">
            <label htmlFor="username">{isSignup ? 'Choose a username' : 'Username'}</label>
            <input
              id="username"
              autoComplete="username"
              maxLength={isSignup ? 80 : 100}
              minLength={isSignup ? 3 : undefined}
              name="username"
              pattern={isSignup ? '^[A-Za-z0-9._-]+$' : undefined}
              placeholder={isSignup ? 'e.g. alex.morgan' : 'Enter your username'}
              required
              title={isSignup ? 'Use letters, numbers, dots, underscores, or hyphens.' : undefined}
              type="text"
              {...signupFieldProps('username')}
            />
            <FieldError errors={fieldErrors} field="username" />
          </div>
          {isSignup && (
            <div className="auth-field">
              <label htmlFor="email">School email</label>
              <input
                id="email"
                autoComplete="email"
                maxLength={254}
                name="email"
                placeholder="you@school.edu"
                required
                type="email"
                {...signupFieldProps('email')}
              />
              <FieldError errors={fieldErrors} field="email" />
            </div>
          )}
          <div className="auth-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={isSignup ? 8 : 1}
              maxLength={72}
              name="password"
              aria-label="Password"
              placeholder={isSignup ? '8–72 characters' : 'Enter your password'}
              required
              type="password"
              {...signupFieldProps('password')}
            />
            {isSignup && <span className="field-hint">Use 8–72 characters. Passwords are case-sensitive.</span>}
            <FieldError errors={fieldErrors} field="password" />
          </div>
          {isSignup && (
            <div className="auth-field">
              <label htmlFor="confirmPassword">Confirm password</label>
              <input
                id="confirmPassword"
                autoComplete="new-password"
                maxLength={72}
                minLength={8}
                name="confirmPassword"
                placeholder="Enter your password again"
                required
                type="password"
                {...signupFieldProps('confirmPassword')}
              />
              <FieldError errors={fieldErrors} field="confirmPassword" />
            </div>
          )}
          {notice && <p className={`form-notice notice-${noticeType}`} role="status">{notice}</p>}
          <button className="button button-primary auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Connecting…' : isSignup ? 'Create account' : 'Sign in'}
            {!isSubmitting && <Icon name="arrow" size={18} />}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'Already part of ClassPilot?' : 'New to ClassPilot?'}{' '}
          <button
            type="button"
            onClick={() => {
              setNotice('')
              setFieldErrors({})
              onModeChange(isSignup ? 'login' : 'signup')
            }}
          >
            {isSignup ? 'Sign in' : 'Create an account'}
          </button>
        </p>
        <p className="dialog-footnote">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
      </section>
    </div>
  )
}

function userRoleLabels(roles) {
  if (roles.includes('ROLE_SUPER_ADMIN')) return ['Platform Admin']
  const labels = {
    ROLE_ADMIN: 'Organization Admin',
    ROLE_INSTITUTION_ADMIN: 'Institution Admin',
    ROLE_TEACHER: 'Teacher',
    ROLE_STUDENT: 'Student',
    ROLE_PARENT: 'Parent',
    ROLE_ACCOUNTANT: 'Accountant',
  }
  const recognizedRoles = roles.map((role) => labels[role]).filter(Boolean)
  return recognizedRoles.length > 0 ? [...new Set(recognizedRoles)] : ['ClassPilot member']
}

function RoleBasedDashboard({ authContext, onOrganizationChange, isSwitchingOrganization, notice }) {
  const [createdOrganizationId, setCreatedOrganizationId] = useState('')
  const [activePage, setActivePage] = useState('overview')
  const [reviewCount, setReviewCount] = useState(0)
  const [unreadRequestCount, setUnreadRequestCount] = useState(0)
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const activityInitialized = useRef(false)
  const previousInboxIds = useRef(new Set())
  const previousOwnStatuses = useRef(new Map())
  const isSuperAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const canManageOrganization = authContext.roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN'].includes(role),
  )
  const canManageRoles = authContext.roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN'].includes(role),
  )
  const canManageStudents = authContext.roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN'].includes(role),
  )
  const canViewLearning = authContext.roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN', 'ROLE_TEACHER', 'ROLE_STUDENT'].includes(role),
  )
  const roleLabels = userRoleLabels(authContext.roles)
  const isOrganizationSelectionRequired = !authContext.activeOrganizationId
    && authContext.organizations.length > 0
    && !authContext.roles.includes('ROLE_SUPER_ADMIN')
  const pages = [
    { id: 'overview', label: 'Overview', badge: 0 },
    {
      id: 'requests',
      label: 'Role requests',
      badge: unreadRequestCount || reviewCount,
    },
    ...(canManageRoles ? [
      { id: 'classes', label: 'Classes & divisions' },
      { id: 'people', label: 'People & roles' },
    ] : []),
    ...(canViewLearning ? [{
      id: 'learning',
      label: authContext.roles.includes('ROLE_STUDENT')
        ? 'My learning'
        : authContext.roles.includes('ROLE_INSTITUTION_ADMIN')
          ? 'Class learning'
          : authContext.roles.includes('ROLE_TEACHER')
          ? 'My classes'
          : 'Class learning',
    }] : []),
    ...(canManageStudents ? [{ id: 'students', label: 'Students' }] : []),
    ...(canManageOrganization ? [{ id: 'institutions', label: 'Institutions' }] : []),
  ]
  const selectedPage = pages.find((page) => page.id === activePage) || pages[0]

  useEffect(() => {
    let active = true
    const canReview = authContext.roles.some((role) =>
      ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN', 'ROLE_TEACHER'].includes(role),
    )

    async function refreshActivity() {
      try {
        const [ownRequests, reviewRequests] = await Promise.all([
          listRoleRequests(),
          canReview ? listReviewInbox() : Promise.resolve([]),
        ])
        if (!active) return

        const nextInboxIds = new Set(reviewRequests.map((request) => request.id))
        const nextOwnStatuses = new Map(
          ownRequests.map((request) => [request.id, request.status]),
        )

        if (!activityInitialized.current) {
          previousInboxIds.current = nextInboxIds
          previousOwnStatuses.current = nextOwnStatuses
          activityInitialized.current = true
          if (reviewRequests.length > 0) {
            const initialItems = [{
              id: `inbox-current-${reviewRequests.map((request) => request.id).join('-')}`,
              title: reviewRequests.length === 1 ? 'New role request' : `${reviewRequests.length} new role requests`,
              text: 'There are requests waiting in your review inbox.',
              page: 'requests',
            }]
            setNotifications(initialItems)
            setNotificationUnreadCount(initialItems.length)
            setUnreadRequestCount(reviewRequests.length)
          }
        } else {
          const newInbox = reviewRequests.filter(
            (request) => !previousInboxIds.current.has(request.id),
          )
          const changedOwnRequests = ownRequests.filter((request) => {
            const previousStatus = previousOwnStatuses.current.get(request.id)
            return previousStatus && previousStatus !== request.status
          })
          const activityItems = []

          if (newInbox.length > 0) {
            activityItems.push({
              id: `inbox-${newInbox.map((request) => request.id).join('-')}-${Date.now()}`,
              title: newInbox.length === 1 ? 'New role request' : `${newInbox.length} new role requests`,
              text: newInbox.length === 1
                ? `${newInbox[0].requesterName || newInbox[0].requesterUsername} submitted a request.`
                : 'There are requests waiting in your review inbox.',
              page: 'requests',
            })
          }
          changedOwnRequests.forEach((request) => {
            const statusLabel = request.status.toLowerCase().replaceAll('_', ' ')
            activityItems.push({
              id: `mine-${request.id}-${request.status}-${request.updatedAt || Date.now()}`,
              title: `Request ${statusLabel}`,
              text: `${request.requestedRole?.replaceAll('_', ' ').toLowerCase() || 'Role'} request for ${request.organizationName || 'your organization'} was updated.`,
              page: 'requests',
            })
          })

          if (activityItems.length > 0) {
            setNotifications((current) => [...activityItems, ...current].slice(0, 12))
            setNotificationUnreadCount((count) => count + activityItems.length)
            setUnreadRequestCount((count) => count + activityItems.length)
          }
          previousInboxIds.current = nextInboxIds
          previousOwnStatuses.current = nextOwnStatuses
        }
        setReviewCount(reviewRequests.length)
      } catch {
        // Activity polling is supplementary; the dashboard remains usable if it fails.
      }
    }

    refreshActivity()
    const intervalId = window.setInterval(refreshActivity, 30_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [authContext.activeOrganizationId, authContext.roles])

  async function openStudentDashboard(organizationId) {
    if (await onOrganizationChange(organizationId, true)) {
      setActivePage('learning')
    }
  }

  return (
    <section className="role-dashboard">
      <div className="workspace-sidebar">
        <Brand />
        <p className="workspace-label">YOUR WORKSPACE</p>
        <nav aria-label="Workspace navigation">
          {pages.map((page) => (
            <button
              aria-current={selectedPage.id === page.id ? 'page' : undefined}
              className={selectedPage.id === page.id ? 'workspace-nav-active' : ''}
              key={page.id}
              onClick={() => {
                setActivePage(page.id)
                if (page.id === 'requests') setUnreadRequestCount(0)
              }}
              type="button"
            >
              <span>{page.label}</span>
              {page.badge > 0 && (
                <span className="workspace-nav-badge" aria-label={`${page.badge} unread`}>
                  {page.badge > 99 ? '99+' : page.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="workspace-account">
          <span className="workspace-avatar">{(authContext.displayName || authContext.username).slice(0, 1).toUpperCase()}</span>
          <span><strong>{authContext.displayName || authContext.username}</strong><small>{roleLabels.join(' · ')}</small></span>
        </div>
      </div>

      <div className="workspace-main" id="workspace-home">
        <div className="workspace-topbar">
          <span>ClassPilot <span aria-hidden="true">/</span> {selectedPage.label}</span>
          <div className="workspace-topbar-actions">
            <div className="notification-center">
              <button
                aria-expanded={notificationOpen}
                aria-label={`Notifications${notificationUnreadCount > 0 ? `, ${notificationUnreadCount} unread` : ''}`}
                className="notification-bell"
                onClick={() => {
                  setNotificationOpen((open) => !open)
                  setNotificationUnreadCount(0)
                }}
                type="button"
              >
                <span aria-hidden="true">🔔</span>
                {notificationUnreadCount > 0 && (
                  <span className="notification-bell-badge">
                    {notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}
                  </span>
                )}
              </button>
              {notificationOpen && (
                <div className="notification-popover" role="dialog" aria-label="Notifications">
                  <header>
                    <strong>Notifications</strong>
                    {notifications.length > 0 && (
                      <button
                        onClick={() => setNotifications([])}
                        type="button"
                      >
                        Clear
                      </button>
                    )}
                  </header>
                  {notifications.length > 0 ? (
                    <div className="notification-list">
                      {notifications.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => {
                            setActivePage(item.page)
                            setNotificationOpen(false)
                            setUnreadRequestCount(0)
                          }}
                          type="button"
                        >
                          <strong>{item.title}</strong>
                          <span>{item.text}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="notification-empty">You’re all caught up.</p>
                  )}
                </div>
              )}
            </div>
            {authContext.organizations.length > 0 && (
              <label className="organization-picker">
                <span>Organization</span>
                <select
                  aria-label="Select organization"
                  disabled={isSwitchingOrganization}
                  onChange={(event) => onOrganizationChange(event.target.value)}
                  value={authContext.activeOrganizationId || ''}
                >
                  {!authContext.activeOrganizationId && <option value="">Choose an organization</option>}
                  {authContext.organizations.map((organization) => (
                    <option key={organization.organizationId} value={organization.organizationId}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        <div className="workspace-content">
          {notice && <p className="form-notice notice-error" role="status">{notice}</p>}

          {selectedPage.id === 'overview' && (
            <>
              {isOrganizationSelectionRequired && (
                <>
                  <div className="organization-selection-heading">
                    <p className="eyebrow">CHOOSE YOUR WORKSPACE</p>
                    <h1>Choose your organization</h1>
                    <p>Select the organization you want to work in. Your permissions will update with that workspace.</p>
                  </div>
                  <div className="organization-choice-grid">
                    {authContext.organizations.map((organization) => (
                      <button
                        className="organization-choice"
                        key={organization.organizationId}
                        onClick={() => onOrganizationChange(organization.organizationId)}
                        type="button"
                      >
                        <strong>{organization.name}</strong>
                        <span>{organization.roles.map((role) => role.replace(/^ROLE_/, '').replaceAll('_', ' ')).join(' · ')}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <WorkspaceOverview authContext={authContext} onNavigate={setActivePage} />
            </>
          )}
          {selectedPage.id === 'requests' && (
            <RoleRequestCenter
              authContext={authContext}
              onOpenStudentDashboard={openStudentDashboard}
            />
          )}
          {selectedPage.id === 'classes' && canManageRoles && (
            <RoleRequestCenter authContext={authContext} initialTab="classes" />
          )}
          {selectedPage.id === 'learning' && canViewLearning && <LearningWorkspace authContext={authContext} />}
          {selectedPage.id === 'students' && (
            <StudentRecordsManager
              key={authContext.activeOrganizationId || 'unscoped'}
              authContext={authContext}
              isSwitchingOrganization={isSwitchingOrganization}
              onOrganizationChange={onOrganizationChange}
            />
          )}
          {selectedPage.id === 'people' && canManageRoles && <RoleAssignmentManager authContext={authContext} />}
          {selectedPage.id === 'institutions' && canManageOrganization && (
            <>
              {isSuperAdmin && (
                <OrganizationCreator onCreated={(organization) => setCreatedOrganizationId(organization.id)} />
              )}
              <InstitutionManager
                key={`${authContext.activeOrganizationId || 'platform'}-${createdOrganizationId}`}
                authContext={authContext}
                initialOrganizationId={createdOrganizationId}
              />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function App() {
  const [authMode, setAuthMode] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authContext, setAuthContext] = useState(() => {
    try {
      return getAuthContext()
    } catch (error) {
      console.error('Unable to restore the saved ClassPilot session.', error)
      signOut().catch((signOutError) => console.error('Unable to clear the invalid ClassPilot session.', signOutError))
      return null
    }
  })
  const [isSwitchingOrganization, setIsSwitchingOrganization] = useState(false)
  const [organizationSwitchError, setOrganizationSwitchError] = useState('')
  const authenticatedUsername = authContext?.username || null

  useEffect(() => {
    function handleSessionExpired() {
      setAuthContext(null)
      setAuthMode('login')
      signOut().catch((error) => {
        console.error('Firebase sign-out failed after the ClassPilot session expired.', error)
      })
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [])

  function openAuth(mode) {
    setMenuOpen(false)
    setAuthMode(mode)
  }

  function closeAuth() {
    setAuthMode(null)
  }

  function handleAuthenticated() {
    setAuthContext(getAuthContext())
    setAuthMode(null)
    setMenuOpen(false)
  }

  async function handleOrganizationChange(organizationId, forceRefresh = false) {
    if (!organizationId || (!forceRefresh && organizationId === authContext?.activeOrganizationId)) return true
    setIsSwitchingOrganization(true)
    setOrganizationSwitchError('')
    try {
      setAuthContext(await selectOrganizationContext(organizationId))
      return true
    } catch (error) {
      setOrganizationSwitchError(error instanceof Error ? error.message : 'Unable to switch organization.')
      return false
    } finally {
      setIsSwitchingOrganization(false)
    }
  }

  function handleSignOut() {
    setAuthContext(null)
    signOut().catch((error) => {
      console.error('Firebase sign-out failed after clearing the ClassPilot session.', error)
    })
  }

  return (
    <div className={`site-shell${authContext ? ' site-shell-authenticated' : ''}`} id="top">
      <header className={`site-header${authContext ? ' site-header-authenticated' : ''}`}>
        <div className="header-inner">
          <Brand />
          <button
            className="menu-toggle icon-button"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
          </button>
          <nav className={`main-nav${menuOpen ? ' nav-open' : ''}`} aria-label="Main navigation">
            <a href="#why-classpilot" onClick={() => setMenuOpen(false)}>Why ClassPilot</a>
            <a href="#for-schools" onClick={() => setMenuOpen(false)}>For schools</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
            <div className="mobile-nav-actions">
              {authenticatedUsername ? (
                <>
                  <span className="account-status">
                    Signed in as <strong>{authenticatedUsername}</strong>
                    <span> · Role: {userRoleLabels(authContext.roles).join(' · ')}</span>
                  </span>
                  <button className="button button-quiet" type="button" onClick={handleSignOut}>Log out</button>
                </>
              ) : (
                <>
                  <button className="button button-quiet" type="button" onClick={() => openAuth('login')}>Log in</button>
                  <button className="button button-primary" type="button" onClick={() => openAuth('signup')}>Get started</button>
                </>
              )}
            </div>
          </nav>
          <div className="header-actions">
            {authenticatedUsername ? (
              <>
                <span className="account-status">
                  Signed in as <strong>{authenticatedUsername}</strong>
                  <span> · Role: {userRoleLabels(authContext.roles).join(' · ')}</span>
                </span>
                <button className="button button-quiet" type="button" onClick={handleSignOut}>Log out</button>
              </>
            ) : (
              <>
                <button className="button button-quiet" type="button" onClick={() => openAuth('login')}>Log in</button>
                <button className="button button-primary header-cta" type="button" onClick={() => openAuth('signup')}>
                  Get started <Icon name="arrow" size={17} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className={authContext ? 'authenticated-main' : ''}>
        {authContext && !authContext.mustChangePassword && (
          <RoleBasedDashboard
            authContext={authContext}
            isSwitchingOrganization={isSwitchingOrganization}
            notice={organizationSwitchError}
            onOrganizationChange={handleOrganizationChange}
          />
        )}
        <section className="hero-section">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-kicker"><span className="kicker-icon"><Icon name="spark" size={15} /></span> A brighter way to learn together</div>
              <h1>Make room for<br />the <span>next big idea.</span></h1>
              <p className="hero-description">
                The little things add up to big possibilities. Bring your school community, learning, and everyday moments together in one happy place.
              </p>
              <div className="hero-actions">
                <button className="button button-primary hero-cta" type="button" onClick={() => openAuth('signup')}>
                  Get started for free <Icon name="arrow" size={18} />
                </button>
                <a className="text-link" href="#how-it-works">See how it works <span aria-hidden="true">↓</span></a>
              </div>
              <div className="hero-reassurance">
                <span className="reassurance-check"><Icon name="check" size={14} /></span>
                <span>Made for educators, students &amp; families</span>
              </div>
            </div>

            <div className="hero-art" aria-label="A preview of the ClassPilot learning dashboard" role="img">
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="floating-note note-top">
                <span className="note-icon note-sun">✦</span>
                <span><strong>Small steps.</strong><br />Big progress.</span>
              </div>
              <div className="floating-note note-bottom">
                <span className="avatar-stack" aria-hidden="true"><i>A</i><i>M</i><i>J</i></span>
                <span><strong>All in this together</strong><br />Your school community</span>
              </div>
              <div className="dashboard-card">
                <div className="dashboard-topbar">
                  <div className="window-dots"><i /><i /><i /></div>
                  <span className="dashboard-date">MONDAY, OCTOBER 14</span>
                  <span className="dashboard-avatar">S</span>
                </div>
                <div className="dashboard-content">
                  <div className="dashboard-greeting">
                    <span>GOOD MORNING, SAM</span>
                    <h2>Ready for a<br />great day?</h2>
                  </div>
                  <div className="sunrise-art" aria-hidden="true">
                    <span className="sun-core" />
                    <span className="sun-ray ray-one" />
                    <span className="sun-ray ray-two" />
                    <span className="sun-ray ray-three" />
                    <span className="sun-ray ray-four" />
                    <span className="sun-horizon" />
                    <span className="hill hill-back" />
                    <span className="hill hill-front" />
                  </div>
                  <div className="today-label"><span>YOUR DAY AT A GLANCE</span><span>3 things</span></div>
                  <div className="lesson-card lesson-blue">
                    <span className="lesson-icon"><Icon name="book" size={18} /></span>
                    <span className="lesson-copy"><strong>Creative writing</strong><small>Room 204 · 9:30 am</small></span>
                    <span className="lesson-arrow">↗</span>
                  </div>
                  <div className="lesson-card lesson-peach">
                    <span className="lesson-icon"><span className="tiny-sun">✳</span></span>
                    <span className="lesson-copy"><strong>Science fair check-in</strong><small>Innovation Lab · 11:00 am</small></span>
                    <span className="lesson-arrow">↗</span>
                  </div>
                  <div className="dashboard-progress">
                    <div className="progress-copy"><strong>A little progress goes a long way</strong><span>2 of 3 tasks done</span></div>
                    <div className="progress-track"><span /></div>
                  </div>
                </div>
              </div>
              <span className="art-star star-one" aria-hidden="true">✳</span>
              <span className="art-star star-two" aria-hidden="true">✦</span>
            </div>
          </div>
          <div className="hero-bottom">
            <p>One place for your whole school community</p>
            <div className="community-tags" aria-label="Made for">
              <span><i className="tag-dot dot-blue" /> Educators</span>
              <span><i className="tag-dot dot-orange" /> Students</span>
              <span><i className="tag-dot dot-green" /> Families</span>
              <span><i className="tag-dot dot-purple" /> School leaders</span>
            </div>
          </div>
        </section>

        <section className="intro-section" id="why-classpilot">
          <div className="section-heading">
            <p className="eyebrow">A LITTLE LESS BUSYWORK. A LOT MORE POSSIBILITY.</p>
            <h2>School days have a lot going on.<br /><span>We help it all click.</span></h2>
            <p>ClassPilot brings the moving parts of school life into focus, so your community can spend more time on what matters.</p>
          </div>
          <div className="feature-grid" id="how-it-works">
            <article className="feature-card feature-card-blue">
              <div className="feature-icon"><Icon name="book" size={22} /></div>
              <span className="feature-number">01 / LEARNING</span>
              <h3>Make learning feel connected.</h3>
              <p>Keep classes, activities, and the little wins along the way in one clear view.</p>
              <a href="#for-schools">Explore learning <Icon name="arrow" size={16} /></a>
            </article>
            <article className="feature-card feature-card-peach">
              <div className="feature-icon"><span>✳</span></div>
              <span className="feature-number">02 / COMMUNITY</span>
              <h3>Bring everyone into the picture.</h3>
              <p>Make it easier for educators, students, and families to stay on the same page.</p>
              <a href="#for-schools">Meet your community <Icon name="arrow" size={16} /></a>
            </article>
            <article className="feature-card feature-card-green" id="for-schools">
              <div className="feature-icon"><Icon name="spark" size={22} /></div>
              <span className="feature-number">03 / POSSIBILITY</span>
              <h3>Make space for what’s next.</h3>
              <p>Spend less energy juggling the details and more energy moving forward together.</p>
              <a href="#get-started">Find your next step <Icon name="arrow" size={16} /></a>
            </article>
          </div>
        </section>

        <section className="closing-cta" id="get-started">
          <div className="closing-spark" aria-hidden="true">✳</div>
          <p className="eyebrow">HERE’S TO WHAT YOU’LL DO TOGETHER</p>
          <h2>Great things happen<br />when we <span>learn together.</span></h2>
          <button className="button button-dark" type="button" onClick={() => openAuth('signup')}>
            Bring your school on board <Icon name="arrow" size={18} />
          </button>
          <p className="closing-note">A good place to start. A lot of room to grow.</p>
        </section>
      </main>

      <footer className="site-footer">
        <Brand />
        <p>Making school feel a little more connected.</p>
        <span>© {currentYear} ClassPilot</span>
      </footer>

      {authMode && (
        <AuthDialog
          key={authMode}
          mode={authMode}
          onClose={closeAuth}
          onAuthenticated={handleAuthenticated}
          onModeChange={setAuthMode}
        />
      )}
      {authContext?.mustChangePassword && (
        <PasswordChangePrompt
          onChanged={() => setAuthContext(getAuthContext())}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  )
}

export default App
