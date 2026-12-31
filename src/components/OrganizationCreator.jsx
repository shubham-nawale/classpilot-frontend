import { useEffect, useState } from 'react'
import { createOrganization, listOrganizations } from '../services/organizationService'

export default function OrganizationCreator({ onCreated }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [organizations, setOrganizations] = useState([])
  const [loadingOrganizations, setLoadingOrganizations] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    listOrganizations()
      .then((items) => {
        if (!active) return
        setOrganizations(items.filter((organization) => (
          !organization.status || organization.status === 'ACTIVE'
        )))
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })
      .finally(() => {
        if (active) setLoadingOrganizations(false)
      })
    return () => { active = false }
  }, [refreshKey])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setCreated(null)
    try {
      const organization = await createOrganization({
        name: name.trim(),
        code: code.trim(),
      })
      setCreated(organization)
      setOrganizations((current) => (
        organization.status && organization.status !== 'ACTIVE'
          ? current
          : [...current.filter((item) => item.id !== organization.id), organization]
            .sort((a, b) => a.name.localeCompare(b.name))
      ))
      setName('')
      setCode('')
      onCreated(organization)
    } catch (createError) {
      setError(createError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="institution-manager" aria-labelledby="organization-creator-heading">
      <header className="institution-manager-heading">
        <div>
          <p className="eyebrow">PLATFORM ADMINISTRATION</p>
          <h2 id="organization-creator-heading">Organizations</h2>
          <p>Review active organizations registered on the platform or create a new one.</p>
        </div>
        <button
          className="request-refresh"
          disabled={loadingOrganizations}
          onClick={() => {
            setError('')
            setLoadingOrganizations(true)
            setRefreshKey((current) => current + 1)
          }}
          type="button"
        >
          {loadingOrganizations ? 'Loading…' : 'Refresh organizations'}
        </button>
      </header>
      <form className="institution-create-form" onSubmit={handleSubmit}>
        <h3>Create an organization</h3>
        <div className="institution-create-fields">
          <label>
            Organization name
            <input
              autoComplete="organization"
              maxLength={150}
              minLength={2}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. North Academy"
              required
              value={name}
            />
          </label>
          <label>
            Organization code
            <input
              autoComplete="off"
              maxLength={50}
              minLength={2}
              onChange={(event) => setCode(event.target.value)}
              placeholder="e.g. NORTH-ACADEMY"
              required
              value={code}
            />
          </label>
          <button className="request-button request-button-primary" disabled={saving} type="submit">
            {saving ? 'Creating…' : 'Create organization'}
          </button>
        </div>
      </form>
      {error && <p className="request-alert request-alert-error" role="alert">{error}</p>}
      {created && (
        <p className="request-alert request-alert-success" role="status">
          {created.name} was created. Organization ID: <code>{created.id}</code>
        </p>
      )}
      <div className="institution-list-heading">
        <h3>Active organizations</h3>
        <span>{organizations.length} shown</span>
      </div>
      {loadingOrganizations ? (
        <p className="institution-empty" role="status">Loading organizations…</p>
      ) : organizations.length === 0 ? (
        <p className="institution-empty">No active organizations found.</p>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-data-table">
            <caption className="sr-only">Active organizations</caption>
            <thead>
              <tr>
                <th scope="col">Organization</th>
                <th scope="col">Code</th>
                <th scope="col">Organization ID</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((organization) => (
                <tr key={organization.id || organization.organizationId}>
                  <th scope="row">{organization.name}</th>
                  <td>{organization.code || '—'}</td>
                  <td>{organization.id || organization.organizationId}</td>
                  <td>
                    <span className="institution-status institution-status-active">
                      {organization.status || 'ACTIVE'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
