import { useState } from 'react'
import { createOrganization } from '../services/organizationService'

export default function OrganizationCreator({ onCreated }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)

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
          <p>Create an organization, then add its institutions.</p>
        </div>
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
    </section>
  )
}
