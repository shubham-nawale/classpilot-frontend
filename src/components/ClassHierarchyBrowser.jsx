import { useEffect, useMemo, useState } from 'react'
import {
  listActiveOrganizations,
  listClassSections,
  listInstitutionClasses,
  listOrganizationInstitutions,
} from '../services/roleRequestService'

function institutionTypeLabel(institutionType) {
  if (institutionType === 'COACHING') return 'Coaching'
  if (institutionType === 'SCHOOL') return 'School'
  return 'Institution'
}

function ClassDivisions({ schoolClass }) {
  const [sections, setSections] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  async function loadSections() {
    if (loaded || isLoading) return
    setIsLoading(true)
    setError('')
    try {
      setSections(await listClassSections(schoolClass.id))
      setLoaded(true)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <details className="class-hierarchy-divisions" onToggle={(event) => {
      if (event.currentTarget.open) loadSections()
    }}>
      <summary>View divisions</summary>
      {isLoading && <span className="class-hierarchy-loading">Loading divisions…</span>}
      {error && <span className="class-hierarchy-error" role="alert">{error}</span>}
      {loaded && sections.length === 0 && (
        <span className="class-hierarchy-empty">No active divisions.</span>
      )}
      {sections.length > 0 && (
        <ul>
          {sections.map((section) => (
            <li key={section.id}>
              {section.name}{section.code ? ` (${section.code})` : ''}
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}

export default function ClassHierarchyBrowser({ authContext }) {
  const isPlatformAdmin = authContext.roles.includes('ROLE_SUPER_ADMIN')
  const isOrganizationAdmin = !isPlatformAdmin && authContext.roles.includes('ROLE_ADMIN')
  const organizationMemberships = useMemo(
    () => (authContext.organizations || [])
      .filter((organization) => (organization.roles || []).includes('ROLE_ADMIN'))
      .map((organization) => ({
        id: organization.organizationId,
        name: organization.name,
      })),
    [authContext.organizations],
  )
  const institutionMemberships = useMemo(
    () => (authContext.organizations || [])
      .flatMap((organization) => organization.institutions || [])
      .filter((institution) => (institution.roles || []).includes('ROLE_INSTITUTION_ADMIN'))
      .map((institution) => ({
        id: institution.institutionId,
        name: institution.name,
        institutionType: institution.institutionType,
      })),
    [authContext.organizations],
  )
  const [organizations, setOrganizations] = useState([])
  const [institutions, setInstitutions] = useState([])
  const [classes, setClasses] = useState([])
  const [organizationId, setOrganizationId] = useState('')
  const [institutionId, setInstitutionId] = useState('')
  const [loadedInstitutionsForOrganizationId, setLoadedInstitutionsForOrganizationId] = useState('')
  const [loadedClassesForInstitutionId, setLoadedClassesForInstitutionId] = useState('')
  const [error, setError] = useState('')
  const isLoadingInstitutions = Boolean((isPlatformAdmin || isOrganizationAdmin)
    && organizationId
    && loadedInstitutionsForOrganizationId !== organizationId)
  const isLoadingClasses = Boolean(
    institutionId && loadedClassesForInstitutionId !== institutionId,
  )

  useEffect(() => {
    let active = true
    async function loadOrganizationOptions() {
      if (isPlatformAdmin) {
        try {
          const options = await listActiveOrganizations()
          if (active) setOrganizations(options)
        } catch (loadError) {
          if (active) setError(loadError.message)
        }
        return
      }

      if (isOrganizationAdmin) {
        let options = organizationMemberships
        if (options.length === 0 && authContext.activeOrganizationId) {
          options = [{
            id: authContext.activeOrganizationId,
            name: 'Current organization',
          }]
        }
        if (active) {
          setOrganizations(options)
          const selectedId = options.some((item) => item.id === authContext.activeOrganizationId)
            ? authContext.activeOrganizationId
            : options.length === 1 ? options[0].id : ''
          setOrganizationId(selectedId)
        }
        return
      }

      if (active) {
        setInstitutions(institutionMemberships)
        setInstitutionId(institutionMemberships.length === 1 ? institutionMemberships[0].id : '')
      }
    }
    loadOrganizationOptions()
    return () => {
      active = false
    }
  }, [
    authContext.activeOrganizationId,
    institutionMemberships,
    isOrganizationAdmin,
    isPlatformAdmin,
    organizationMemberships,
  ])

  useEffect(() => {
    if (!isPlatformAdmin && !isOrganizationAdmin) return undefined
    let active = true
    if (!organizationId) {
      return () => {
        active = false
      }
    }

    listOrganizationInstitutions(organizationId)
      .then((options) => {
        if (!active) return
        setInstitutions(options)
        setInstitutionId(options.length === 1 ? options[0].id : '')
        setClasses([])
        setLoadedInstitutionsForOrganizationId(organizationId)
      })
      .catch((loadError) => {
        if (!active) return
        setInstitutions([])
        setInstitutionId('')
        setClasses([])
        setLoadedInstitutionsForOrganizationId(organizationId)
        setError(loadError.message)
      })
    return () => {
      active = false
    }
  }, [isOrganizationAdmin, isPlatformAdmin, organizationId])

  useEffect(() => {
    let active = true
    if (!institutionId) {
      return () => {
        active = false
      }
    }

    listInstitutionClasses(institutionId)
      .then((items) => {
        if (!active) return
        setClasses(items)
        setLoadedClassesForInstitutionId(institutionId)
      })
      .catch((loadError) => {
        if (!active) return
        setClasses([])
        setLoadedClassesForInstitutionId(institutionId)
        setError(loadError.message)
      })
    return () => {
      active = false
    }
  }, [institutionId])

  const showOrganization = isPlatformAdmin || isOrganizationAdmin
  const selectedInstitution = institutions.find((item) => item.id === institutionId)

  return (
    <section className="class-hierarchy-browser" aria-labelledby="class-hierarchy-heading">
      <div className="class-hierarchy-heading">
        <div>
          <h3 id="class-hierarchy-heading">Browse classes and divisions</h3>
          <p>
            {isPlatformAdmin
              ? 'Explore the organization, institution, class, and division structure.'
              : isOrganizationAdmin
                ? 'Explore classes and divisions within your associated organization.'
                : 'Explore classes and divisions within your assigned institution.'}
          </p>
        </div>
      </div>
      <div className="class-hierarchy-selectors">
        {showOrganization && (
          <label>
            Organization
            <select
              onChange={(event) => {
                const nextOrganizationId = event.target.value
                if (nextOrganizationId !== organizationId) {
                  setOrganizationId(nextOrganizationId)
                  setInstitutionId('')
                  setLoadedInstitutionsForOrganizationId('')
                  setLoadedClassesForInstitutionId('')
                  setInstitutions([])
                  setClasses([])
                  setError('')
                }
              }}
              value={organizationId}
            >
              <option value="">Choose an organization</option>
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>{organization.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {isPlatformAdmin || isOrganizationAdmin ? 'Institution / coaching' : 'Your institution / coaching'}
          <select
            disabled={showOrganization && !organizationId}
            onChange={(event) => {
              const nextInstitutionId = event.target.value
              if (nextInstitutionId !== institutionId) {
                setInstitutionId(nextInstitutionId)
                setLoadedClassesForInstitutionId('')
                setClasses([])
                setError('')
              }
            }}
            value={institutionId}
          >
            <option value="">Choose an institution or coaching center</option>
            {institutions.map((institution) => (
              <option key={institution.id} value={institution.id}>
                {institution.name} ({institutionTypeLabel(institution.institutionType)})
              </option>
            ))}
          </select>
        </label>
      </div>

      {isLoadingInstitutions && <p className="class-hierarchy-loading">Loading institutions…</p>}
      {error && <p className="class-hierarchy-error" role="alert">{error}</p>}
      {institutionId && !isLoadingClasses && classes.length === 0 && !error && (
        <p className="class-hierarchy-empty">No active classes found for this institution.</p>
      )}
      {isLoadingClasses && <p className="class-hierarchy-loading">Loading classes…</p>}
      {classes.length > 0 && (
        <div className="admin-table-scroll">
          <table className="admin-data-table class-hierarchy-table">
            <caption>
              Classes and divisions{selectedInstitution ? ` · ${selectedInstitution.name}` : ''}
            </caption>
            <thead>
              <tr><th scope="col">Class / grade</th><th scope="col">Code</th><th scope="col">Divisions</th></tr>
            </thead>
            <tbody>
              {classes.map((schoolClass) => (
                <tr key={schoolClass.id}>
                  <th scope="row">{schoolClass.name}</th>
                  <td>{schoolClass.code}</td>
                  <td><ClassDivisions schoolClass={schoolClass} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
