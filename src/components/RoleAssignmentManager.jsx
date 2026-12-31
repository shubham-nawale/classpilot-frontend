import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  listInstitutionRoleAssignments,
  listOrganizationRoleAssignments,
  revokeRoleAssignment,
  updateRoleAssignment,
} from '../services/roleAssignmentService'

function assignmentKey(assignment) {
  return `${assignment.scopeType}:${assignment.scopeId}:${assignment.userId}`
}

function formatRole(role) {
  return role.replaceAll('_', ' ')
}

export default function RoleAssignmentManager({ authContext }) {
  const isPlatformAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const isOrganizationAdmin = authContext.roles.includes('ROLE_ADMIN')
  const isInstitutionScoped = authContext.roles.includes('ROLE_INSTITUTION_ADMIN')
    && !isOrganizationAdmin
    && !isPlatformAdmin
  const scopedInstitutions = useMemo(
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
  const [organizationId, setOrganizationId] = useState(authContext.activeOrganizationId || '')
  const [institutionId, setInstitutionId] = useState(scopedInstitutions[0]?.id || '')
  const [assignments, setAssignments] = useState([])
  const [editedRoles, setEditedRoles] = useState({})
  const [loading, setLoading] = useState(
    isInstitutionScoped ? Boolean(scopedInstitutions[0]?.id) : Boolean(authContext.activeOrganizationId),
  )
  const [savingKey, setSavingKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const hasScope = isInstitutionScoped ? Boolean(institutionId) : Boolean(organizationId.trim())

  const fetchAssignments = useCallback(() => {
    const scopeId = isInstitutionScoped ? institutionId : organizationId.trim()
    if (!scopeId) return Promise.resolve([])
    return isInstitutionScoped
      ? listInstitutionRoleAssignments(scopeId)
      : listOrganizationRoleAssignments(scopeId)
  }, [institutionId, isInstitutionScoped, organizationId])

  useEffect(() => {
    if (!hasScope) return undefined
    let cancelled = false
    fetchAssignments()
      .then((result) => {
        if (cancelled) return
        setAssignments(result)
        setEditedRoles({})
      })
      .catch((loadError) => {
        if (cancelled) return
        setAssignments([])
        setError(loadError.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchAssignments, hasScope, reloadKey])

  function refreshAssignments() {
    setLoading(true)
    setError('')
    setNotice('')
    setReloadKey((current) => current + 1)
  }

  function changeOrganizationId(value) {
    setOrganizationId(value)
    setLoading(Boolean(value.trim()))
    setError('')
    setNotice('')
    if (!value.trim()) setAssignments([])
  }

  async function saveRole(assignment) {
    const key = assignmentKey(assignment)
    const role = editedRoles[key]
    if (!role || role === assignment.role) return
    setSavingKey(key)
    setError('')
    setNotice('')
    try {
      const updated = await updateRoleAssignment(assignment, role)
      setAssignments((current) => current.map((item) => (
        assignmentKey(item) === key ? updated : item
      )))
      setEditedRoles((current) => {
        const next = { ...current }
        delete next[key]
        return next
      })
      setNotice(`Updated ${updated.username}'s role.`)
    } catch (updateError) {
      setError(updateError.message)
    } finally {
      setSavingKey('')
    }
  }

  async function revokeRole(assignment) {
    const key = assignmentKey(assignment)
    setSavingKey(key)
    setError('')
    setNotice('')
    try {
      await revokeRoleAssignment(assignment)
      setAssignments((current) => current.filter((item) => assignmentKey(item) !== key))
      setNotice(`Revoked ${assignment.username}'s ${formatRole(assignment.role)} role.`)
    } catch (revokeError) {
      setError(revokeError.message)
    } finally {
      setSavingKey('')
    }
  }

  const canManageAssignments = isPlatformAdmin || isOrganizationAdmin || isInstitutionScoped
  if (!canManageAssignments || (!isPlatformAdmin && !authContext.activeOrganizationId)) return null

  return (
    <section className="institution-manager role-assignment-manager" aria-labelledby="role-assignment-heading">
      <header className="institution-manager-heading">
        <div>
          <p className="eyebrow">ACCESS CONTROL</p>
          <h2 id="role-assignment-heading">User roles</h2>
          <p>Review, change, or revoke active roles within your authorized scope.</p>
        </div>
        <button className="request-refresh" disabled={loading || !hasScope} onClick={refreshAssignments} type="button">
          {loading ? 'Loading…' : 'Refresh roles'}
        </button>
      </header>

      <div className="institution-manager-body">
        {isInstitutionScoped ? (
          <label>
            Assigned institution
            <select
              onChange={(event) => {
                setInstitutionId(event.target.value)
                setLoading(Boolean(event.target.value))
                setError('')
                setNotice('')
                if (!event.target.value) setAssignments([])
              }}
              value={institutionId}
            >
              <option value="">Choose an institution</option>
              {scopedInstitutions.map((institution) => (
                <option key={institution.id} value={institution.id}>{institution.name}</option>
              ))}
            </select>
          </label>
        ) : !authContext.activeOrganizationId ? (
          <label>
            Organization ID
            <input
              maxLength={36}
              onChange={(event) => changeOrganizationId(event.target.value)}
              placeholder="Enter the organization ID"
              value={organizationId}
            />
          </label>
        ) : (
          <p className="request-hint">
            Managing roles in {authContext.organizations.find(
              (organization) => organization.organizationId === organizationId,
            )?.name || organizationId}
          </p>
        )}

        {error && <p className="request-alert request-alert-error" role="alert">{error}</p>}
        {notice && <p className="request-alert request-alert-success" role="status">{notice}</p>}
        {!loading && assignments.length === 0 && !error ? (
          <p className="institution-empty">No active role assignments in this scope.</p>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-data-table">
              <caption className="sr-only">Role assignments</caption>
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Current role</th>
                  <th scope="col">Manage</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => {
              const key = assignmentKey(assignment)
              const selectedRole = editedRoles[key] || assignment.role
              return (
                  <tr key={key}>
                    <th scope="row">
                      {assignment.displayName}
                      <span className="admin-table-secondary">@{assignment.username}</span>
                    </th>
                    <td>{assignment.scopeName}</td>
                    <td>{formatRole(assignment.role)}</td>
                    <td>
                      <div className="admin-table-actions">
                        {assignment.canEdit && (
                          <>
                            <label>
                              <span className="visually-hidden">Role for {assignment.username}</span>
                              <select
                                aria-label={`Role for ${assignment.username}`}
                                onChange={(event) => setEditedRoles((current) => ({
                                  ...current,
                                  [key]: event.target.value,
                                }))}
                                value={selectedRole}
                              >
                                {assignment.allowedRoles.map((role) => (
                                  <option key={role} value={role}>{formatRole(role)}</option>
                                ))}
                              </select>
                            </label>
                            <button
                              className="request-button request-button-primary"
                              disabled={loading || savingKey === key || selectedRole === assignment.role}
                              onClick={() => saveRole(assignment)}
                              type="button"
                            >
                              Save role
                            </button>
                          </>
                        )}
                        {assignment.canRevoke && (
                          <button
                            className="request-button request-button-danger"
                            disabled={loading || savingKey === key}
                            onClick={() => revokeRole(assignment)}
                            type="button"
                          >
                            Revoke role
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
              )
            })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
