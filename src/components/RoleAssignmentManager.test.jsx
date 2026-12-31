import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RoleAssignmentManager from './RoleAssignmentManager'
import {
  listInstitutionRoleAssignments,
  listOrganizationRoleAssignments,
  revokeRoleAssignment,
  updateRoleAssignment,
} from '../services/roleAssignmentService'

vi.mock('../services/roleAssignmentService', () => ({
  listInstitutionRoleAssignments: vi.fn(),
  listOrganizationRoleAssignments: vi.fn(),
  revokeRoleAssignment: vi.fn(),
  updateRoleAssignment: vi.fn(),
}))

const organizationAssignment = {
  userId: 'user-1',
  username: 'teacher.one',
  displayName: 'Teacher One',
  userStatus: 'ACTIVE',
  scopeType: 'INSTITUTION',
  scopeId: 'institution-1',
  scopeName: 'North Campus',
  role: 'TEACHER',
  status: 'ACTIVE',
  version: 3,
  canEdit: true,
  canRevoke: true,
  allowedRoles: ['INSTITUTION_ADMIN', 'TEACHER', 'ACCOUNTANT', 'STUDENT', 'PARENT', 'MEMBER'],
}

function authContext(roles = ['ROLE_USER', 'ROLE_ADMIN']) {
  return {
    roles,
    activeOrganizationId: 'org-1',
    organizations: [{
      organizationId: 'org-1',
      name: 'North Academy',
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }],
    }],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  listOrganizationRoleAssignments.mockResolvedValue([organizationAssignment])
  listInstitutionRoleAssignments.mockResolvedValue([{
    ...organizationAssignment,
    allowedRoles: ['TEACHER', 'ACCOUNTANT', 'STUDENT', 'PARENT', 'MEMBER'],
  }])
  updateRoleAssignment.mockImplementation(async (assignment, role) => ({ ...assignment, role, version: 4 }))
  revokeRoleAssignment.mockResolvedValue({ ...organizationAssignment, status: 'REMOVED' })
})

describe('role assignment manager', () => {
  it('lets an organization admin update and revoke an assignment within their organization', async () => {
    const user = userEvent.setup()
    render(<RoleAssignmentManager authContext={authContext()} />)

    expect(await screen.findByText('@teacher.one')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Role assignments' }).textContent).toContain('North Campus')
    expect(screen.getByRole('table', { name: 'Role assignments' }).textContent).toContain('TEACHER')
    expect(listOrganizationRoleAssignments).toHaveBeenCalledWith('org-1')
    await user.selectOptions(screen.getByLabelText('Role for teacher.one'), 'STUDENT')
    await user.click(screen.getByRole('button', { name: 'Save role' }))

    await waitFor(() => expect(updateRoleAssignment).toHaveBeenCalledWith(
      organizationAssignment,
      'STUDENT',
    ))
    expect(await screen.findByText(/Updated teacher.one's role/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Revoke role' }))
    await waitFor(() => expect(revokeRoleAssignment).toHaveBeenCalledWith({
      ...organizationAssignment,
      role: 'STUDENT',
      version: 4,
    }))
    expect(await screen.findByText(/Revoked teacher.one's STUDENT role/)).toBeTruthy()
  })

  it('limits an institution admin to assigned institutions and non-admin roles', async () => {
    render(<RoleAssignmentManager authContext={authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])} />)

    expect(await screen.findByText('@teacher.one')).toBeTruthy()
    expect(listInstitutionRoleAssignments).toHaveBeenCalledWith('institution-1')
    expect(listOrganizationRoleAssignments).not.toHaveBeenCalled()
    expect(screen.queryByRole('option', { name: 'INSTITUTION ADMIN' })).toBeNull()
  })
})
