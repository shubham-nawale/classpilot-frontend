import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StudentRecordsManager from './StudentRecordsManager'
import { listClassSections, listInstitutionClasses, listOrganizationInstitutions } from '../services/roleRequestService'
import {
  importStudents,
  listInstitutionStudentRoster,
  listInstitutionStudents,
  previewStudentImport,
  updateStudent,
} from '../services/studentService'

vi.mock('../services/roleRequestService', () => ({
  listClassSections: vi.fn().mockResolvedValue([]),
  listInstitutionClasses: vi.fn().mockResolvedValue([
    { id: 'class-1', name: 'Grade 8', code: 'G8' },
  ]),
  listOrganizationInstitutions: vi.fn().mockResolvedValue([
    { id: 'institution-1', name: 'North Campus', code: 'NORTH' },
  ]),
}))

vi.mock('../services/studentService', () => ({
  downloadStudentImportTemplate: vi.fn(),
  importStudents: vi.fn(),
  listInstitutionStudentRoster: vi.fn(),
  listInstitutionStudents: vi.fn(),
  previewStudentImport: vi.fn(),
  updateStudent: vi.fn(),
}))

function context(roles) {
  return {
    roles: ['ROLE_USER', ...roles],
    activeOrganizationId: 'org-1',
    organizations: [{
      organizationId: 'org-1',
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles,
      }],
    }],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  listClassSections.mockResolvedValue([])
  listInstitutionClasses.mockResolvedValue([{ id: 'class-1', name: 'Grade 8', code: 'G8' }])
  listOrganizationInstitutions.mockResolvedValue([{ id: 'institution-1', name: 'North Campus', code: 'NORTH' }])
  listInstitutionStudents.mockResolvedValue([])
  listInstitutionStudentRoster.mockResolvedValue([])
  previewStudentImport.mockResolvedValue({
    validRows: 1,
    invalidRows: 0,
    rows: [{ rowNumber: 2, studentName: 'Taylor Student', valid: true, errors: [] }],
  })
  importStudents.mockResolvedValue({
    importedCount: 1,
    students: [{
      name: '=1+1',
      username: 'taylor.student',
      temporaryPassword: 'one-time-secret',
      admissionNumber: 'NORTH-2026-001',
      className: 'Grade 8',
      divisionName: 'A',
    }],
  })
})

describe('student records manager', () => {
  it('previews an Excel import before creating accounts and displays one-time credentials after commit', async () => {
    const user = userEvent.setup()
    render(<StudentRecordsManager authContext={context(['ROLE_TEACHER'])} />)

    const file = new File(['workbook'], 'students.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const input = screen.getByLabelText('Excel workbook (.xlsx)')
    await user.upload(input, file, { applyAccept: false })
    expect(input.files).toHaveLength(1)
    fireEvent.submit(input.closest('form'))

    await waitFor(() => expect(previewStudentImport).toHaveBeenCalled())
    expect(await screen.findByText('1 valid rows · 0 invalid rows')).toBeTruthy()
    expect(importStudents).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Create student accounts' }))

    expect(await screen.findByText(/one-time-secret/)).toBeTruthy()
    expect(importStudents).toHaveBeenCalledWith('institution-1', file)
    let exportedBlob
    const createObjectURL = vi.fn((blob) => {
      exportedBlob = blob
      return 'blob:student-credentials'
    })
    const revokeObjectURL = vi.fn()
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    await user.click(screen.getByRole('button', { name: 'Download temporary credentials (CSV)' }))
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect(anchorClick).toHaveBeenCalled()
    expect(anchorClick.mock.instances[0].download).toBe('classpilot-student-temporary-credentials.csv')
    const csvText = await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.readAsText(exportedBlob)
    })
    expect(csvText).toContain(`"'=1+1"`)
    expect(csvText).toContain('"one-time-secret"')
    vi.unstubAllGlobals()
  })

  it('does not allow committing an import containing invalid rows', async () => {
    previewStudentImport.mockResolvedValue({
      validRows: 1,
      invalidRows: 1,
      rows: [{
        rowNumber: 3,
        studentName: 'Jordan Student',
        classCode: 'G8',
        divisionCode: 'A',
        valid: false,
        errors: ['Possible duplicate student: the name and date of birth match row 2 in this workbook.'],
      }],
    })
    const user = userEvent.setup()
    render(<StudentRecordsManager authContext={context(['ROLE_TEACHER'])} />)
    const file = new File(['workbook'], 'students.xlsx')
    const input = screen.getByLabelText('Excel workbook (.xlsx)')
    await user.upload(input, file, { applyAccept: false })
    expect(input.files).toHaveLength(1)
    fireEvent.submit(input.closest('form'))

    await waitFor(() => expect(previewStudentImport).toHaveBeenCalled())
    expect(await screen.findByText('1 valid rows · 1 invalid rows')).toBeTruthy()
    expect(screen.getByText(/match row 2 in this workbook/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create student accounts' }).disabled).toBe(true)
    expect(importStudents).not.toHaveBeenCalled()
  })

  it('lists existing students to teachers without exposing profile editing', async () => {
    listInstitutionStudentRoster.mockResolvedValue([{
      studentId: 'student-1',
      profileId: 'profile-1',
      name: 'Taylor Student',
      admissionNumber: 'NORTH-2026-001',
      generalRegisterNumber: 'GRN-100',
      classPlacements: [{ className: 'Grade 8', sectionName: 'A' }],
    }])
    render(<StudentRecordsManager authContext={context(['ROLE_TEACHER'])} />)
    await waitFor(() => expect(listInstitutionClasses).toHaveBeenCalledWith('institution-1'))
    expect(await screen.findByRole('heading', { name: 'Student records' })).toBeTruthy()
    expect(await screen.findByText('Taylor Student')).toBeTruthy()
    expect(screen.getByText(/Grade 8.*A/)).toBeTruthy()
    expect(screen.queryByText('Edit student and guardian details')).toBeNull()
    expect(listInstitutionStudentRoster).toHaveBeenCalledWith('institution-1')
    expect(listInstitutionStudents).not.toHaveBeenCalled()
  })

  it('includes existing student memberships that do not yet have a profile', async () => {
    listInstitutionStudentRoster.mockResolvedValue([{
      studentId: 'student-2',
      profileId: null,
      name: 'Existing Student',
      admissionNumber: null,
      generalRegisterNumber: null,
      classPlacements: [],
    }])
    render(<StudentRecordsManager authContext={context(['ROLE_INSTITUTION_ADMIN'])} />)

    expect(await screen.findByText('Existing Student')).toBeTruthy()
    expect(listInstitutionStudents).toHaveBeenCalledWith('institution-1')
    expect(listInstitutionStudentRoster).toHaveBeenCalledWith('institution-1')
    expect(screen.queryByText('Edit student and guardian details')).toBeNull()
  })

  it('lets institution admins edit sensitive profile fields and guardian/address details', async () => {
    const profile = {
      profileId: 'profile-1',
      name: 'Taylor Student',
      admissionNumber: 'NORTH-2026-001',
      version: 2,
      casteCategory: '',
      guardians: [{ name: 'Jordan Student', relationship: 'Parent', phone: '5555555555', email: '', primaryContact: true }],
      addresses: [{ type: 'CURRENT', line1: '1 School Road', line2: '', city: 'Pune', stateOrProvince: 'Maharashtra', postalCode: '411001', countryCode: 'IN', primaryAddress: true }],
    }
    listInstitutionStudents.mockResolvedValue([profile])
    updateStudent.mockResolvedValue({ ...profile, casteCategory: 'OPEN', version: 3 })
    const user = userEvent.setup()
    render(<StudentRecordsManager authContext={context(['ROLE_INSTITUTION_ADMIN'])} />)

    await user.click(await screen.findByText('Edit student and guardian details'))
    await user.type(screen.getByLabelText('Caste category'), 'OPEN')
    await user.click(screen.getByRole('button', { name: 'Save student record' }))

    await waitFor(() => expect(updateStudent).toHaveBeenCalledWith('institution-1', 'profile-1', expect.objectContaining({
      expectedVersion: 2,
      casteCategory: 'OPEN',
      guardians: [expect.objectContaining({ name: 'Jordan Student', primaryContact: true })],
      addresses: [expect.objectContaining({ line1: '1 School Road', primaryAddress: true })],
    })))
  })
})
