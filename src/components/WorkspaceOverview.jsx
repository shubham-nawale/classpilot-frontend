import { useEffect, useMemo, useState } from 'react'
import {
  listClassSections,
  listInstitutionClasses,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
} from '../services/roleRequestService'
import { listInstitutionStudentRoster } from '../services/studentService'
import { getPlatformAnalytics } from '../services/analyticsService'

const reviewerRoles = ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN', 'ROLE_TEACHER']
const staffRoles = ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN']
const refreshIntervalMs = 30_000

function isOpenRequest(request) {
  return request.status === 'PENDING' || request.status === 'NEEDS_INFORMATION'
}

export default function WorkspaceOverview({ authContext, onNavigate }) {
  const roles = authContext.roles || []
  const isPlatformAdmin = roles.includes('ROLE_SUPER_ADMIN')
  const isInstitutionAdmin = roles.includes('ROLE_INSTITUTION_ADMIN')
  const canReview = roles.some((role) => reviewerRoles.includes(role))
  const canManageClasses = roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN'].includes(role),
  )
  const canViewStudents = roles.some((role) => staffRoles.includes(role))
  const canListOrganizationInstitutions = roles.some(
    (role) => ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN'].includes(role),
  )
  const organizations = authContext.organizations || []
  const activeOrganization = organizations.find(
    (organization) => organization.organizationId === authContext.activeOrganizationId,
  )
  const membershipInstitutions = useMemo(() => {
    const memberships = (activeOrganization?.institutions || [])
      .map((institution) => ({
        id: institution.institutionId || institution.id,
        name: institution.name,
        roles: institution.roles || [],
      }))
      .filter((institution) => institution.id)
    return isInstitutionAdmin && !canListOrganizationInstitutions
      ? memberships.filter((institution) => institution.roles.includes('ROLE_INSTITUTION_ADMIN'))
      : memberships
  }, [activeOrganization, canListOrganizationInstitutions, isInstitutionAdmin])
  const [institutions, setInstitutions] = useState(membershipInstitutions)
  const [selectedInstitutionId, setSelectedInstitutionId] = useState(
    membershipInstitutions[0]?.id || '',
  )
  const [ownRequests, setOwnRequests] = useState([])
  const [reviewRequests, setReviewRequests] = useState([])
  const [loadedAccessKey, setLoadedAccessKey] = useState('')
  const [accessError, setAccessError] = useState({ key: '', message: '' })
  const [refreshCycle, setRefreshCycle] = useState(0)
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null)
  const [platformAnalytics, setPlatformAnalytics] = useState(null)
  const [platformLoaded, setPlatformLoaded] = useState(false)
  const [platformError, setPlatformError] = useState('')
  const [institutionAnalytics, setInstitutionAnalytics] = useState({
    institutionId: '',
    classes: [],
    roster: [],
    divisionCount: 0,
  })
  const [institutionError, setInstitutionError] = useState({ institutionId: '', message: '' })
  const accessKey = `${authContext.activeOrganizationId || 'unscoped'}:${roles.join(',')}`

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRefreshCycle((cycle) => cycle + 1)
    }, refreshIntervalMs)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      listRoleRequests(),
      canReview ? listReviewInbox() : Promise.resolve([]),
      authContext.activeOrganizationId && canListOrganizationInstitutions
        ? listOrganizationInstitutions(authContext.activeOrganizationId)
        : Promise.resolve(membershipInstitutions),
    ]).then(([requests, pendingReviews, institutionList]) => {
      if (!active) return
      setOwnRequests(requests)
      setReviewRequests(pendingReviews)
      setInstitutions(institutionList.map((institution) => ({
        id: institution.id || institution.institutionId,
        name: institution.name,
        roles: institution.roles || [],
      })).filter((institution) => institution.id))
      setAccessError({ key: '', message: '' })
      setLastRefreshedAt(Date.now())
    }).catch((loadError) => {
      if (active) setAccessError({ key: accessKey, message: loadError.message })
    }).finally(() => {
      if (active) setLoadedAccessKey(accessKey)
    })
    return () => { active = false }
  }, [
    accessKey,
    authContext.activeOrganizationId,
    canListOrganizationInstitutions,
    canReview,
    membershipInstitutions,
    refreshCycle,
  ])

  useEffect(() => {
    if (!isPlatformAdmin) return undefined
    let active = true
    getPlatformAnalytics().then((analytics) => {
      if (!active) return
      setPlatformAnalytics(analytics)
      setPlatformError('')
      setLastRefreshedAt(Date.now())
    }).catch((loadError) => {
      if (active) setPlatformError(loadError.message)
    }).finally(() => {
      if (active) setPlatformLoaded(true)
    })
    return () => { active = false }
  }, [isPlatformAdmin, refreshCycle])

  const selectedInstitution = institutions.find(
    (institution) => institution.id === selectedInstitutionId,
  ) || institutions[0]
  const selectedInstitutionIdValue = canViewStudents && !isPlatformAdmin
    ? selectedInstitution?.id || ''
    : ''

  useEffect(() => {
    let active = true
    if (!selectedInstitutionIdValue) return undefined
    Promise.all([
      listInstitutionClasses(selectedInstitutionIdValue),
      listInstitutionStudentRoster(selectedInstitutionIdValue),
    ]).then(async ([classList, studentList]) => {
      const sections = await Promise.all(classList.map((schoolClass) => listClassSections(schoolClass.id)))
      if (!active) return
      setInstitutionAnalytics({
        institutionId: selectedInstitutionIdValue,
        classes: classList,
        roster: studentList,
        divisionCount: sections.reduce((count, sectionList) => count + sectionList.length, 0),
      })
      setInstitutionError({ institutionId: '', message: '' })
      setLastRefreshedAt(Date.now())
    }).catch((loadError) => {
      if (!active) return
      setInstitutionError({ institutionId: selectedInstitutionIdValue, message: loadError.message })
    })
    return () => { active = false }
  }, [refreshCycle, selectedInstitutionIdValue])

  const currentInstitutionAnalytics = institutionAnalytics.institutionId === selectedInstitutionIdValue
    ? institutionAnalytics
    : { classes: [], roster: [], divisionCount: 0 }
  const loading = loadedAccessKey !== accessKey
    || (isPlatformAdmin && !platformLoaded)
    || Boolean(selectedInstitutionIdValue && institutionAnalytics.institutionId !== selectedInstitutionIdValue)
  const error = (isPlatformAdmin && platformError)
    || (accessError.key === accessKey
    ? accessError.message
    : institutionError.institutionId === selectedInstitutionIdValue
      ? institutionError.message
      : '')

  const classEnrollment = useMemo(() => {
    const counts = new Map()
    for (const student of currentInstitutionAnalytics.roster) {
      for (const placement of student.classPlacements || []) {
        const name = placement.className || 'Unassigned class'
        counts.set(name, (counts.get(name) || 0) + 1)
      }
    }
    return [...counts.entries()].sort((first, second) => second[1] - first[1])
  }, [currentInstitutionAnalytics.roster])
  const maxEnrollment = Math.max(1, ...classEnrollment.map(([, count]) => count))
  const metrics = [
    {
      label: 'Organizations',
      value: isPlatformAdmin ? platformAnalytics?.organizations ?? null : organizations.length,
      detail: isPlatformAdmin ? 'Across the platform' : 'Available to your account',
    },
    {
      label: 'Institutions',
      value: isPlatformAdmin ? platformAnalytics?.institutions ?? null : institutions.length,
      detail: isPlatformAdmin ? 'Across the platform' : 'In your active organization',
    },
    ...(canViewStudents ? [
      {
        label: 'Classes',
        value: isPlatformAdmin ? platformAnalytics?.classes ?? null : currentInstitutionAnalytics.classes.length,
        detail: isPlatformAdmin ? 'Across the platform' : selectedInstitution?.name || 'Select an institution',
      },
      {
        label: 'Divisions',
        value: isPlatformAdmin ? platformAnalytics?.divisions ?? null : currentInstitutionAnalytics.divisionCount,
        detail: isPlatformAdmin ? 'Across the platform' : 'Across the selected institution',
      },
      {
        label: 'Students',
        value: isPlatformAdmin ? platformAnalytics?.students ?? null : currentInstitutionAnalytics.roster.length,
        detail: isPlatformAdmin ? 'Across the platform' : 'In your selected institution',
      },
    ] : []),
    { label: 'Your open requests', value: ownRequests.filter(isOpenRequest).length, detail: 'Waiting for a decision or reply' },
    ...(canReview ? [
      { label: 'Awaiting your review', value: reviewRequests.filter(isOpenRequest).length, detail: 'Requests in your review queue' },
    ] : []),
  ]

  return (
    <section className="workspace-overview" aria-labelledby="overview-heading">
      <header className="overview-heading">
        <div>
          <p className="eyebrow">YOUR ACCESS, AT A GLANCE</p>
          <h2 id="overview-heading">Workspace analytics</h2>
          <p>
            {isPlatformAdmin
              ? 'Current platform-wide counts from your administrator access.'
              : 'Current counts from the organizations, institutions, and requests available to your account.'}
          </p>
        </div>
        <div className="overview-live-controls">
          {institutions.length > 1 && (
            <label className="overview-institution-picker">
              Institution
              <select
                aria-label="Analytics institution"
                onChange={(event) => setSelectedInstitutionId(event.target.value)}
                value={selectedInstitution?.id || ''}
              >
                {institutions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
          )}
          <button
            className="overview-link-button"
            onClick={() => setRefreshCycle((cycle) => cycle + 1)}
            type="button"
          >
            Refresh now
          </button>
          <span className="overview-updated" aria-live="polite">
            Updates automatically every 30 seconds
            {lastRefreshedAt ? ` · Last updated ${new Date(lastRefreshedAt).toLocaleTimeString()}` : ''}
          </span>
        </div>
      </header>
      {error && <p className="overview-error" role="alert">{error}</p>}
      {loading && <p className="overview-loading" role="status">Loading your accessible analytics…</p>}
      <div className="overview-metrics">
        {metrics.map((metric) => (
          <article className="overview-metric" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{loading || metric.value === null ? '—' : metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </div>
      {!loading && canViewStudents && !isPlatformAdmin && (
        <article className="overview-chart">
          <div className="overview-chart-heading">
            <div>
              <h3>Students by class</h3>
              <p>{selectedInstitution?.name || 'Your institution'}</p>
            </div>
            <button className="overview-link-button" onClick={() => onNavigate('students')} type="button">
              View student list
            </button>
          </div>
          {classEnrollment.length === 0 ? (
            <p className="overview-empty">Student class placements will appear here when available.</p>
          ) : (
            <div className="overview-bars">
              {classEnrollment.map(([name, count]) => (
                <div className="overview-bar-row" key={name}>
                  <span>{name}</span>
                  <div className="overview-bar-track" aria-label={`${count} students in ${name}`}>
                    <i style={{ width: `${(count / maxEnrollment) * 100}%` }} />
                  </div>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          )}
        </article>
      )}
      <div className="overview-quick-actions">
        <button onClick={() => onNavigate('requests')} type="button">Open role requests</button>
        {canManageClasses && (
          <button onClick={() => onNavigate('classes')} type="button">Set up classes &amp; divisions</button>
        )}
        {canViewStudents && <button onClick={() => onNavigate('students')} type="button">Open student records</button>}
        {roles.includes('ROLE_TEACHER') && (
          <button onClick={() => onNavigate('learning')} type="button">Open my classes</button>
        )}
      </div>
    </section>
  )
}
