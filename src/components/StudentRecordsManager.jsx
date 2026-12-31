import { useEffect, useMemo, useState } from 'react'
import { listClassSections, listInstitutionClasses } from '../services/roleRequestService'
import { listInstitutions } from '../services/institutionService'
import { listOrganizations } from '../services/organizationService'
import SearchSuggestions from './SearchSuggestions'
import {
  downloadStudentImportTemplate,
  importStudents,
  listInstitutionStudentRoster,
  listInstitutionStudents,
  previewStudentImport,
  updateStudent,
} from '../services/studentService'

const emptyList = []

function roleAllowed(roles, ...allowed) {
  return allowed.some((role) => roles.includes(role))
}

function StudentEditor({ profile, classes, onSave, saving }) {
  const placement = profile.classPlacements?.[0]
  const [values, setValues] = useState(() => ({
    generalRegisterNumber: profile.generalRegisterNumber || '',
    dateOfBirth: profile.dateOfBirth || '',
    gender: profile.gender || '',
    casteCategory: profile.casteCategory || '',
    classId: placement?.classId || profile.classId || '',
    sectionId: placement?.sectionId || profile.sectionId || '',
    guardians: profile.guardians?.length ? profile.guardians : [{
      name: '', relationship: '', phone: '', email: '', primaryContact: true,
    }],
    addresses: profile.addresses?.length ? profile.addresses : [{
      type: 'CURRENT', line1: '', line2: '', city: '', stateOrProvince: '',
      postalCode: '', countryCode: 'IN', primaryAddress: true,
    }],
  }))
  const [sections, setSections] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!values.classId) {
      return undefined
    }
    listClassSections(values.classId)
      .then((next) => { if (active) setSections(next) })
      .catch((loadError) => { if (active) setError(loadError.message) })
    return () => { active = false }
  }, [values.classId])

  function updateGuardian(index, field, value) {
    setValues((current) => ({
      ...current,
      guardians: current.guardians.map((guardian, itemIndex) => (
        itemIndex === index
          ? { ...guardian, [field]: value, primaryContact: itemIndex === 0 }
          : guardian
      )),
    }))
  }

  function updateAddress(index, field, value) {
    setValues((current) => ({
      ...current,
      addresses: current.addresses.map((address, itemIndex) => (
        itemIndex === index
          ? { ...address, [field]: value, primaryAddress: itemIndex === 0 }
          : address
      )),
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await onSave(profile, {
        ...values,
        classId: values.classId || null,
        sectionId: values.sectionId || null,
        guardians: values.guardians.filter((guardian) => guardian.name.trim() || guardian.phone.trim()),
        addresses: values.addresses.filter((address) => address.line1.trim()),
      })
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return (
    <form className="student-profile-editor" onSubmit={submit}>
      <label>General register number<input maxLength={80} onChange={(event) => setValues({ ...values, generalRegisterNumber: event.target.value })} value={values.generalRegisterNumber} /></label>
      <label>Date of birth<input onChange={(event) => setValues({ ...values, dateOfBirth: event.target.value })} type="date" value={values.dateOfBirth} /></label>
      <label>Gender<input maxLength={30} onChange={(event) => setValues({ ...values, gender: event.target.value })} value={values.gender} /></label>
      <label>Caste category<input maxLength={80} onChange={(event) => setValues({ ...values, casteCategory: event.target.value })} value={values.casteCategory} /></label>
      <label>Class / grade
        <select onChange={(event) => setValues({ ...values, classId: event.target.value, sectionId: '' })} value={values.classId}>
          <option value="">Not assigned</option>
          {classes.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>)}
        </select>
      </label>
      <label>Division / section
        <select disabled={!values.classId} onChange={(event) => setValues({ ...values, sectionId: event.target.value })} value={values.sectionId}>
          <option value="">Not assigned</option>
          {sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}
        </select>
      </label>
      {values.guardians.map((guardian, index) => (
        <fieldset key={`guardian-${index}`}>
          <legend>{index === 0 ? 'Primary guardian' : `Additional guardian ${index + 1}`}</legend>
          <label>Name<input maxLength={150} onChange={(event) => updateGuardian(index, 'name', event.target.value)} required value={guardian.name || ''} /></label>
          <label>Relationship<input maxLength={40} onChange={(event) => updateGuardian(index, 'relationship', event.target.value)} required value={guardian.relationship || ''} /></label>
          <label>Phone<input maxLength={30} onChange={(event) => updateGuardian(index, 'phone', event.target.value)} required type="tel" value={guardian.phone || ''} /></label>
          <label>Email<input maxLength={254} onChange={(event) => updateGuardian(index, 'email', event.target.value)} type="email" value={guardian.email || ''} /></label>
          {index > 0 && <button className="request-button request-button-secondary" onClick={() => setValues((current) => ({
            ...current,
            guardians: current.guardians.filter((_, itemIndex) => itemIndex !== index),
          }))} type="button">Remove guardian</button>}
        </fieldset>
      ))}
      <button className="request-button request-button-secondary" onClick={() => setValues((current) => ({
        ...current,
        guardians: [...current.guardians, { name: '', relationship: '', phone: '', email: '', primaryContact: false }],
      }))} type="button">Add another guardian</button>
      {values.addresses.map((address, index) => (
        <fieldset key={`address-${index}`}>
          <legend>{index === 0 ? 'Primary address' : `Additional address ${index + 1}`}</legend>
          <label>Type<input maxLength={30} onChange={(event) => updateAddress(index, 'type', event.target.value)} value={address.type || ''} /></label>
          <label>Address line 1<input maxLength={200} onChange={(event) => updateAddress(index, 'line1', event.target.value)} value={address.line1 || ''} /></label>
          <label>Address line 2<input maxLength={200} onChange={(event) => updateAddress(index, 'line2', event.target.value)} value={address.line2 || ''} /></label>
          <label>City<input maxLength={100} onChange={(event) => updateAddress(index, 'city', event.target.value)} value={address.city || ''} /></label>
          <label>State / province<input maxLength={100} onChange={(event) => updateAddress(index, 'stateOrProvince', event.target.value)} value={address.stateOrProvince || ''} /></label>
          <label>Postal code<input maxLength={20} onChange={(event) => updateAddress(index, 'postalCode', event.target.value)} value={address.postalCode || ''} /></label>
          <label>Country code<input maxLength={2} onChange={(event) => updateAddress(index, 'countryCode', event.target.value.toUpperCase())} value={address.countryCode || ''} /></label>
          {index > 0 && <button className="request-button request-button-secondary" onClick={() => setValues((current) => ({
            ...current,
            addresses: current.addresses.filter((_, itemIndex) => itemIndex !== index),
          }))} type="button">Remove address</button>}
        </fieldset>
      ))}
      <button className="request-button request-button-secondary" onClick={() => setValues((current) => ({
        ...current,
        addresses: [...current.addresses, {
          type: 'CURRENT', line1: '', line2: '', city: '', stateOrProvince: '',
          postalCode: '', countryCode: 'IN', primaryAddress: false,
        }],
      }))} type="button">Add another address</button>
      {error && <p className="form-notice notice-error" role="alert">{error}</p>}
      <button className="request-button request-button-primary" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save student record'}</button>
    </form>
  )
}

function displayName(student) {
  return student.studentName || student.displayName || student.name || student.username || student.studentUserId
}

function profileId(student) {
  return student.profileId || student.id || student.studentId
}

function mergeStudentProfiles(profiles, roster) {
  const rosterByStudentId = new Map(roster.map((student) => [student.studentId, student]))
  const profileStudentIds = new Set(profiles.map((profile) => profile.userId))
  return [
    ...profiles.map((profile) => ({ ...rosterByStudentId.get(profile.userId), ...profile })),
    ...roster.filter((student) => !profileStudentIds.has(student.studentId)),
  ]
}

function csvCell(value) {
  const text = String(value ?? '')
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

function downloadCsv(filename, rows) {
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function StudentRecordsManager({
  authContext,
  onOrganizationChange,
  isSwitchingOrganization = false,
}) {
  const roles = authContext.roles || []
  const canManageProfiles = roleAllowed(roles, 'ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN')
  const isTeacher = roles.includes('ROLE_TEACHER')
  const canViewRoster = canManageProfiles || isTeacher
  const canLoadOrganizationInstitutions = roleAllowed(roles, 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN')
  const isPlatformAdmin = roles.includes('ROLE_SUPER_ADMIN')
  const canImport = canManageProfiles || roles.includes('ROLE_TEACHER')
  const memberOrganizations = authContext.organizations || emptyList
  const [platformOrganizations, setPlatformOrganizations] = useState([])
  const organizations = useMemo(() => (
    isPlatformAdmin
      ? platformOrganizations
      : memberOrganizations.map((organization) => ({
        ...organization,
        id: organization.organizationId || organization.id,
      }))
  ), [isPlatformAdmin, memberOrganizations, platformOrganizations])
  const [organizationId, setOrganizationId] = useState(
    authContext.activeOrganizationId || memberOrganizations[0]?.organizationId || '',
  )
  const [organizationSearch, setOrganizationSearch] = useState('')
  const [institutionSearch, setInstitutionSearch] = useState('')
  const [remoteInstitutions, setRemoteInstitutions] = useState([])
  const [institutionId, setInstitutionId] = useState('')
  const [classes, setClasses] = useState([])
  const [students, setStudents] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [importResult, setImportResult] = useState(null)
  const [savingId, setSavingId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const filteredOrganizations = organizations.filter((organization) => (
    `${organization.name || ''} ${organization.code || ''}`
      .toLowerCase()
      .includes(organizationSearch.trim().toLowerCase())
  ))
  const activeOrganization = memberOrganizations.find(
    (organization) => organization.organizationId === organizationId,
  )
  const membershipInstitutions = useMemo(() => (
    (activeOrganization?.institutions || [])
      .map((institution) => ({
        ...institution,
        id: institution.institutionId || institution.id,
      }))
      .filter((institution) => institution.id)
  ), [activeOrganization])
  const institutionOptions = canLoadOrganizationInstitutions
    ? remoteInstitutions
    : membershipInstitutions
  const filteredInstitutions = institutionOptions.filter((institution) => (
    `${institution.name || ''} ${institution.code || ''}`
      .toLowerCase()
      .includes(institutionSearch.trim().toLowerCase())
  ))
  const selectedInstitutionId = institutionOptions.some((institution) => institution.id === institutionId)
    ? institutionId
    : institutionOptions[0]?.id || ''

  useEffect(() => {
    let active = true
    if (!isPlatformAdmin) return undefined
    listOrganizations()
      .then((items) => {
        if (!active) return
        setPlatformOrganizations(items.map((organization) => ({
          ...organization,
          id: organization.id || organization.organizationId,
        })))
      })
      .catch((loadError) => { if (active) setError(loadError.message) })
    return () => { active = false }
  }, [isPlatformAdmin])

  useEffect(() => {
    let active = true
    if (!organizationId || !canLoadOrganizationInstitutions) return undefined
    listInstitutions(organizationId)
      .then((items) => {
        if (active) setRemoteInstitutions(items)
      })
      .catch((loadError) => {
        if (!active) return
        setRemoteInstitutions([])
        setError(loadError.message)
      })
    return () => { active = false }
  }, [canLoadOrganizationInstitutions, organizationId])

  useEffect(() => {
    let active = true
    if (!selectedInstitutionId) return undefined
    Promise.all([
      listInstitutionClasses(selectedInstitutionId),
      canManageProfiles
        ? listInstitutionStudents(selectedInstitutionId)
        : Promise.resolve([]),
      canViewRoster ? listInstitutionStudentRoster(selectedInstitutionId) : Promise.resolve([]),
    ]).then(([classList, profileList, rosterList]) => {
      if (!active) return
      setClasses(classList)
      setStudents(canManageProfiles ? mergeStudentProfiles(profileList, rosterList) : rosterList)
    }).catch((loadError) => { if (active) setError(loadError.message) })
    return () => { active = false }
  }, [selectedInstitutionId, canManageProfiles, canViewRoster])

  async function downloadTemplate() {
    setError('')
    try {
      const blob = await downloadStudentImportTemplate(selectedInstitutionId)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'classpilot-student-import-template.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (downloadError) {
      setError(downloadError.message)
    }
  }

  async function handlePreview(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setImportResult(null)
    setPreview(null)
    if (!selectedFile) return
    setBusy(true)
    try {
      setPreview(await previewStudentImport(selectedInstitutionId, selectedFile))
    } catch (previewError) {
      setError(previewError.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleImport() {
    setBusy(true)
    setError('')
    try {
      setImportResult(await importStudents(selectedInstitutionId, selectedFile))
      setPreview(null)
      setSelectedFile(null)
      setNotice('Import completed. Save the temporary credentials now; they will not be shown again.')
      if (canViewRoster) {
        const [profileList, rosterList] = await Promise.all([
          canManageProfiles ? listInstitutionStudents(selectedInstitutionId) : Promise.resolve([]),
          listInstitutionStudentRoster(selectedInstitutionId),
        ])
        setStudents(canManageProfiles ? mergeStudentProfiles(profileList, rosterList) : rosterList)
      }
    } catch (importError) {
      setError(importError.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveStudent(profile, values) {
    const id = profileId(profile)
    setSavingId(id)
    try {
      const updated = await updateStudent(selectedInstitutionId, id, {
        ...values,
        expectedVersion: profile.version,
      })
      setStudents((current) => current.map((student) => profileId(student) === profileId(updated) ? updated : student))
      setNotice(`${displayName(updated)}'s record was saved.`)
    } finally {
      setSavingId('')
    }
  }

  async function selectOrganization(nextOrganizationId) {
    if (nextOrganizationId === organizationId) return
    const previousOrganizationId = authContext.activeOrganizationId || organizationId
    setOrganizationId(nextOrganizationId)
    setRemoteInstitutions([])
    setInstitutionId('')
    setInstitutionSearch('')
    setStudents([])
    setClasses([])
    setPreview(null)
    setImportResult(null)
    setError('')
    if (!nextOrganizationId || nextOrganizationId === previousOrganizationId || !onOrganizationChange) return
    const switched = await onOrganizationChange(nextOrganizationId)
    if (switched === false) setOrganizationId(previousOrganizationId)
  }

  async function handleOrganizationSelection(event) {
    await selectOrganization(event.target.value)
  }

  const previewRows = preview?.rows || preview?.rowResults || preview?.results || []
  const validCount = preview?.validRows ?? preview?.validCount
    ?? (Array.isArray(previewRows) ? previewRows.filter((row) => row.valid === true).length : null)
  const invalidCount = preview?.invalidRows ?? preview?.invalidCount
    ?? (Array.isArray(preview?.errors) ? preview.errors.length
      : Array.isArray(previewRows)
        ? previewRows.filter((row) => row.valid === false || (Array.isArray(row.errors) && row.errors.length > 0)).length
        : null)
  const canCommit = validCount != null && invalidCount != null
    && Number(validCount) > 0 && Number(invalidCount) === 0

  return (
    <section className="student-records-manager" aria-labelledby="student-records-title">
      <div className="role-request-heading">
        <div><p className="eyebrow">STUDENT RECORDS</p><h2 id="student-records-title">Roster &amp; enrollment</h2>
          <p>Manage placement and student records or validate a spreadsheet before creating accounts.</p></div>
      </div>
      <div className="student-record-filters">
        <div className="searchable-option-field">
          <label>Search organizations
            <input aria-controls="student-organization-suggestions"
              aria-expanded={organizationSearch.trim().length > 0}
              onChange={(event) => setOrganizationSearch(event.target.value)}
              placeholder="Search by organization name or code"
              type="search" value={organizationSearch} />
          </label>
          {organizationSearch.trim() && (
            <div id="student-organization-suggestions">
              <SearchSuggestions
                label="Organizations"
                onSelect={(organization) => {
                  setOrganizationSearch('')
                  selectOrganization(organization.id)
                }}
                options={filteredOrganizations}
              />
            </div>
          )}
        </div>
        <label>Organization
          <select disabled={isSwitchingOrganization || organizations.length === 0}
            onChange={handleOrganizationSelection} value={organizationId}>
            <option value="">Choose an organization</option>
            {filteredOrganizations.map((organization) => (
              <option key={organization.id || organization.organizationId}
                value={organization.id || organization.organizationId}>{organization.name}</option>
            ))}
          </select>
        </label>
        <div className="searchable-option-field">
          <label>Search institutions
            <input aria-controls="student-institution-suggestions"
              aria-expanded={institutionSearch.trim().length > 0}
              disabled={!organizationId} onChange={(event) => setInstitutionSearch(event.target.value)}
              placeholder="Search by institution name or code" type="search" value={institutionSearch} />
          </label>
          {institutionSearch.trim() && (
            <div id="student-institution-suggestions">
              <SearchSuggestions
                label="Institutions"
                onSelect={(institution) => {
                  setInstitutionSearch('')
                  setInstitutionId(institution.id)
                  setPreview(null)
                  setImportResult(null)
                }}
                options={filteredInstitutions}
              />
            </div>
          )}
        </div>
        <label>Institution
        <select disabled={!organizationId || isSwitchingOrganization}
          onChange={(event) => { setInstitutionId(event.target.value); setPreview(null); setImportResult(null) }} value={selectedInstitutionId}>
          <option value="">Choose an institution</option>
          {filteredInstitutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
        </select>
        </label>
      </div>
      {error && <p className="form-notice notice-error" role="alert">{error}</p>}
      {notice && <p className="form-notice notice-success" role="status">{notice}</p>}
      {canImport && selectedInstitutionId && (
        <section className="student-import-panel" aria-labelledby="student-import-title">
          <h3 id="student-import-title">Import students from Excel</h3>
          <p>Download the template, fill it using existing class and division codes, then preview the file. No accounts are created until you confirm the import.</p>
          <button className="request-button" onClick={downloadTemplate} type="button">Download Excel template</button>
          <form className="student-import-form" onSubmit={handlePreview}>
            <label>Excel workbook (.xlsx)
              <input accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null)
                setPreview(null)
                setImportResult(null)
              }} required type="file" />
            </label>
            <button className="request-button request-button-primary" disabled={busy || !selectedFile} type="submit">{busy ? 'Validating…' : 'Preview import'}</button>
          </form>
          {preview && (
            <div className="student-import-preview" aria-live="polite">
              <h4>Import preview</h4>
              <p>{validCount ?? '—'} valid rows · {invalidCount ?? '—'} invalid rows</p>
              {previewRows.length > 0 && <div className="student-import-errors">
                {previewRows.map((row, index) => (
                  <article className={row.valid ? 'student-import-row student-import-row-valid' : 'student-import-row student-import-row-invalid'} key={row.rowNumber || index}>
                    <strong>Row {row.rowNumber ?? row.row ?? index + 1}: {row.studentName || 'Unnamed student'}</strong>
                    <span>Class {row.classCode || '—'} · Division {row.divisionCode || '—'}</span>
                    {!row.valid && <ul>{(row.errors || []).map((item, errorIndex) => <li key={errorIndex}>{item}</li>)}</ul>}
                  </article>
                ))}
              </div>}
              <button className="request-button request-button-primary" disabled={busy || !selectedFile || !canCommit}
                onClick={handleImport} type="button">Create student accounts</button>
            </div>
          )}
          {importResult && (
            <div className="student-import-result" role="status">
              <h4>Import result — temporary passwords shown once</h4>
              <p>{importResult.importedCount} student account(s) created.</p>
              {(importResult.students || []).length > 0 && (
                <>
                  <p className="student-credentials-warning">
                    This CSV contains temporary passwords. Store it securely, share it only with the intended students or guardians, and delete it when no longer needed.
                  </p>
                  <button
                    className="request-button request-button-secondary"
                    onClick={() => downloadCsv('classpilot-student-temporary-credentials.csv', [
                      ['Name', 'Username', 'Temporary Password', 'Admission Number', 'General Register Number', 'Class', 'Division'],
                      ...importResult.students.map((student) => [
                        student.name,
                        student.username,
                        student.temporaryPassword,
                        student.admissionNumber,
                        student.generalRegisterNumber,
                        student.className,
                        student.divisionName,
                      ]),
                    ])}
                    type="button"
                  >
                    Download temporary credentials (CSV)
                  </button>
                </>
              )}
              <div className="student-import-credentials">
                {(importResult.students || []).map((student) => (
                  <article key={student.rowNumber}>
                    <strong>{student.name}</strong>
                    <span>Admission no. {student.admissionNumber} · GRN {student.generalRegisterNumber || '—'}</span>
                    <span>Username: <code>{student.username}</code></span>
                    <span>Temporary password: <code>{student.temporaryPassword}</code></span>
                    <span>{student.className} · {student.divisionName}</span>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      {canViewRoster && (
        <section className="student-roster" aria-labelledby="student-roster-title">
          <h3 id="student-roster-title">Student records</h3>
          {!selectedInstitutionId && <p>Select an institution to view its roster.</p>}
          {selectedInstitutionId && students.length === 0 && <p>No student records found for this institution.</p>}
          {students.length > 0 && (
            <div className="admin-table-scroll">
              <table className="admin-data-table">
                <caption className="sr-only">Student records</caption>
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Admission no.</th>
                    <th scope="col">GRN</th>
                    <th scope="col">Class / division</th>
                    {canManageProfiles && <th scope="col">Record</th>}
                  </tr>
                </thead>
                <tbody>
                  {students.map((profile) => (
                    <tr key={profileId(profile)}>
                      <th scope="row">{displayName(profile)}</th>
                      <td>{profile.admissionNumber || '—'}</td>
                      <td>{profile.generalRegisterNumber || '—'}</td>
                      <td>{profile.classPlacements?.length > 0
                        ? profile.classPlacements.map((placement) => (
                          `${placement.className}${placement.sectionName ? ` · ${placement.sectionName}` : ''}`
                        )).join(', ')
                        : '—'}</td>
                      {canManageProfiles && (
                        <td>
                          {profile.profileId && (
                            <details>
                              <summary>Edit student and guardian details</summary>
                              <StudentEditor
                                classes={classes}
                                onSave={saveStudent}
                                profile={profile}
                                saving={savingId === profileId(profile)}
                              />
                            </details>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  )
}
