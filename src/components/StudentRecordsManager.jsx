import { useEffect, useMemo, useState } from 'react'
import { listClassSections, listInstitutionClasses, listOrganizationInstitutions } from '../services/roleRequestService'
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

export default function StudentRecordsManager({ authContext }) {
  const roles = authContext.roles || []
  const canManageProfiles = roleAllowed(roles, 'ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_INSTITUTION_ADMIN')
  const isTeacher = roles.includes('ROLE_TEACHER')
  const canViewRoster = canManageProfiles || isTeacher
  const canLoadOrganizationInstitutions = roleAllowed(roles, 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN')
  const canImport = canManageProfiles || roles.includes('ROLE_TEACHER')
  const organizations = authContext.organizations || emptyList
  const [institutions, setInstitutions] = useState([])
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
  const initialInstitutions = useMemo(() => (authContext.organizations || emptyList).flatMap((organization) => (
    (organization.institutions || []).map((institution) => ({
      id: institution.institutionId || institution.id,
      name: institution.name,
      roles: institution.roles || [],
    }))
  )).filter((institution) => institution.id), [authContext.organizations])
  const institutionOptions = canLoadOrganizationInstitutions ? institutions : initialInstitutions
  const selectedInstitutionId = institutionOptions.some((institution) => institution.id === institutionId)
    ? institutionId
    : institutionOptions[0]?.id || ''

  useEffect(() => {
    let active = true
    const organizationId = authContext.activeOrganizationId || organizations[0]?.organizationId
    if (canLoadOrganizationInstitutions && organizationId) {
      listOrganizationInstitutions(organizationId)
        .then((items) => {
          if (!active) return
          setInstitutions(items.map((item) => ({ ...item, roles: [] })))
        })
        .catch((loadError) => { if (active) setError(loadError.message) })
    }
    return () => { active = false }
  }, [authContext.activeOrganizationId, canLoadOrganizationInstitutions, organizations])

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
      <label className="student-institution-select">Institution
        <select onChange={(event) => { setInstitutionId(event.target.value); setPreview(null); setImportResult(null) }} value={selectedInstitutionId}>
          <option value="">Choose an institution</option>
          {institutionOptions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
        </select>
      </label>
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
          {students.map((profile) => (
            <article className="student-profile-card" key={profileId(profile)}>
              <div><h4>{displayName(profile)}</h4><p>Admission no. {profile.admissionNumber || '—'} · GRN {profile.generalRegisterNumber || '—'}</p></div>
              {profile.classPlacements?.length > 0 && (
                <p>Class / division: {profile.classPlacements.map((placement) => (
                  `${placement.className}${placement.sectionName ? ` · ${placement.sectionName}` : ''}`
                )).join(', ')}</p>
              )}
              {canManageProfiles && profile.profileId && (
                <details><summary>Edit student and guardian details</summary>
                  <StudentEditor
                    classes={classes}
                    onSave={saveStudent}
                    profile={profile}
                    saving={savingId === profileId(profile)}
                  />
                </details>
              )}
            </article>
          ))}
        </section>
      )}
    </section>
  )
}
