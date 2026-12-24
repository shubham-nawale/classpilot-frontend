import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addRoleRequestMessage,
  assignTeacher,
  createClass,
  listInstitutionClasses,
  listOrganizationAdminRequests,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
  reviewRoleRequest,
  submitRoleRequest,
} from '../services/roleRequestService'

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
  }
  return labels[role] || role.replaceAll('_', ' ')
}

function RequestCard({ request, reviewer, onMessage, onReview }) {
  const [message, setMessage] = useState('')
  const [isSending, setIsSending] = useState(false)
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

      {request.status === 'PENDING' || request.status === 'NEEDS_INFORMATION' ? (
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

export default function RoleRequestCenter({ authContext }) {
  const isSuperAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const canReview = authContext.roles.some((role) =>
    ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN'].includes(role),
  )
  const canManageClasses = authContext.roles.some((role) =>
    ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN'].includes(role),
  )
  const [activeTab, setActiveTab] = useState('request')
  const [role, setRole] = useState('')
  const [organizationId, setOrganizationId] = useState(
    authContext.activeOrganizationId || '',
  )
  const [institutionId, setInstitutionId] = useState('')
  const [institutionSearch, setInstitutionSearch] = useState('')
  const [classId, setClassId] = useState('')
  const [institutionOptions, setInstitutionOptions] = useState([])
  const [classOptions, setClassOptions] = useState([])
  const [mine, setMine] = useState([])
  const [inbox, setInbox] = useState([])
  const [adminRequests, setAdminRequests] = useState([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [className, setClassName] = useState('')
  const [classCode, setClassCode] = useState('')
  const [teacherUserId, setTeacherUserId] = useState('')
  const [managerInstitutionId, setManagerInstitutionId] = useState('')
  const [managerInstitutions, setManagerInstitutions] = useState([])
  const [managerClassId, setManagerClassId] = useState('')
  const [managerClasses, setManagerClasses] = useState([])

  const isOrgAdminRequest = role === 'ORGANIZATION_ADMIN'
  const needsInstitution = Boolean(role && !isOrgAdminRequest)
  const needsClass = role === 'STUDENT'
  const organizations = useMemo(() => authContext.organizations || [], [authContext.organizations])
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
    if (role !== 'INSTITUTION_ADMIN' || !organizationId.trim()) return undefined
    const timeoutId = window.setTimeout(() => {
      loadInstitutions(organizationId)
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [loadInstitutions, organizationId, role])

  async function loadClasses(nextInstitutionId) {
    setInstitutionId(nextInstitutionId)
    setClassId('')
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
        message: String(formData.get('message') || '').trim() || null,
      })
      form.reset()
      setRole('')
      setNotice('Your role request was submitted to the appropriate reviewers.')
      await refresh()
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  async function handleMessage(requestId, message) {
    await addRoleRequestMessage(requestId, message)
    await refresh()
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

  async function handleCreateClass(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await createClass(managerInstitutionId, className.trim(), classCode.trim())
      setNotice('Class created. Assign an active teacher to route student requests.')
      setClassName('')
      setClassCode('')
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
      await assignTeacher(managerClassId, teacherUserId.trim())
      setNotice('Teacher assigned to the selected class.')
      setTeacherUserId('')
    } catch (assignError) {
      setError(assignError.message)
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
            <label>
              Organization ID
              <input
                autoComplete="off"
                list="known-organizations"
                onChange={(event) => {
                  setOrganizationId(event.target.value)
                  setInstitutionOptions([])
                  setInstitutionId('')
                  setInstitutionSearch('')
                }}
                placeholder="Paste the ID shared by your organization"
                required
                value={organizationId}
              />
              <datalist id="known-organizations">
                {organizations.map((organization) => (
                  <option key={organization.organizationId} value={organization.organizationId}>{organization.name}</option>
                ))}
              </datalist>
            </label>
            <button className="request-button request-button-secondary load-options" onClick={() => loadInstitutions()} type="button">
              Find institutions
            </button>
            <label>
              Requested role
              <select onChange={(event) => setRole(event.target.value)} required value={role}>
                <option value="">Choose a role</option>
                {requestableRoles.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            {needsInstitution && (
              <>
                <label>
                  Search institutions
                  <input
                    autoComplete="off"
                    onChange={(event) => setInstitutionSearch(event.target.value)}
                    placeholder="Search by institution name or code"
                    value={institutionSearch}
                  />
                </label>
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
                {institutionOptions.length > 0 && filteredInstitutionOptions.length === 0 && (
                  <p className="request-hint">No institutions match your search.</p>
                )}
              </>
            )}
            {needsClass && (
              <label>
                Class
                <select onChange={(event) => setClassId(event.target.value)} required value={classId}>
                  <option value="">Choose your class</option>
                  {classOptions.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name} ({schoolClass.code})</option>
                  ))}
                </select>
              </label>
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
                  ? 'Student requests go to an Institution Admin for the selected institution.'
                  : role === 'TEACHER'
                    ? 'Teacher requests go to an Institution Admin for the selected institution.'
                    : role === 'PARENT'
                      ? 'Parent / guardian requests go to an Institution Admin for the selected institution.'
                      : 'Choose a role to see who will review it.'}
            </p>
            <button className="request-button request-button-primary" disabled={!role || (needsInstitution && !institutionId) || (needsClass && !classId)} type="submit">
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
          onMessage={handleMessage}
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
        <div className="class-management-grid">
          <form className="role-request-form" onSubmit={handleCreateClass}>
            <div className="request-form-intro"><span className="request-step">A</span><div><h3>Create a class</h3><p>Classes are scoped to one institution.</p></div></div>
            <label>
              Organization ID
              <input
                list="known-organizations"
                onChange={(event) => setOrganizationId(event.target.value)}
                required
                value={organizationId}
              />
            </label>
            <button
              className="request-button request-button-secondary"
              onClick={() => loadManagerInstitutions(organizationId)}
              type="button"
            >
              Find institutions
            </button>
            <label>
              Institution
              <select onChange={(event) => setManagerInstitutionId(event.target.value)} required value={managerInstitutionId}>
                <option value="">Choose an institution</option>
                {managerInstitutions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
            <label>Class name<input maxLength={120} onChange={(event) => setClassName(event.target.value)} required value={className} /></label>
            <label>Class code<input maxLength={50} onChange={(event) => setClassCode(event.target.value)} required value={classCode} /></label>
            <button className="request-button request-button-primary" disabled={!managerInstitutionId} type="submit">Create class</button>
          </form>
          <form className="role-request-form" onSubmit={handleAssignTeacher}>
            <div className="request-form-intro"><span className="request-step">B</span><div><h3>Assign a teacher</h3><p>Only active teachers in this institution can be assigned.</p></div></div>
            <label>
              Institution
              <select onChange={(event) => loadManagerClasses(event.target.value)} required value={managerInstitutionId}>
                <option value="">Choose an institution</option>
                {managerInstitutions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </label>
            <label>
              Class
              <select onChange={(event) => setManagerClassId(event.target.value)} required value={managerClassId}>
                <option value="">Choose a class</option>
                {managerClasses.map((schoolClass) => (
                  <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                ))}
              </select>
            </label>
            <label>Teacher user ID<input maxLength={36} onChange={(event) => setTeacherUserId(event.target.value)} placeholder="User ID from an approved teacher request" required value={teacherUserId} /></label>
            <button className="request-button request-button-primary" disabled={!managerClassId} type="submit">Assign teacher</button>
          </form>
        </div>
      )}
    </section>
  )
}

function RequestList({ requests, empty, reviewer, onMessage, onReview }) {
  if (requests.length === 0) return <div className="request-empty">{empty}</div>
  return (
    <div className="role-request-list">
      {requests.map((request) => (
        <RequestCard
          key={request.id}
          onMessage={onMessage}
          onReview={onReview}
          request={request}
          reviewer={reviewer}
        />
      ))}
    </div>
  )
}
