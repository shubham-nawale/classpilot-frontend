import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addRoleRequestMessage,
  assignTeacher,
  createClass,
  createClassSection,
  listActiveOrganizations,
  listClassSections,
  listInstitutionClasses,
  listOrganizationAdminRequests,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
  reviewRoleRequest,
  submitRoleRequest,
  updateRoleRequest,
} from '../services/roleRequestService'
import ClassHierarchyBrowser from './ClassHierarchyBrowser'
import SearchSuggestions from './SearchSuggestions'

const latestAllowedBirthDate = new Date().toISOString().slice(0, 10)

const requestableRoles = [
  { value: 'ORGANIZATION_ADMIN', label: 'Organization admin' },
  { value: 'INSTITUTION_ADMIN', label: 'Institution admin' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'PARENT', label: 'Parent / guardian' },
]

function formatRole(role) {
  return requestableRoles.find((item) => item.value === role)?.label || role.replaceAll('_', ' ')
}

function formatStatus(status) {
  return status.replaceAll('_', ' ').toLowerCase()
}

function formatRecipientRole(role) {
  const labels = {
    ADMIN: 'Organization admin',
    ORGANIZATION_ADMIN: 'Organization admin',
    ORGANIZATION_OWNER: 'Organization owner',
    CLASS_TEACHER: 'Class teacher',
    INSTITUTION_ADMIN: 'Institution admin',
  }
  return labels[role] || role.replaceAll('_', ' ')
}

function RequestCard({ request, reviewer, onEdit, onMessage, onReview, onOpenStudentDashboard }) {
  const [message, setMessage] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [error, setError] = useState('')

  async function sendMessage(event) {
    event.preventDefault()
    if (!message.trim()) return
    setIsSending(true)
    setError('')
    try {
      await onMessage(request.id, message.trim())
      setMessage('')
    } catch (sendError) {
      setError(sendError.message)
    } finally {
      setIsSending(false)
    }
  }

  async function review(decision) {
    if (!message.trim()) {
      setError('Add a note before sending a decision or asking for information.')
      return
    }
    setIsSending(true)
    setError('')
    try {
      await onReview(request, decision, message.trim())
      setMessage('')
    } catch (reviewError) {
      setError(reviewError.message)
    } finally {
      setIsSending(false)
    }
  }

  return (
    <article className="role-request-card">
      <header className="role-request-card-header">
        <div>
          <span className="role-request-type">{formatRole(request.requestedRole)}</span>
          <h3>{request.requesterName || request.requesterUsername}</h3>
          <span className="requester-id">
            @{request.requesterUsername} · User ID: {request.requesterUserId}
          </span>
          <dl className="role-request-context">
            <div>
              <dt>Organization</dt>
              <dd>{request.organizationName}<small>Organization ID: {request.organizationId}</small></dd>
            </div>
            {request.institutionName && (
              <div>
                <dt>Institution</dt>
                <dd>{request.institutionName}<small>Institution ID: {request.institutionId}</small></dd>
              </div>
            )}
            {request.className && (
              <div>
                <dt>Class</dt>
                <dd>{request.className}<small>Class ID: {request.classId}</small></dd>
              </div>
            )}
            {request.sectionName && (
              <div>
                <dt>Division</dt>
                <dd>{request.sectionName}</dd>
              </div>
            )}
            {reviewer && request.requestedRole === 'STUDENT' && (
              <>
                {request.studentDateOfBirth && (
                  <div><dt>Date of birth</dt><dd>{request.studentDateOfBirth}</dd></div>
                )}
                {request.studentGender && (
                  <div><dt>Gender</dt><dd>{request.studentGender}</dd></div>
                )}
                {request.guardianName && (
                  <div>
                    <dt>Guardian</dt>
                    <dd>
                      {request.guardianName} · {request.guardianRelationship}
                      {request.guardianPhone && <small>{request.guardianPhone}</small>}
                      {request.guardianEmail && <small>{request.guardianEmail}</small>}
                    </dd>
                  </div>
                )}
              </>
            )}
            {!reviewer && request.reviewRecipients?.length > 0 && (
              <div>
                <dt>Sent to</dt>
                <dd>
                  {request.reviewRecipients
                    .map((recipient) => `@${recipient.username} (${formatRecipientRole(recipient.role)})`)
                    .join(', ')}
                </dd>
              </div>
            )}
          </dl>
        </div>
        <span className={`request-status status-${request.status.toLowerCase().replaceAll('_', '-')}`}>
          {formatStatus(request.status)}
        </span>
      </header>

      <div className="role-request-thread" aria-label="Request conversation">
        {request.messages.map((item) => (
          <div className="request-message" key={item.id}>
            <strong>{item.authorName}</strong>
            <p>{item.message}</p>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
          </div>
        ))}
        {request.messages.length === 0 && <p className="request-thread-empty">No messages yet.</p>}
      </div>

      {!reviewer && request.requestedRole === 'STUDENT' && request.status === 'APPROVED'
        && onOpenStudentDashboard && (
        <div className="request-actions">
          <button
            className="request-button request-button-primary"
            onClick={() => onOpenStudentDashboard(request.organizationId)}
            type="button"
          >
            Open student dashboard
          </button>
        </div>
      )}

      {!reviewer && (request.status === 'PENDING' || request.status === 'NEEDS_INFORMATION') && (
        <div className="request-actions">
          <button
            className="request-button request-button-secondary"
            onClick={() => setIsEditing((current) => !current)}
            type="button"
          >
            {isEditing ? 'Cancel editing' : 'Edit request'}
          </button>
        </div>
      )}
      {isEditing && (
        <EditRequestForm
          onCancel={() => setIsEditing(false)}
          onSave={async (details) => {
            await onEdit(request, details)
            setIsEditing(false)
          }}
          request={request}
        />
      )}

      {!isEditing && (request.status === 'PENDING' || request.status === 'NEEDS_INFORMATION') ? (
        <form
          className="request-reply-form"
          onSubmit={reviewer ? (event) => event.preventDefault() : sendMessage}
        >
          <label htmlFor={`request-message-${request.id}`}>
            {reviewer ? 'Reviewer note' : 'Add a message'}
          </label>
          <textarea
            id={`request-message-${request.id}`}
            maxLength={2000}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={reviewer ? 'Add context, a question, or decision rationale…' : 'Reply to the reviewer…'}
            value={message}
          />
          {error && <p className="request-error" role="alert">{error}</p>}
          {reviewer ? (
            <div className="request-actions">
              <button className="request-button request-button-secondary" disabled={isSending} onClick={() => review('REQUEST_INFORMATION')} type="button">
                Ask for details
              </button>
              <button className="request-button request-button-danger" disabled={isSending} onClick={() => review('DECLINE')} type="button">
                Decline
              </button>
              <button className="request-button request-button-primary" disabled={isSending} onClick={() => review('APPROVE')} type="button">
                Approve role
              </button>
            </div>
          ) : (
            <div className="request-actions">
              {request.status === 'NEEDS_INFORMATION' && <span className="request-hint">Your reply returns this request to the reviewer.</span>}
              <button className="request-button request-button-primary" disabled={isSending || !message.trim()} type="submit">
                Send reply
              </button>
            </div>
          )}
        </form>
      ) : (
        <p className="request-resolved-note">
          {request.status === 'APPROVED' ? 'This role has been granted.' : 'This request is closed.'}
        </p>
      )}
    </article>
  )
}

function EditRequestForm({ request, onSave, onCancel }) {
  const [organizationId, setOrganizationId] = useState(request.organizationId)
  const [role, setRole] = useState(request.requestedRole)
  const [institutionId, setInstitutionId] = useState(request.institutionId || '')
  const [classId, setClassId] = useState(request.classId || '')
  const [sectionId, setSectionId] = useState(request.sectionId || '')
  const [institutions, setInstitutions] = useState([])
  const [classes, setClasses] = useState([])
  const [sections, setSections] = useState([])
  const [studentDateOfBirth, setStudentDateOfBirth] = useState(request.studentDateOfBirth || '')
  const [studentGender, setStudentGender] = useState(request.studentGender || '')
  const [guardianName, setGuardianName] = useState(request.guardianName || '')
  const [guardianRelationship, setGuardianRelationship] = useState(request.guardianRelationship || '')
  const [guardianPhone, setGuardianPhone] = useState(request.guardianPhone || '')
  const [guardianEmail, setGuardianEmail] = useState(request.guardianEmail || '')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const needsInstitution = role !== 'ORGANIZATION_ADMIN'
  const needsClass = role === 'STUDENT'

  useEffect(() => {
    let active = true
    if (!organizationId.trim() || !needsInstitution) {
      return () => {
        active = false
      }
    }
    listOrganizationInstitutions(organizationId.trim())
      .then((items) => {
        if (active) setInstitutions(items)
      })
      .catch((loadError) => {
        if (active) {
          setInstitutions([])
          setError(loadError.message)
        }
      })
    return () => {
      active = false
    }
  }, [needsInstitution, organizationId])

  useEffect(() => {
    let active = true
    if (!needsClass || !institutionId) {
      return () => {
        active = false
      }
    }
    listInstitutionClasses(institutionId)
      .then((items) => {
        if (active) setClasses(items)
      })
      .catch((loadError) => {
        if (active) {
          setClasses([])
          setError(loadError.message)
        }
      })
    return () => {
      active = false
    }
  }, [institutionId, needsClass])

  useEffect(() => {
    let active = true
    if (!needsClass || !classId) {
      return () => {
        active = false
      }
    }
    listClassSections(classId)
      .then((items) => {
        if (active) setSections(items)
      })
      .catch((loadError) => {
        if (active) {
          setSections([])
          setError(loadError.message)
        }
      })
    return () => {
      active = false
    }
  }, [classId, needsClass])

  async function submit(event) {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      await onSave({
        organizationId: organizationId.trim(),
        role,
        institutionId: needsInstitution ? institutionId : null,
        classId: needsClass ? classId : null,
        sectionId: needsClass ? sectionId : null,
        expectedVersion: request.version,
        studentDateOfBirth: needsClass ? studentDateOfBirth : null,
        studentGender: needsClass ? studentGender : null,
        guardianName: needsClass ? guardianName : null,
        guardianRelationship: needsClass ? guardianRelationship : null,
        guardianPhone: needsClass ? guardianPhone : null,
        guardianEmail: needsClass ? guardianEmail : null,
      })
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form className="role-request-form request-edit-form" onSubmit={submit}>
      <div className="request-form-intro">
        <span className="request-step">Edit</span>
        <div><h3>Edit role request</h3><p>Conversation messages remain in the request history.</p></div>
      </div>
      <label>
        Organization ID
        <input
          maxLength={36}
          onChange={(event) => {
            setOrganizationId(event.target.value)
            setInstitutionId('')
            setClassId('')
            setSectionId('')
            setInstitutions([])
            setClasses([])
            setSections([])
          }}
          required
          value={organizationId}
        />
      </label>
      <label>
        Requested role
        <select onChange={(event) => {
          const nextRole = event.target.value
          setRole(nextRole)
          if (nextRole === 'ORGANIZATION_ADMIN') {
            setInstitutionId('')
            setInstitutions([])
            setSectionId('')
            setSections([])
          }
          if (nextRole !== 'STUDENT') {
            setClassId('')
            setSectionId('')
            setClasses([])
            setSections([])
          }
        }} required value={role}>
          {requestableRoles.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      {needsInstitution && (
        <label>
          Institution
          <select
            onChange={(event) => {
              setInstitutionId(event.target.value)
              setClassId('')
              setSectionId('')
              setClasses([])
              setSections([])
            }}
            required
            value={institutionId}
          >
            <option value="">Choose an institution</option>
            {institutions.map((institution) => (
              <option key={institution.id} value={institution.id}>
                {institution.name} ({institution.code})
              </option>
            ))}
          </select>
        </label>
      )}
      {needsClass && (
        <label>
          Class
          <select onChange={(event) => {
            setClassId(event.target.value)
            setSectionId('')
            setSections([])
          }} required value={classId}>
            <option value="">Choose your class</option>
            {classes.map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>
                {schoolClass.name} ({schoolClass.code})
              </option>
            ))}
          </select>
        </label>
      )}
      {needsClass && (
        <label>
          Division / section
          <select onChange={(event) => setSectionId(event.target.value)} required value={sectionId}>
            <option value="">Choose a division</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>{section.name} ({section.code})</option>
            ))}
          </select>
        </label>
      )}
      {needsClass && (
        <>
          <label>Date of birth<input onChange={(event) => setStudentDateOfBirth(event.target.value)} required type="date" value={studentDateOfBirth} /></label>
          <label>Gender (optional)<input maxLength={30} onChange={(event) => setStudentGender(event.target.value)} value={studentGender} /></label>
          <label>Guardian name<input maxLength={150} onChange={(event) => setGuardianName(event.target.value)} required value={guardianName} /></label>
          <label>Guardian relationship<input maxLength={40} onChange={(event) => setGuardianRelationship(event.target.value)} required value={guardianRelationship} /></label>
          <label>Guardian phone<input maxLength={30} onChange={(event) => setGuardianPhone(event.target.value)} required type="tel" value={guardianPhone} /></label>
          <label>Guardian email (optional)<input maxLength={254} onChange={(event) => setGuardianEmail(event.target.value)} type="email" value={guardianEmail} /></label>
        </>
      )}
      {error && <p className="request-error" role="alert">{error}</p>}
      <div className="request-actions">
        <button className="request-button request-button-secondary" onClick={onCancel} type="button">
          Cancel
        </button>
        <button
          className="request-button request-button-primary"
          disabled={isSaving || !role || (needsInstitution && !institutionId) || (needsClass && (!classId || !sectionId))}
          type="submit"
        >
          {isSaving ? 'Saving…' : 'Save request'}
        </button>
      </div>
    </form>
  )
}

export default function RoleRequestCenter({
  authContext,
  initialTab = 'request',
  onOpenStudentDashboard,
}) {
  const isSuperAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const isScopedInstitutionAdmin = authContext.roles.includes('ROLE_INSTITUTION_ADMIN')
    && !authContext.roles.includes('ROLE_ADMIN')
    && !isSuperAdmin
  const canReview = authContext.roles.some((role) =>
    ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN', 'ROLE_TEACHER'].includes(role),
  )
  const canManageClasses = isSuperAdmin || Boolean(authContext.activeOrganizationId
    && authContext.roles.some((role) => ['ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN'].includes(role)))
  const scopedManagerInstitutions = useMemo(
    () => (authContext.organizations || [])
      .filter((organization) => !authContext.activeOrganizationId
        || organization.organizationId === authContext.activeOrganizationId)
      .flatMap((organization) => organization.institutions || [])
      .filter((institution) => (institution.roles || []).includes('ROLE_INSTITUTION_ADMIN'))
      .map((institution) => ({
        id: institution.institutionId,
        name: institution.name,
      })),
    [authContext.activeOrganizationId, authContext.organizations],
  )
  const [activeTab, setActiveTab] = useState(initialTab)
  const [role, setRole] = useState('')
  const [organizationId, setOrganizationId] = useState(
    authContext.activeOrganizationId || '',
  )
  const [institutionId, setInstitutionId] = useState('')
  const [institutionSearch, setInstitutionSearch] = useState('')
  const [organizationSearch, setOrganizationSearch] = useState('')
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [institutionOptions, setInstitutionOptions] = useState([])
  const [availableOrganizations, setAvailableOrganizations] = useState([])
  const [classOptions, setClassOptions] = useState([])
  const [sectionOptions, setSectionOptions] = useState([])
  const [mine, setMine] = useState([])
  const [inbox, setInbox] = useState([])
  const [adminRequests, setAdminRequests] = useState([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [className, setClassName] = useState('')
  const [classCode, setClassCode] = useState('')
  const [sectionName, setSectionName] = useState('')
  const [sectionCode, setSectionCode] = useState('')
  const [teacherUserId, setTeacherUserId] = useState('')
  const [assignAsClassTeacher, setAssignAsClassTeacher] = useState(false)
  const [managerSectionId, setManagerSectionId] = useState('')
  const [managerSections, setManagerSections] = useState([])
  const [teachingSubject, setTeachingSubject] = useState('')
  const [managerInstitutionId, setManagerInstitutionId] = useState('')
  const [managerInstitutions, setManagerInstitutions] = useState([])
  const [managerClassId, setManagerClassId] = useState('')
  const [managerClasses, setManagerClasses] = useState([])
  const [settingUpStandardClasses, setSettingUpStandardClasses] = useState(false)
  const managerInstitutionOptions = isScopedInstitutionAdmin
    ? scopedManagerInstitutions
    : managerInstitutions

  const isOrgAdminRequest = role === 'ORGANIZATION_ADMIN'
  const needsInstitution = Boolean(role && !isOrgAdminRequest)
  const needsClass = role === 'STUDENT'
  const memberOrganizations = useMemo(() => authContext.organizations || [], [authContext.organizations])
  const organizations = useMemo(() => {
    const byId = new Map()
    for (const organization of availableOrganizations) {
      byId.set(organization.id, organization)
    }
    for (const organization of memberOrganizations) {
      byId.set(organization.organizationId, {
        id: organization.organizationId,
        name: organization.name,
        code: organization.code || '',
      })
    }
    return [...byId.values()]
  }, [availableOrganizations, memberOrganizations])
  const filteredOrganizationOptions = useMemo(() => {
    const query = organizationSearch.trim().toLocaleLowerCase()
    if (!query) return organizations
    return organizations.filter((organization) => (
      organization.name.toLocaleLowerCase().includes(query)
      || organization.code.toLocaleLowerCase().includes(query)
    ))
  }, [organizationSearch, organizations])
  const filteredInstitutionOptions = useMemo(() => {
    const query = institutionSearch.trim().toLocaleLowerCase()
    if (!query) return institutionOptions
    return institutionOptions.filter((institution) => (
      institution.name.toLocaleLowerCase().includes(query)
      || institution.code.toLocaleLowerCase().includes(query)
    ))
  }, [institutionOptions, institutionSearch])

  const loadRequestLists = useCallback(() => Promise.all([
        listRoleRequests(),
        canReview ? listReviewInbox() : Promise.resolve([]),
        isSuperAdmin ? listOrganizationAdminRequests() : Promise.resolve([]),
      ]), [canReview, isSuperAdmin])
  const organizationAdminInbox = isSuperAdmin
    ? inbox.filter((request) => request.requestedRole === 'ORGANIZATION_ADMIN')
    : []
  const institutionAdminInbox = inbox.filter((request) => request.requestedRole === 'INSTITUTION_ADMIN')
  const pendingAdminRequestCount = adminRequests.filter(
    (request) => request.status === 'PENDING' || request.status === 'NEEDS_INFORMATION',
  ).length
  const approvedAdminRequestCount = adminRequests.filter(
    (request) => request.status === 'APPROVED',
  ).length
  const adminRequestStatus = pendingAdminRequestCount > 0
    ? 'pending'
    : adminRequests.length > 0 && approvedAdminRequestCount === adminRequests.length
      ? 'approved'
      : 'not-approved'
  const adminRequestStatusLabel = adminRequestStatus === 'approved'
    ? 'All approved'
    : adminRequestStatus === 'pending'
      ? `${pendingAdminRequestCount} pending`
      : 'No approvals yet'

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [ownRequests, reviewRequests, allAdminRequests] = await loadRequestLists()
      setMine(ownRequests)
      setInbox(reviewRequests)
      setAdminRequests(allAdminRequests)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [loadRequestLists])

  useEffect(() => {
    let active = true
    listActiveOrganizations()
      .then((options) => {
        if (active) setAvailableOrganizations(options)
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })
    loadRequestLists()
      .then(([ownRequests, reviewRequests, allAdminRequests]) => {
        if (!active) return
        setMine(ownRequests)
        setInbox(reviewRequests)
        setAdminRequests(allAdminRequests)
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })
    return () => {
      active = false
    }
  }, [authContext.activeOrganizationId, loadRequestLists])

  useEffect(() => {
    if (!canReview) return undefined
    let active = true
    const intervalId = window.setInterval(() => {
      Promise.all([
        listReviewInbox(),
        isSuperAdmin ? listOrganizationAdminRequests() : Promise.resolve([]),
      ])
        .then(([requests, allAdminRequests]) => {
          if (!active) return
          setInbox(requests)
          if (isSuperAdmin) setAdminRequests(allAdminRequests)
        })
        .catch((loadError) => {
          if (active) setError(loadError.message)
        })
    }, 30_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [canReview, isSuperAdmin])

  const loadInstitutions = useCallback(async (orgId = organizationId) => {
    if (!orgId.trim()) {
      setError('Enter an organization ID first.')
      return
    }
    setError('')
    try {
      setInstitutionOptions(await listOrganizationInstitutions(orgId.trim()))
      setInstitutionId('')
      setInstitutionSearch('')
      setClassId('')
      setClassOptions([])
    } catch (loadError) {
      setError(loadError.message)
      setInstitutionOptions([])
    }
  }, [organizationId])

  useEffect(() => {
    if (!needsInstitution || !organizationId.trim()) return undefined
    const timeoutId = window.setTimeout(() => {
      loadInstitutions(organizationId)
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [loadInstitutions, needsInstitution, organizationId])

  async function loadClasses(nextInstitutionId) {
    setInstitutionId(nextInstitutionId)
    setClassId('')
    setSectionId('')
    setSectionOptions([])
    if (!nextInstitutionId) {
      setClassOptions([])
      return
    }
    try {
      setClassOptions(await listInstitutionClasses(nextInstitutionId))
    } catch (loadError) {
      setError(loadError.message)
      setClassOptions([])
    }
  }

  async function loadSections(nextClassId) {
    setClassId(nextClassId)
    setSectionId('')
    setSectionOptions([])
    if (!nextClassId) return
    try {
      setSectionOptions(await listClassSections(nextClassId))
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setNotice('')
    setError('')
    try {
      await submitRoleRequest({
        organizationId: organizationId.trim(),
        role,
        institutionId: isOrgAdminRequest ? null : institutionId,
        classId: needsClass ? classId : null,
        sectionId: needsClass ? sectionId : null,
        studentDateOfBirth: needsClass ? formData.get('studentDateOfBirth') : null,
        studentGender: needsClass ? String(formData.get('studentGender') || '').trim() || null : null,
        guardianName: needsClass ? formData.get('guardianName') : null,
        guardianRelationship: needsClass ? formData.get('guardianRelationship') : null,
        guardianPhone: needsClass ? formData.get('guardianPhone') : null,
        guardianEmail: needsClass ? String(formData.get('guardianEmail') || '').trim() || null : null,
        message: String(formData.get('message') || '').trim() || null,
      })
      form.reset()
      setRole('')
      setSectionId('')
      setSectionOptions([])
      setNotice('Your role request was submitted to the appropriate reviewers.')
      await refresh()
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  function selectOrganization(organization) {
    setOrganizationSearch('')
    if (organizationId === organization.id) return
    setOrganizationId(organization.id)
    setInstitutionOptions([])
    setInstitutionId('')
    setInstitutionSearch('')
    setClassId('')
    setClassOptions([])
    setSectionId('')
    setSectionOptions([])
  }

  async function handleMessage(requestId, message) {
    await addRoleRequestMessage(requestId, message)
    await refresh()
  }

  async function handleEdit(request, details) {
    const updatedRequest = await updateRoleRequest(request.id, details)
    if (!updatedRequest?.id) {
      throw new Error('The server did not return the updated role request.')
    }
    setMine((current) => current.map((item) => (
      item.id === request.id ? updatedRequest : item
    )))
    setNotice('Role request updated.')
  }

  async function handleReview(request, decision, message) {
    const updatedRequest = await reviewRoleRequest(request.id, decision, message, request.version)
    if (!updatedRequest?.status) {
      throw new Error('The server did not return the updated role request.')
    }

    if (updatedRequest.status === 'APPROVED' || updatedRequest.status === 'DECLINED') {
      setInbox((current) => current.filter((item) => item.id !== request.id))
    } else {
      setInbox((current) => current.map((item) => (
        item.id === request.id ? updatedRequest : item
      )))
    }
    setNotice(`Request ${formatStatus(updatedRequest.status)}.`)
  }

  async function loadManagerInstitutions(orgId) {
    setManagerInstitutionId('')
    setManagerClassId('')
    setManagerClasses([])
    if (!orgId) {
      setManagerInstitutions([])
      return
    }
    try {
      setManagerInstitutions(await listOrganizationInstitutions(orgId))
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  async function loadManagerClasses(nextInstitutionId) {
    setManagerInstitutionId(nextInstitutionId)
    setManagerClassId('')
    setManagerSectionId('')
    setManagerSections([])
    if (!nextInstitutionId) {
      setManagerClasses([])
      return
    }
    try {
      setManagerClasses(await listInstitutionClasses(nextInstitutionId))
    } catch (loadError) {
      setError(loadError.message)
      setManagerClasses([])
    }
  }

  async function loadManagerSections(nextClassId) {
    setManagerClassId(nextClassId)
    setManagerSectionId('')
    setManagerSections([])
    if (!nextClassId) return
    try {
      setManagerSections(await listClassSections(nextClassId))
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  async function handleCreateClass(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await createClass(managerInstitutionId, className.trim(), classCode.trim())
      setNotice('Class created. Assign an active teacher to route student requests.')
      setClassName('')
      setClassCode('')
      setManagerClasses(await listInstitutionClasses(managerInstitutionId))
      if (managerInstitutionId === institutionId) await loadClasses(managerInstitutionId)
    } catch (createError) {
      setError(createError.message)
    }
  }

  async function handleAssignTeacher(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await assignTeacher(managerClassId, teacherUserId.trim(), {
        classTeacher: assignAsClassTeacher,
        sectionId: assignAsClassTeacher ? managerSectionId : null,
        teachingSubject: assignAsClassTeacher ? teachingSubject.trim() : null,
      })
      setNotice(assignAsClassTeacher
        ? 'Class teacher assigned to the selected division.'
        : 'Teacher assigned to the selected class.')
      setTeacherUserId('')
      setTeachingSubject('')
    } catch (assignError) {
      setError(assignError.message)
    }
  }

  async function handleCreateSection(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await createClassSection(managerClassId, sectionName.trim(), sectionCode.trim())
      setNotice('Division/section created. Students can select it when requesting enrollment.')
      setSectionName('')
      setSectionCode('')
      if (managerClassId === classId) {
        setSectionOptions(await listClassSections(managerClassId))
      }
    } catch (createError) {
      setError(createError.message)
    }
  }

  async function handleSetUpStandardClasses() {
    setError('')
    setNotice('')
    setSettingUpStandardClasses(true)
    try {
      const existingClasses = await listInstitutionClasses(managerInstitutionId)
      for (let grade = 5; grade <= 10; grade++) {
        const classCode = `STD-${grade}`
        let schoolClass = existingClasses.find(
          (item) => item.code?.toUpperCase() === classCode,
        )
        if (!schoolClass) {
          schoolClass = await createClass(managerInstitutionId, `Standard ${grade}`, classCode)
          existingClasses.push(schoolClass)
        }
        const existingSections = await listClassSections(schoolClass.id)
        for (const division of ['A', 'B', 'C']) {
          if (existingSections.some((section) => section.code?.toUpperCase() === division)) continue
          await createClassSection(schoolClass.id, `Division ${division}`, division)
        }
      }
      setManagerClasses(await listInstitutionClasses(managerInstitutionId))
      setNotice('Standards 5–10 are ready, each with divisions A, B, and C.')
    } catch (setupError) {
      setError(`Standard class setup stopped. Refresh and retry to continue: ${setupError.message}`)
    } finally {
      setSettingUpStandardClasses(false)
    }
  }

  return (
    <section className="role-request-center" aria-labelledby="role-request-heading">
      <div className="role-request-heading">
        <div>
          <p className="eyebrow">ACCESS &amp; MEMBERSHIP</p>
          <h2 id="role-request-heading">Role requests</h2>
          <p>Request access, track decisions, and keep reviewer questions in one place.</p>
        </div>
        <div className="role-request-heading-actions">
          {isSuperAdmin && (
            <div
              aria-label={`Organization admin requests: ${adminRequestStatusLabel}`}
              className={`admin-request-status admin-request-status-${adminRequestStatus}`}
              role="status"
            >
              <strong>Requests</strong>
              <span>{adminRequestStatusLabel}</span>
            </div>
          )}
          <button className="request-refresh" onClick={refresh} type="button" disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {organizationAdminInbox.length > 0 && (
        <div className="request-alert request-alert-notification" role="status" aria-live="polite">
          <span>
            {organizationAdminInbox.length === 1
              ? '1 organization administrator request is awaiting your review.'
              : `${organizationAdminInbox.length} organization administrator requests are awaiting your review.`}
          </span>
          <button type="button" onClick={() => setActiveTab('inbox')}>
            Review requests
          </button>
        </div>
      )}
      {institutionAdminInbox.length > 0 && (
        <div className="request-alert request-alert-notification" role="status" aria-live="polite">
          <span>
            {institutionAdminInbox.length === 1
              ? '1 Institution Admin request is awaiting your review.'
              : `${institutionAdminInbox.length} Institution Admin requests are awaiting your review.`}
          </span>
          <button type="button" onClick={() => setActiveTab('inbox')}>
            Review requests
          </button>
        </div>
      )}

      <div className="role-request-tabs" role="tablist" aria-label="Role request sections">
        <button aria-selected={activeTab === 'request'} onClick={() => setActiveTab('request')} role="tab" type="button">
          Request a role
        </button>
        <button aria-selected={activeTab === 'mine'} onClick={() => setActiveTab('mine')} role="tab" type="button">
          My requests <span>{mine.length}</span>
        </button>
        {canReview && (
          <button aria-selected={activeTab === 'inbox'} onClick={() => setActiveTab('inbox')} role="tab" type="button">
            Review inbox <span>{inbox.length}</span>
          </button>
        )}
        {canManageClasses && (
          <button aria-selected={activeTab === 'classes'} onClick={() => setActiveTab('classes')} role="tab" type="button">
            Classes &amp; teachers
          </button>
        )}
      </div>

      {notice && <p className="request-alert request-alert-success" role="status">{notice}</p>}
      {error && <p className="request-alert request-alert-error" role="alert">{error}</p>}

      {activeTab === 'request' && (
        <form className="role-request-form" onSubmit={handleSubmit}>
          <div className="request-form-intro">
            <span className="request-step">01</span>
            <div><h3>Tell us where you belong</h3><p>Your request is routed to the right organization or class reviewers.</p></div>
          </div>
          <div className="request-form-grid">
            <div className="searchable-option-field">
              <label>
                Search organizations
                <input
                  aria-controls="role-request-organization-suggestions"
                  aria-expanded={organizationSearch.trim().length > 0}
                  autoComplete="off"
                  onChange={(event) => setOrganizationSearch(event.target.value)}
                  placeholder="Search by organization name or code"
                  value={organizationSearch}
                />
              </label>
              {organizationSearch.trim() && (
                <div id="role-request-organization-suggestions">
                  <SearchSuggestions
                    label="Organizations"
                    onSelect={selectOrganization}
                    options={filteredOrganizationOptions}
                  />
                </div>
              )}
            </div>
            <label>
              Organization
              <select
                onChange={(event) => selectOrganization(
                  organizations.find((organization) => organization.id === event.target.value)
                    || { id: event.target.value },
                )}
                required
                value={organizationId}
              >
                <option value="">Choose an organization</option>
                {filteredOrganizationOptions.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}{organization.code ? ` (${organization.code})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Requested role
              <select onChange={(event) => setRole(event.target.value)} required value={role}>
                <option value="">Choose a role</option>
                {requestableRoles.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            {needsInstitution && (
              <>
                <div className="searchable-option-field">
                  <label>
                    Search institutions
                    <input
                      aria-controls="role-request-institution-suggestions"
                      aria-expanded={institutionSearch.trim().length > 0}
                      autoComplete="off"
                      onChange={(event) => setInstitutionSearch(event.target.value)}
                      placeholder="Search by institution name or code"
                      value={institutionSearch}
                    />
                  </label>
                  {institutionSearch.trim() && (
                    <div id="role-request-institution-suggestions">
                      <SearchSuggestions
                        label="Institutions"
                        onSelect={(institution) => {
                          setInstitutionSearch('')
                          loadClasses(institution.id)
                        }}
                        options={filteredInstitutionOptions}
                      />
                    </div>
                  )}
                </div>
                <label>
                  Institution
                  <select
                    onChange={(event) => loadClasses(event.target.value)}
                    required
                    value={institutionId}
                  >
                    <option value="">Choose an institution</option>
                    {filteredInstitutionOptions.map((institution) => (
                      <option key={institution.id} value={institution.id}>
                        {institution.name} ({institution.code})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {needsClass && (
              <label>
                Class / grade
                <select onChange={(event) => loadSections(event.target.value)} required value={classId}>
                  <option value="">Choose your class/grade</option>
                  {classOptions.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name} ({schoolClass.code})</option>
                  ))}
                </select>
              </label>
            )}
            {needsClass && (
              <>
                <label>
                  Division / section
                  <select
                    disabled={!classId}
                    name="sectionId"
                    onChange={(event) => setSectionId(event.target.value)}
                    required
                    value={sectionId}
                  >
                    <option value="">Choose a division</option>
                    {sectionOptions.map((section) => (
                      <option key={section.id} value={section.id}>{section.name} ({section.code})</option>
                    ))}
                  </select>
                </label>
                <label>Date of birth<input max={latestAllowedBirthDate} name="studentDateOfBirth" required type="date" /></label>
                <label>Gender (optional)<input maxLength={30} name="studentGender" /></label>
                <label>Guardian name<input maxLength={150} name="guardianName" required /></label>
                <label>Guardian relationship<input maxLength={40} name="guardianRelationship" placeholder="Parent, grandparent, legal guardian" required /></label>
                <label>Guardian phone<input maxLength={30} name="guardianPhone" required type="tel" /></label>
                <label>Guardian email (optional)<input maxLength={254} name="guardianEmail" type="email" /></label>
              </>
            )}
            <label className="request-message-field">
              Note for the reviewer <span>Optional</span>
              <textarea maxLength={2000} name="message" placeholder="Add context that will help the reviewer verify your request." />
            </label>
          </div>
          <div className="request-form-footer">
            <p>
              {role === 'ORGANIZATION_ADMIN'
                ? 'Organization administrator requests are reviewed by the ClassPilot Super Admin.'
                : role === 'INSTITUTION_ADMIN'
                  ? 'Institution administrator requests go to Organization Admins; a platform administrator can also review them.'
                : role === 'STUDENT'
                  ? 'Student requests go to the selected division’s class teacher or an Institution Admin.'
                  : role === 'TEACHER'
                    ? 'Teacher requests go to an Institution Admin for the selected institution.'
                    : role === 'PARENT'
                      ? 'Parent / guardian requests go to an Institution Admin for the selected institution.'
                      : 'Choose a role to see who will review it.'}
            </p>
            <button className="request-button request-button-primary" disabled={!role || (needsInstitution && !institutionId) || (needsClass && (!classId || !sectionId))} type="submit">
              Submit request
            </button>
          </div>
        </form>
      )}

      {activeTab === 'mine' && (
        <RequestList
          empty="You have no role requests yet."
          requests={mine}
          reviewer={false}
          onEdit={handleEdit}
          onMessage={handleMessage}
          onOpenStudentDashboard={onOpenStudentDashboard}
        />
      )}

      {activeTab === 'inbox' && canReview && (
        <RequestList
          empty="There are no requests assigned to your review queue."
          requests={inbox}
          reviewer
          onMessage={handleMessage}
          onReview={handleReview}
        />
      )}

      {activeTab === 'classes' && canManageClasses && (
        <>
        <ClassHierarchyBrowser authContext={authContext} />
        <div className="standard-class-setup">
          <div>
            <h3>Quick setup: Standards 5–10</h3>
            <p>Create any missing classes and A, B, and C divisions for your selected institution.</p>
          </div>
          <button
            className="request-button request-button-primary"
            disabled={!managerInstitutionId || settingUpStandardClasses}
            onClick={handleSetUpStandardClasses}
            type="button"
          >
            {settingUpStandardClasses ? 'Setting up classes…' : 'Set up standards 5–10'}
          </button>
        </div>
        <div className="class-management-grid">
          <form className="role-request-form" onSubmit={handleCreateClass}>
            <div className="request-form-intro"><span className="request-step">A</span><div><h3>Create a class</h3><p>{isScopedInstitutionAdmin ? 'Classes are limited to your assigned institution.' : 'Classes are scoped to one institution in your organization.'}</p></div></div>
            {!isScopedInstitutionAdmin && (
              <>
                <label>
                  Organization ID
                  <input
                    list="known-organizations"
                    onChange={(event) => setOrganizationId(event.target.value)}
                    required
                    value={organizationId}
                  />
                </label>
                <datalist id="known-organizations">
                  {memberOrganizations.map((organization) => (
                    <option key={organization.organizationId} value={organization.organizationId}>
                      {organization.name}
                    </option>
                  ))}
                </datalist>
                <button
                  className="request-button request-button-secondary"
                  onClick={() => loadManagerInstitutions(organizationId)}
                  type="button"
                >
                  Find institutions
                </button>
              </>
            )}
            <label>
              {isScopedInstitutionAdmin ? 'Your institution' : 'Institution'}
              <select onChange={(event) => setManagerInstitutionId(event.target.value)} required value={managerInstitutionId}>
                <option value="">Choose an institution</option>
                {managerInstitutionOptions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
            <label>Class name<input maxLength={120} onChange={(event) => setClassName(event.target.value)} required value={className} /></label>
            <label>Class code<input maxLength={50} onChange={(event) => setClassCode(event.target.value)} required value={classCode} /></label>
            <button className="request-button request-button-primary" disabled={!managerInstitutionId} type="submit">Create class</button>
          </form>
          <form className="role-request-form" onSubmit={handleCreateSection}>
            <div className="request-form-intro"><span className="request-step">B</span><div><h3>Add a division / section</h3><p>Sections belong to a class/grade and keep enrollment placement explicit.</p></div></div>
            <label>
              {isScopedInstitutionAdmin ? 'Your institution' : 'Institution'}
              <select onChange={(event) => loadManagerClasses(event.target.value)} required value={managerInstitutionId}>
                <option value="">Choose an institution</option>
                {managerInstitutionOptions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
            <label>
              Class / grade
              <select onChange={(event) => setManagerClassId(event.target.value)} required value={managerClassId}>
                <option value="">Choose a class</option>
                {managerClasses.map((schoolClass) => (
                  <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                ))}
              </select>
            </label>
            <label>Division name<input maxLength={80} onChange={(event) => setSectionName(event.target.value)} required value={sectionName} /></label>
            <label>Division code<input maxLength={30} onChange={(event) => setSectionCode(event.target.value)} placeholder="e.g. A" required value={sectionCode} /></label>
            <button className="request-button request-button-primary" disabled={!managerClassId} type="submit">Create division</button>
          </form>
          <form className="role-request-form" onSubmit={handleAssignTeacher}>
            <div className="request-form-intro"><span className="request-step">C</span><div><h3>Assign a teacher</h3><p>Active teachers can teach classes; each teacher can be class teacher for one division in this institution.</p></div></div>
            <label>
              {isScopedInstitutionAdmin ? 'Your institution' : 'Institution'}
              <select onChange={(event) => loadManagerClasses(event.target.value)} required value={managerInstitutionId}>
                <option value="">Choose an institution</option>
                {managerInstitutionOptions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
            <label>
              Class
              <select onChange={(event) => loadManagerSections(event.target.value)} required value={managerClassId}>
                <option value="">Choose a class</option>
                {managerClasses.map((schoolClass) => (
                  <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                ))}
              </select>
            </label>
            <label>Teacher user ID<input maxLength={36} onChange={(event) => setTeacherUserId(event.target.value)} placeholder="User ID from an approved teacher request" required value={teacherUserId} /></label>
            <label className="request-checkbox">
              <input
                checked={assignAsClassTeacher}
                onChange={(event) => {
                  setAssignAsClassTeacher(event.target.checked)
                  if (!event.target.checked) {
                    setManagerSectionId('')
                    setTeachingSubject('')
                  }
                }}
                type="checkbox"
              />
              Assign as class teacher
            </label>
            {assignAsClassTeacher && (
              <>
                <label>
                  Division
                  <select
                    onChange={(event) => setManagerSectionId(event.target.value)}
                    required
                    value={managerSectionId}
                  >
                    <option value="">Choose a division</option>
                    {managerSections.map((section) => (
                      <option key={section.id} value={section.id}>{section.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Teaching subject
                  <input
                    maxLength={100}
                    onChange={(event) => setTeachingSubject(event.target.value)}
                    required
                    value={teachingSubject}
                  />
                </label>
              </>
            )}
            <button
              className="request-button request-button-primary"
              disabled={!managerClassId || (assignAsClassTeacher && (!managerSectionId || !teachingSubject.trim()))}
              type="submit"
            >
              Assign teacher
            </button>
          </form>
        </div>
        </>
      )}
    </section>
  )
}

function RequestList({
  requests,
  empty,
  reviewer,
  onEdit,
  onMessage,
  onReview,
  onOpenStudentDashboard,
}) {
  if (requests.length === 0) return <div className="request-empty">{empty}</div>
  return (
    <div className="role-request-list">
      {requests.map((request) => (
        <RequestCard
          key={request.id}
          onEdit={onEdit}
          onMessage={onMessage}
          onReview={onReview}
          onOpenStudentDashboard={onOpenStudentDashboard}
          request={request}
          reviewer={reviewer}
        />
      ))}
    </div>
  )
}
