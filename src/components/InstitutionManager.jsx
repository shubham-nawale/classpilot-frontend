import { useCallback, useEffect, useState } from 'react'
import {
  createInstitution,
  listInstitutions,
  updateInstitutionName,
} from '../services/institutionService'

const institutionTypes = [
  { value: 'SCHOOL', label: 'School' },
  { value: 'COACHING', label: 'Coaching center' },
  { value: 'OTHER', label: 'Other' },
]

export default function InstitutionManager({ authContext, initialOrganizationId = '' }) {
  const isSuperAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const organizations = authContext.organizations || []
  const [organizationId, setOrganizationId] = useState(
    initialOrganizationId || authContext.activeOrganizationId || organizations[0]?.organizationId || '',
  )
  const [institutions, setInstitutions] = useState([])
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [institutionType, setInstitutionType] = useState('SCHOOL')
  const [editingInstitutionId, setEditingInstitutionId] = useState('')
  const [editedName, setEditedName] = useState('')
  const [loading, setLoading] = useState(Boolean(
    authContext.activeOrganizationId && !isSuperAdmin,
  ))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadInstitutions = useCallback(async (selectedOrganizationId = organizationId) => {
    if (!selectedOrganizationId.trim()) {
      setInstitutions([])
      return
    }
    setLoading(true)
    setError('')
    try {
      setInstitutions(await listInstitutions(selectedOrganizationId.trim()))
    } catch (loadError) {
      setInstitutions([])
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [organizationId])

  useEffect(() => {
    if (isSuperAdmin || !organizationId.trim()) return undefined
    let active = true
    listInstitutions(organizationId.trim())
      .then((items) => {
        if (active) setInstitutions(items)
      })
      .catch((loadError) => {
        if (!active) return
        setInstitutions([])
        setError(loadError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isSuperAdmin, organizationId])

  async function handleCreate(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const created = await createInstitution(organizationId.trim(), {
        name: name.trim(),
        code: code.trim(),
        institutionType,
      })
      setInstitutions((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)))
      setName('')
      setCode('')
      setInstitutionType('SCHOOL')
      setNotice(`${created.name} was added to this organization.`)
    } catch (createError) {
      setError(createError.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleRename(event, institutionId) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateInstitutionName(institutionId, editedName.trim())
      setInstitutions((current) => current.map((institution) => (
        institution.id === institutionId ? updated : institution
      )))
      setEditingInstitutionId('')
      setEditedName('')
      setNotice('Institution name updated.')
    } catch (updateError) {
      setError(updateError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="institution-manager" aria-labelledby="institution-manager-heading">
      <header className="institution-manager-heading">
        <div>
          <p className="eyebrow">ORGANIZATION STRUCTURE</p>
          <h2 id="institution-manager-heading">Institutions</h2>
          <p>Create schools, coaching centers, or other institutions under your organization.</p>
        </div>
        <button
          className="request-refresh"
          disabled={loading || !organizationId.trim()}
          onClick={() => loadInstitutions()}
          type="button"
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>

      {!isSuperAdmin && organizations.length > 0 && (
        <div className="institution-manager-body">
          <div className="institution-list-heading">
            <h3>Organizations in your access scope</h3>
            <span>{organizations.length} shown</span>
          </div>
          <div className="admin-table-scroll">
            <table className="admin-data-table">
              <caption className="sr-only">Organizations in your access scope</caption>
              <thead>
                <tr>
                  <th scope="col">Organization</th>
                  <th scope="col">Organization ID</th>
                  <th scope="col">Your roles</th>
                </tr>
              </thead>
              <tbody>
                {organizations.map((organization) => (
                  <tr key={organization.organizationId || organization.id}>
                    <th scope="row">{organization.name || 'Organization'}</th>
                    <td>{organization.organizationId || organization.id}</td>
                    <td>{(organization.roles || [])
                      .map((role) => role.replace(/^ROLE_/, '').replaceAll('_', ' '))
                      .join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="institution-manager-body">
        <div className="institution-org-picker">
          <label htmlFor="institution-organization-id">
            Organization
            {isSuperAdmin ? ' ID' : ''}
          </label>
          {!isSuperAdmin && authContext.activeOrganizationId ? (
            <input
              id="institution-organization-id"
              readOnly
              value={organizations.find(
                (organization) => organization.organizationId === authContext.activeOrganizationId,
              )?.name || authContext.activeOrganizationId}
            />
          ) : isSuperAdmin || organizations.length === 0 ? (
            <>
              <input
                autoComplete="off"
                id="institution-organization-id"
                list="institution-known-organizations"
                onChange={(event) => setOrganizationId(event.target.value)}
                placeholder="Enter the organization ID"
                required
                value={organizationId}
              />
              <datalist id="institution-known-organizations">
                {organizations.map((organization) => (
                  <option key={organization.organizationId} value={organization.organizationId}>
                    {organization.name}
                  </option>
                ))}
              </datalist>
              <button
                className="request-button request-button-secondary"
                disabled={loading || !organizationId.trim()}
                onClick={() => loadInstitutions()}
                type="button"
              >
                {loading ? 'Loading…' : 'Load institutions'}
              </button>
            </>
          ) : <p className="institution-empty">Select an active organization to manage its institutions.</p>}
        </div>

        {error && <p className="request-alert request-alert-error" role="alert">{error}</p>}
        {notice && <p className="request-alert request-alert-success" role="status">{notice}</p>}

        <form className="institution-create-form" onSubmit={handleCreate}>
          <h3>Add an institution</h3>
          <div className="institution-create-fields">
            <label>
              Institution name
              <input
                maxLength={150}
                minLength={2}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. North Campus School"
                required
                value={name}
              />
            </label>
            <label>
              Institution code
              <input
                maxLength={50}
                minLength={2}
                onChange={(event) => setCode(event.target.value)}
                placeholder="e.g. NORTH-CAMPUS"
                required
                value={code}
              />
            </label>
            <label>
              Type
              <select
                onChange={(event) => setInstitutionType(event.target.value)}
                value={institutionType}
              >
                {institutionTypes.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </label>
            <button
              className="request-button request-button-primary"
              disabled={saving || !organizationId.trim()}
              type="submit"
            >
              {saving ? 'Saving…' : 'Add institution'}
            </button>
          </div>
        </form>

        <div className="institution-list-heading">
          <h3>Organization institutions</h3>
          <span>{institutions.length} shown</span>
        </div>
        {!organizationId.trim() ? (
          <p className="institution-empty">Choose an organization to see its institutions.</p>
        ) : loading ? (
          <p className="institution-empty" role="status">Loading institutions…</p>
        ) : institutions.length === 0 ? (
          <p className="institution-empty">No institutions yet. Add the first institution above.</p>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-data-table">
              <caption className="sr-only">Organization institutions</caption>
              <thead>
                <tr>
                  <th scope="col">Institution</th>
                  <th scope="col">Code</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {institutions.map((institution) => (
                  <tr key={institution.id}>
                    {editingInstitutionId === institution.id ? (
                      <>
                        <td colSpan="4">
                          <form className="admin-table-edit-form" onSubmit={(event) => handleRename(event, institution.id)}>
                            <label>
                              Institution name
                              <input
                                autoFocus
                                maxLength={150}
                                minLength={2}
                                onChange={(event) => setEditedName(event.target.value)}
                                required
                                value={editedName}
                              />
                            </label>
                            <button className="request-button request-button-primary" disabled={saving} type="submit">
                              Save name
                            </button>
                            <button
                              className="request-button request-button-secondary"
                              onClick={() => setEditingInstitutionId('')}
                              type="button"
                            >
                              Cancel
                            </button>
                          </form>
                        </td>
                        <td />
                      </>
                    ) : (
                      <>
                        <th scope="row">{institution.name}</th>
                        <td>{institution.code || '—'}</td>
                        <td>{institution.institutionType || '—'}</td>
                        <td>
                          <span className={`institution-status institution-status-${(institution.status || 'ACTIVE').toLowerCase()}`}>
                            {institution.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td>
                          <button
                            className="request-button request-button-secondary"
                            onClick={() => {
                              setEditedName(institution.name)
                              setEditingInstitutionId(institution.id)
                            }}
                            type="button"
                          >
                            Rename
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
